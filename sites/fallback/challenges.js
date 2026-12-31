// Holds the only copy of what challenges have found: the visitor's note, the challenge that is
// running, and every doubt with its replies. It has no page and no model in it.
//
// A doubt never touches the drill's verdict (FR-63). What it holds can only lower the label under that (FR-99).
// It is pinned to one verdict's number, and only the visitor's own click can close it (FR-62).

import { worstFinding } from "./label.js";
import { isNeed, modelName } from "./words.js";

export const MAX_NOTE = 200;
const MAX_KEPT = 6;
const NOTHING_YET = { replies: [], needs: [], leftOut: [] };
const WAYS_TO_CLOSE = ["settled", "ruled out"];

/**
 * @typedef {{ host: string, question: string, asked_at: string, reply: string | null }} Reply
 * @typedef {{ host: string, question: string, by: "visitor" | "page", why: string }} NotAsked
 * @typedef {object} Entry One finished challenge.
 * @property {string} id
 * @property {number} number The verdict it is about.
 * @property {string} supplier The company that was challenged.
 * @property {string} note What the visitor had written when it started.
 * @property {Reply[]} replies Word for word, in the order asked.
 * @property {NotAsked[]} notAsked
 * @property {import("./needs.js").Need[]} needs How far each need in the note got.
 * @property {string[]} leftOut Parts of the note that nobody took for a need.
 * @property {string} handover What the lead asked the challenger for.
 * @property {string | null} stopped
 * @property {{ status?: number, message: string } | null} error
 * @property {string} model
 * @property {string} [company] Who ran the free model. Without it, the visitor's own key was used, or it is an old one.
 * @property {number} modelCalls
 * @property {string} date
 * @property {"open" | "settled" | "ruled out"} status
 *
 * A need with what the label must know about its challenge. `isNamed` is false when the visitor wrote no note.
 * @typedef {import("./needs.js").Need & { supplier: string, isNamed: boolean, stopped: string | null }} FoundNeed
 */

export class Challenges {
  #state = { note: "", alsoAsk: true, running: null, problem: null, entries: /** @type {Entry[]} */ ([]) };
  #onChange;

  constructor({ onChange = () => {} } = {}) {
    this.#onChange = onChange;
  }

  /** What the page shows. Read it, never change it. */
  get state() {
    return this.#state;
  }

  /** Typing isn't announced, because redrawing the page would move the cursor. */
  setNote(text) {
    this.#state = { ...this.#state, note: text.slice(0, MAX_NOTE) };
  }

  /** Whether to ask too if they can take a new customer on during this failure (FR-76). */
  setAlsoAsk(alsoAsk) {
    this.#set({ alsoAsk });
  }

  /** @param {{ id: string, number: number, supplier: string }} about */
  begin({ id, number, supplier }) {
    this.#set({ running: { id, number, supplier, card: null, ...NOTHING_YET, again: null }, problem: null });
  }

  /** Its AI provider failed, so all of it runs again with another. The visitor approves each question again. */
  startAgain(from, to) {
    this.progress({ card: null, ...NOTHING_YET, again: { from, to } });
  }

  /** What has happened so far: a card to answer, or the replies already in. */
  progress(part) {
    if (this.#state.running) this.#set({ running: { ...this.#state.running, ...part } });
  }

  /**
   * A challenge that asked nobody isn't kept. Only the reason stays, until the next one.
   * One that the visitor cleared can end a moment later. Its note and replies must not come back.
   * @param {Omit<Entry, "status">} entry
   * @returns {boolean} Whether it was still the one running.
   */
  finish(entry) {
    const { id, stopped, error, number } = entry;
    if (this.#state.running?.id !== id) return false;
    if (hasQuestion(entry)) {
      const entries = [{ ...entry, status: /** @type {const} */ ("open") }, ...this.#state.entries].slice(0, MAX_KEPT);
      this.#set({ running: null, entries });
    } else this.#set({ running: null, problem: { stopped, error, number } });
    return true;
  }

  /** Only a click on the page calls this. No agent and no company can. */
  close(id, status) {
    if (!WAYS_TO_CLOSE.includes(status)) throw new Error(`A doubt can't be closed as "${status}"`);
    this.#change(id, status);
  }

  reopen(id) {
    this.#change(id, "open");
  }

  clear() {
    this.#set({ note: "", alsoAsk: true, running: null, problem: null, entries: [] });
  }

  /** Puts back what saved.js has already checked. */
  restore({ note, alsoAsk, entries }) {
    this.#set({ note, alsoAsk, entries });
  }

  #change(id, status) {
    this.#set({ entries: this.#state.entries.map((entry) => (entry.id === id ? { ...entry, status } : entry)) });
  }

  #set(part) {
    this.#state = { ...this.#state, ...part };
    this.#onChange(this.#state);
  }
}

/** The questions of a challenge that the visitor still has to settle, each with the company to ask. */
export function openQuestions(entry) {
  if (entry.status !== "open") return [];
  return [
    ...entry.replies.map(({ host, question, reply }) => ({ host, question, hasReply: reply !== null })),
    // A question the page refused could name a company from outside this drill, so it isn't repeated.
    ...entry.notAsked
      .filter(({ by }) => by === "visitor")
      .map(({ host, question }) => ({ host, question, hasReply: false })),
  ];
}

/** Without a question there is nothing to close. */
export const hasQuestion = (entry) => entry.replies.length + entry.notAsked.length > 0;

/** Whether a company said something in this challenge. Without a reply there is no doubt to count. */
const hasReply = (entry) => entry.replies.some(({ reply }) => reply !== null);

/** Whether this challenge has needs to count. Without one, it is a single open question. */
const hasNeeds = (entry) => entry.needs.some(isNeed);

/** The needs of every open challenge. Asked twice, the same need keeps its worst answer. @returns {FoundNeed[]} */
function openNeeds(entries) {
  const needs = new Map();
  for (const { supplier, note, stopped, needs: found } of entries) {
    for (const need of found.filter(isNeed)) {
      const key = `${supplier} ${need.text.toLowerCase()}`;
      needs.set(key, [...(needs.get(key) ?? []), { ...need, supplier, isNamed: note.trim() !== "", stopped }]);
    }
  }
  return [...needs.values()].map(worstFinding);
}

/** What the challenges of one verdict add to it. The questions of one challenge are one doubt. */
export function doubtsAbout(entries, number) {
  const about = entries.filter((entry) => entry.number === number);
  const open = about.filter((entry) => entry.status === "open");
  const withNeeds = open.filter(hasNeeds);
  return {
    needs: openNeeds(withNeeds),
    open: open.filter((entry) => !hasNeeds(entry) && hasReply(entry)),
    settled: about.filter((entry) => entry.status === "settled"),
    models: [...new Set(withNeeds.filter(({ model }) => model).map((entry) => modelName(entry.model, entry.company)))],
    ruledOut: about.filter((entry) => entry.status === "ruled out" && hasQuestion(entry)),
    questions: about.filter((entry) => !(hasNeeds(entry) && hasReply(entry))).flatMap(openQuestions),
  };
}
