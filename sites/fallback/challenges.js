import { worstFinding } from "./label.js";
import { isNeed, modelName } from "./words.js";

export const MAX_NOTE = 200;
const MAX_KEPT = 6;
const NOTHING_YET = { replies: [], needs: [], leftOut: [] };
const WAYS_TO_CLOSE = ["settled", "ruled out"];

/**
 * @typedef {{ host: string, question: string, asked_at: string, reply: string | null }} Reply
 * @typedef {{ host: string, question: string, by: "visitor" | "page", why: string }} NotAsked
 * @typedef {object} Entry
 * @property {string} id
 * @property {number} number
 * @property {string} supplier
 * @property {string} note
 * @property {Reply[]} replies
 * @property {NotAsked[]} notAsked
 * @property {import("./needs.js").Need[]} needs
 * @property {string[]} leftOut
 * @property {string} handover
 * @property {string | null} stopped
 * @property {{ status?: number, message: string } | null} error
 * @property {string} model
 * @property {string} [company]
 * @property {number} modelCalls
 * @property {string} date
 * @property {"open" | "settled" | "ruled out"} status
 * @typedef {import("./needs.js").Need & { supplier: string, isNamed: boolean, stopped: string | null }} FoundNeed
 */

export class Challenges {
  #state = { note: "", alsoAsk: true, running: null, problem: null, entries: /** @type {Entry[]} */ ([]) };
  #onChange;

  constructor({ onChange = () => {} } = {}) {
    this.#onChange = onChange;
  }

  get state() {
    return this.#state;
  }

  setNote(text) {
    this.#state = { ...this.#state, note: text.slice(0, MAX_NOTE) };
  }

  setAlsoAsk(alsoAsk) {
    this.#set({ alsoAsk });
  }

  /** @param {{ id: string, number: number, supplier: string }} about */
  begin({ id, number, supplier }) {
    this.#set({ running: { id, number, supplier, card: null, ...NOTHING_YET, again: null }, problem: null });
  }

  startAgain(from, to) {
    this.progress({ card: null, ...NOTHING_YET, again: { from, to } });
  }

  progress(part) {
    if (this.#state.running) this.#set({ running: { ...this.#state.running, ...part } });
  }

  /**
   * @param {Omit<Entry, "status">} entry
   * @returns {boolean}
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

export function openQuestions(entry) {
  if (entry.status !== "open") return [];
  return [
    ...entry.replies.map(({ host, question, reply }) => ({ host, question, hasReply: reply !== null })),
    ...entry.notAsked
      .filter(({ by }) => by === "visitor")
      .map(({ host, question }) => ({ host, question, hasReply: false })),
  ];
}

export const hasQuestion = (entry) => entry.replies.length + entry.notAsked.length > 0;

const hasReply = (entry) => entry.replies.some(({ reply }) => reply !== null);

const hasNeeds = (entry) => entry.needs.some(isNeed);

/** @returns {FoundNeed[]} */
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

export function doubtsAbout(entries, number) {
  const about = entries.filter((entry) => entry.number === number);
  const open = about.filter((entry) => entry.status === "open");
  const withNeeds = open.filter(hasNeeds);
  return {
    needs: openNeeds(withNeeds),
    open: open.filter((entry) => !hasNeeds(entry) && hasReply(entry)),
    settled: about.filter((entry) => entry.status === "settled"),
    models: [...new Set(withNeeds.filter(({ model }) => model).map((entry) => modelName(entry.model)))],
    ruledOut: about.filter((entry) => entry.status === "ruled out" && hasQuestion(entry)),
    questions: about.filter((entry) => !(hasNeeds(entry) && hasReply(entry))).flatMap(openQuestions),
  };
}
