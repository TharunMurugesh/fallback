// Holds the only copy of what challenges have found: the visitor's note, the challenge that is
// running, and every doubt with its replies. It has no page and no model in it.
//
// A doubt never touches a verdict (FR-63). It is pinned to one verdict's number, and only the
// visitor's own click can close it (FR-62).

import { isNeed } from "./words.js";

export const MAX_NOTE = 200;
const MAX_KEPT = 6;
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
 * @property {number} modelCalls
 * @property {string} date
 * @property {"open" | "settled" | "ruled out"} status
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

  /** @param {{ number: number, supplier: string }} about */
  begin({ number, supplier }) {
    this.#set({ running: { number, supplier, card: null, replies: [], needs: [], leftOut: [] }, problem: null });
  }

  /** What has happened so far: a card to answer, or the replies already in. */
  progress(part) {
    if (this.#state.running) this.#set({ running: { ...this.#state.running, ...part } });
  }

  /**
   * A challenge that asked nobody isn't kept. Only the reason stays, until the next one.
   * @param {Omit<Entry, "status">} entry
   */
  finish(entry) {
    const { stopped, error, number } = entry;
    if (!hasQuestion(entry)) return this.#set({ running: null, problem: { stopped, error, number } });
    this.#set({ running: null, entries: [{ ...entry, status: "open" }, ...this.#state.entries].slice(0, MAX_KEPT) });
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

/** The needs of every open challenge. Asked twice, the same need has its newest status. */
function openNeeds(entries) {
  const needs = new Map();
  for (const need of entries.flatMap((entry) => entry.needs.filter(isNeed))) {
    const key = need.text.toLowerCase();
    if (!needs.has(key)) needs.set(key, need);
  }
  return [...needs.values()];
}

/** What the challenges of one verdict add to it. The questions of one challenge are one doubt. */
export function doubtsAbout(entries, number) {
  const about = entries.filter((entry) => entry.number === number);
  const open = about.filter((entry) => entry.status === "open" && hasReply(entry));
  return {
    needs: openNeeds(open),
    open: open.filter((entry) => !hasNeeds(entry)),
    ruledOut: about.filter((entry) => entry.status === "ruled out" && hasQuestion(entry)),
    questions: about.filter((entry) => !(hasNeeds(entry) && hasReply(entry))).flatMap(openQuestions),
  };
}
