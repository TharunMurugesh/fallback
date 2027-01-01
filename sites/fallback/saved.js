// Keeps the finished drill in this tab, because signing in to an AI provider and saving a key both
// load the page again (FR-42). Only this site can read it, and closing the tab removes it. If the visitor
// chooses to, keeping.js keeps the same on their computer.
//
// What comes back is checked like any other input, and its verdicts are worked out again.

import { MAX_NOTE } from "./challenges.js";
import { companyId } from "./core/host.js";
import { setupProblem } from "./core/judge.js";
import { MAX_COMPANIES, SOURCES } from "./core/reading.js";
import { MAX_KNOWN } from "./drill.js";

const ITEM = "fallback-drill";
const VERSION = 5;
const MAX_TEXT = 20_000;
const MAX_ENTRIES = 20;
const MISSING = [
  "not asked",
  "no answer",
  "no format",
  "invalid",
  "invalid date",
  "another question",
  "failed company says it is up",
];

/** @param {{ finished: any, earlier: any, known: any, note: string, alsoAsk: boolean, entries: any[] }} drill */
export function save(storage, { finished, earlier, known, note, alsoAsk, entries }) {
  try {
    if (!finished) return storage.removeItem(ITEM);
    const drills = { finished: withoutResult(finished), earlier: earlier && withoutResult(earlier) };
    storage.setItem(ITEM, JSON.stringify({ version: VERSION, ...drills, known, note, alsoAsk, entries }));
  } catch {
    // Storage is blocked or full. The page works, but a sign-in would lose this drill.
  }
}

/** Whether there is anything to bring back, usable or not. */
export function isSavedIn(storage) {
  try {
    return storage.getItem(ITEM) !== null;
  } catch {
    return false;
  }
}

/**
 * @param {Storage} storage
 * @param {(answer: any, question: any, host: string) => Promise<any>} recheck Checks an answer against the format.
 * @returns {Promise<{ finished: any, earlier: any, known: any, note: string, alsoAsk: boolean, entries: any[] } | null>} Null when there is
 *   nothing to bring back, or something in it is wrong.
 */
export async function load(storage, recheck) {
  let saved;
  try {
    saved = JSON.parse(storage.getItem(ITEM));
  } catch {
    return null;
  }
  if (!isSaved(saved)) return null;
  const checked = async (drill) => {
    const answers = Object.entries(drill.answers).map(async ([host, answer]) => {
      const isKnownGap = MISSING.includes(answer?.missing);
      return [host, isKnownGap ? answer : await recheck(answer, drill.question, host)];
    });
    return { ...drill, answers: Object.fromEntries(await Promise.all(answers)) };
  };
  return {
    finished: await checked(saved.finished),
    earlier: saved.earlier && (await checked(saved.earlier)),
    known: saved.known,
    note: saved.note,
    alsoAsk: saved.alsoAsk,
    entries: saved.entries,
  };
}

/** Also drops the name of a company whose address can't be used, because a drill can't ask it anyway. */
const withoutResult = ({ result, names, ...drill }) => ({
  ...drill,
  names: Object.fromEntries(Object.entries(names).filter(([host]) => isCompany(host))),
});

const isText = (value, max = MAX_TEXT) => typeof value === "string" && value.length <= max;
const isNetwork = (value) =>
  isObject(value) && /^[\w-]{1,80}$/.test(value.name) && isCount(value.of) && typeof value.isMarked === "boolean";
const isTime = (value) => isText(value, 30) && !Number.isNaN(Date.parse(value));
const isCompany = (host) => companyId(host) === host;
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isListOf = (check) => (value) => Array.isArray(value) && value.length <= MAX_ENTRIES && value.every(check);
const isTableOf = (check) => (value) =>
  isObject(value) && Object.entries(value).every(([host, item]) => isCompany(host) && check(item));

function isSaved(saved) {
  return (
    isObject(saved) &&
    saved.version === VERSION &&
    isDrill(saved.finished) &&
    (saved.earlier === null || isDrill(saved.earlier)) &&
    isTableOf(isKnown)(saved.known) &&
    Object.keys(saved.known).length <= MAX_KNOWN &&
    isText(saved.note, MAX_NOTE) &&
    typeof saved.alsoAsk === "boolean" &&
    isListOf(isEntry)(saved.entries)
  );
}

function isDrill(drill) {
  if (!isObject(drill) || !isObject(drill.question)) return false;
  const { question, main, backup, number, answers, names, networks, asked, readings } = drill;
  return (
    setupProblem({ question, main, backup }) === null &&
    isText(question.drill, 80) &&
    isText(question.failure_name, 200) &&
    isCount(number) &&
    isTableOf(isObject)(answers) &&
    isTableOf((name) => isText(name, 500))(names) &&
    isTableOf(isNetwork)(networks) &&
    isTableOf(isTime)(asked) &&
    isTableOf(isReading)(readings)
  );
}

/** Only its shape. Whether it can be used is checked each time, with the same rules as an answer. */
function isReading(reading) {
  return (
    isKnown(reading) &&
    [undefined, "works", "stops", "recovers"].includes(reading.answer) &&
    (reading.back_after_minutes === undefined || isCount(reading.back_after_minutes))
  );
}

/** What holds for a company whatever fails. */
function isKnown(known) {
  const isNeeded = (company) =>
    isObject(company) && isCompany(company.host) && isText(company.name, 100) && isText(company.for ?? "", 100);
  return (
    isObject(known) &&
    Array.isArray(known.needs) &&
    known.needs.length <= MAX_COMPANIES &&
    known.needs.every(isNeeded) &&
    SOURCES.includes(known.source) &&
    isText(known.reviewed_on, 10)
  );
}

const STATUSES = ["yes", "says so", "no", "depends", "nobody knows", "not asked", "no reply", "not worked out"];
const isNeed = (need) =>
  isObject(need) &&
  isText(need.text, MAX_NOTE) &&
  STATUSES.includes(need.status) &&
  (need.by === null || isCompany(need.by)) &&
  isText(need.quote) &&
  isText(need.note ?? "") &&
  [need.isUnpublished, need.isPublished, need.isMisquoted].every((mark) => mark === undefined || mark === true);

function isEntry(entry) {
  return (
    isObject(entry) &&
    isText(entry.id, 80) &&
    isCount(entry.number) &&
    isCompany(entry.supplier) &&
    isText(entry.note, MAX_NOTE) &&
    isListOf((reply) => isAsked(reply) && isTime(reply.asked_at) && (reply.reply === null || isText(reply.reply)))(
      entry.replies,
    ) &&
    isListOf((refused) => isAsked(refused) && isText(refused.why) && ["visitor", "page"].includes(refused.by))(
      entry.notAsked,
    ) &&
    isListOf(isNeed)(entry.needs) &&
    isListOf((text) => isText(text, MAX_NOTE))(entry.leftOut) &&
    [entry.handover, entry.model, entry.date, entry.company ?? ""].every((text) => isText(text)) &&
    entry.replies.length + entry.notAsked.length > 0 &&
    (entry.stopped === null || isText(entry.stopped, 40)) &&
    (entry.error === null || isObject(entry.error)) &&
    isCount(entry.modelCalls) &&
    ["open", "settled", "ruled out"].includes(entry.status)
  );
}

const isAsked = (item) => isObject(item) && isText(item.host, 300) && isText(item.question);
