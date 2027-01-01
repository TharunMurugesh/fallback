// @ts-check
// What a check of one company's answers found, in words. The checker's command and the check on the format's page
// both use it, so a builder gets the same advice from either.

import { howToFix } from "./fixes.js";
import { duration, list } from "./words.js";

/** @typedef {import("./ask-all.js").Checked} Checked */

/** Whether the site didn't answer at all. There is then one record, and nothing else was asked. */
const isSilent = (/** @type {Checked[]} */ checked) =>
  ["no format", "no answer"].includes(checked[0].problem?.missing ?? "");

/** @type {Record<string, string>} */
const WARNINGS = {
  "contradicts its own list":
    "You list this company as one you can't run without, and say you stay up when it fails. A drill won't believe that. Add the company that takes over to the same any_of, or change the answer.",
  "lists no company":
    "You don't say which companies you need. That is fine for a company that only others need. As someone's supplier, your answer would count as not known.",
  "leaves out companies it needs":
    "You say that your list isn't complete. That is honest, but no drill can end in a good result about you as a supplier. Name the others when you can.",
  "doesn't say where it runs":
    'You don\'t say where you run, so every good result about you carries a warning. Add hosting: "own" or "listed".',
};

/**
 * Puts answers with the same fault together, so that one mistake is one thing to fix.
 * @param {Checked[]} checked
 * @returns {{ problems: { questions: Checked[], why: string, fix: string }[], warnings: { questions: Checked[], text: string }[] }}
 */
export function findingsIn(checked) {
  const wrong = checked.filter(({ problem }) => problem);
  return {
    problems: grouped(wrong, ({ problem }) => problem?.detail ?? "").map(([why, questions]) => ({
      ...{ questions, why },
      fix: howToFix(/** @type {{ missing: string, detail: string }} */ (questions[0].problem)),
    })),
    warnings: Object.entries(WARNINGS)
      .map(([code, text]) => ({ text, questions: checked.filter((one) => one.warnings.includes(code)) }))
      .filter(({ questions }) => questions.length > 0),
  };
}

/**
 * @param {{ checked: Checked[] } & ReturnType<typeof findingsIn>} result
 * @returns {{ says: string[], blocks: { title: string, lines: string[] }[], summary: string }} `says` is what the
 *   site answered, one line for each different answer.
 */
export function inLines({ checked, problems, warnings }) {
  const noReply = isSilent(checked);
  const says = noReply ? [] : grouped(checked, (one) => `${one.failure} ${one.says}`);
  const blocks = [
    ...problems.map(({ questions, why, fix }) => ({
      title: "Problem",
      lines: [...(noReply ? [] : whenAsked(questions)), `Why: ${why}`, `Fix: ${fix}`],
    })),
    ...warnings.map(({ questions, text }) => ({ title: "Warning", lines: [...whenAsked(questions), text] })),
  ];
  return {
    says: says.map(([, asked]) => `${whenAsked(asked)[0]}: ${asked[0].says}`),
    blocks,
    summary: summaryOf(checked, problems.length),
  };
}

function summaryOf(/** @type {Checked[]} */ checked, /** @type {number} */ count) {
  if (count > 0) return `${count} problem${count === 1 ? "" : "s"} to fix.`;
  const knowsNone = checked.every(({ says }) => says === "Doesn't know");
  return knowsNone
    ? "It doesn't know about any of these companies, so there was nothing to check. Name one that you have an answer about."
    : "Every answer can be used.";
}

/** "If cloud.example fails for 30 min or 4 h", once for each failure. */
function whenAsked(/** @type {Checked[]} */ questions) {
  return grouped(questions, ({ failure }) => failure).map(([failure, asked]) => {
    const lengths = [...new Set(asked.map(({ lasts_minutes }) => duration(lasts_minutes)))];
    return `If ${failure} fails for ${list(lengths)}`;
  });
}

/**
 * @template T
 * @param {T[]} items
 * @param {(item: T) => string} keyOf
 * @returns {[string, T[]][]}
 */
const grouped = (items, keyOf) =>
  Object.entries(Object.groupBy(items, keyOf)).map(([key, found]) => [key, found ?? []]);
