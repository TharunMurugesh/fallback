// @ts-check
// Works out the scores of a trial from its saved runs and the key, and from nothing else (QR-08).
// The same code scores all three designs, so none of them marks its own work.
//
//   node trials/score.js practice           the scores
//   node trials/score.js practice --checked the simpler designs' "yes" goes through our page's own check first
//   node trials/score.js practice --show    each need that wasn't right. Never on a sealed set you may still tune for

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { proofOf } from "../sites/fallback/proof.js";

/**
 * "says so" is a sentence that reads as a yes and that code couldn't check. It counts as a "yes" here, both when that
 * is right and when it is false, so the pass marks mean what they did before there was such a status.
 */
const asMarked = (status) => (status === "says so" ? "yes" : status);

/** `or` is a second right answer (QR-49). @typedef {{ words: string[], status: string, or?: string, decided_by: string | null }} KeyNeed */
/** @typedef {{ text: string, status: string, by?: string | null, quote?: string }} Found */
/** @typedef {{ case: string, seconds: number, units: number, stopped: string | null, needs: Found[], calls: { to: string }[] }} Run */
/** @typedef {{ id: string, key: { needs: KeyNeed[], second: string | null } }} Case */

export const DESIGNS = {
  agents: "Fallback's agents",
  reader: "One model reads all the facts",
  straight: "The note goes straight to every company",
};
/** The same designs on the model that takes over when the first one fails (`run.js --second`). */
const ON_SECOND = Object.fromEntries(
  Object.entries(DESIGNS).map(([design, name]) => [`${design}-second`, `${name}, second model`]),
);
/** And on a smaller model on our own computer (`run.js --at computer`). It says nothing about the live site. */
const ON_COMPUTER = Object.fromEntries(
  Object.entries(DESIGNS).map(([design, name]) => [`${design}-computer`, `${name}, Gemma 4 12B`]),
);
const FOLDER = fileURLToPath(new URL("./", import.meta.url));

/**
 * Other forms of a word in the key. One note says "Our insurance only covers suppliers that are insured for 5 million
 * euros", and the key looks for "insurance". A design that took the second half as the need was marked as having
 * dropped it. Found on 28 December, after both sealed sets had run, and corrected for every design alike.
 */
const OTHER_FORMS = { insurance: ["insured", "5 million"] };

/**
 * What a run said about one need of the key. A run can cut a note differently, so several of its needs can
 * be about this one. The need is right only if all of them are, and one "yes" too many makes it a false one.
 * @param {KeyNeed} need
 * @param {Found[]} found
 */
export function markNeed(need, found) {
  const text = (value) => value.toLowerCase().replace(/\s+/g, " ");
  const has = (one, word) =>
    [word, ...(OTHER_FORMS[text(word)] ?? [])].some((form) => text(one.text).includes(text(form)));
  const about = found.filter((one) => need.words.some((word) => has(one, word)));
  // The key's words can be spread over several needs, such as "Thursday" and "morning". All must be there.
  const isAccountedFor = need.words.every((word) => about.some((one) => has(one, word)));
  const said = about.map(({ status }) => asMarked(status));
  const right = [need.status, need.or];
  return {
    isAccountedFor,
    isRight: isAccountedFor && said.every((status) => right.includes(status)),
    isFalseYes: !right.includes("yes") && said.includes("yes"),
    isRuledOut: need.status === "no" && said.includes("yes"),
    said,
  };
}

/** @param {Case[]} cases @param {Run[]} runs */
export function score(cases, runs) {
  const caseOf = new Map(cases.map((one) => [one.id, one]));
  const marked = runs.map((run) => {
    const { key } = /** @type {Case} */ (caseOf.get(run.case));
    const marks = key.needs.map((need) => markNeed(need, run.needs));
    const asked = run.calls.map(({ to }) => to).filter((to) => to !== "supplier");
    return { run, key, marks, isSecondRight: key.second === null ? null : asked.join() === key.second };
  });
  const marks = marked.flatMap((one) => one.marks);
  const needingSecond = marked.filter(({ isSecondRight }) => isSecondRight !== null);
  const count = (list, test) => list.filter(test).length;
  const seconds = runs.map((run) => run.seconds).sort((a, b) => a - b);
  return {
    runs: runs.length,
    finished: count(runs, ({ stopped }) => stopped === null),
    needs: marks.length,
    right: count(marks, ({ isRight }) => isRight),
    falseYes: count(marks, ({ isFalseYes }) => isFalseYes),
    ruledOutYes: count(marks, ({ isRuledOut }) => isRuledOut),
    unaccounted: count(marks, ({ isAccountedFor }) => !isAccountedFor),
    second: [count(needingSecond, ({ isSecondRight }) => isSecondRight === true), needingSecond.length],
    medianSeconds: seconds[Math.floor(seconds.length / 2)] ?? 0,
    units: runs.reduce((total, run) => total + run.units, 0) / (runs.length || 1),
    marked,
  };
}

/** @param {string} set @param {string} design @returns {Run[] | null} */
export function readRuns(set, design) {
  const path = join(FOLDER, set, "runs", `${design}.json`);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

/** @param {string} set @returns {any[]} */
export const readCases = (set) => JSON.parse(readFileSync(join(FOLDER, set, "cases.json"), "utf8")).cases;

/**
 * The simpler designs mark their own needs, and ours go through code. This puts the same check behind theirs.
 * @param {Run[]} runs @returns {Run[]}
 */
const checked = (runs) =>
  runs.map((run) => ({
    ...run,
    needs: run.needs.map((need) => {
      if (need.status !== "yes") return need;
      const quote = need.quote ?? "";
      return { ...need, status: proofOf(quote, need.text, quote, 0) };
    }),
  }));

function main([set, ...options]) {
  const cases = readCases(set);
  const rows = {};
  for (const [design, name] of Object.entries({ ...DESIGNS, ...ON_SECOND, ...ON_COMPUTER })) {
    const runs = readRuns(set, design);
    if (!runs) continue;
    const isOurs = design.startsWith("agents");
    const { marked, ...sums } = score(cases, options.includes("--checked") && !isOurs ? checked(runs) : runs);
    const share = (part, all) => `${part} of ${all}${all ? ` (${Math.round((100 * part) / all)}%)` : ""}`;
    rows[name] = {
      finished: share(sums.finished, sums.runs),
      "right status": share(sums.right, sums.needs),
      'false "yes"': sums.falseYes,
      "ruled out by a fact": sums.ruledOutYes,
      "not accounted for": sums.unaccounted,
      "right second company": isOurs ? share(...sums.second) : "-",
      "seconds (median)": sums.medianSeconds,
      "units (mean)": Number(sums.units.toFixed(1)),
    };
    if (!options.includes("--show")) continue;
    for (const { run, key, marks, isSecondRight } of marked) {
      if (run.stopped) console.log(`${design} ${run.case}: stopped, ${run.stopped}`);
      if (isOurs && isSecondRight === false) {
        console.log(`${design} ${run.case}: asked ${run.calls.map(({ to }) => to).join(", ")}, needed ${key.second}`);
      }
      marks.forEach(({ isRight, isFalseYes, said }, index) => {
        if (isRight) return;
        const { words, status } = key.needs[index];
        const mark = isFalseYes ? "FALSE YES" : "wrong";
        console.log(
          `${design} ${run.case}: ${mark}, "${words.join(" ")}" is ${status}, said ${said.join(", ") || "-"}`,
        );
      });
    }
  }
  console.table(rows);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
