// @ts-check

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { proofOf } from "../sites/fallback/proof.js";

const asMarked = (status) => (status === "says so" ? "yes" : status);

/** @typedef {{ words: string[], status: string, or?: string, decided_by: string | null }} KeyNeed */
/** @typedef {{ text: string, status: string, by?: string | null, quote?: string }} Found */
/** @typedef {{ case: string, seconds: number, units: number, stopped: string | null, needs: Found[], calls: { to: string }[] }} Run */
/** @typedef {{ id: string, key: { needs: KeyNeed[], second: string | null } }} Case */

export const DESIGNS = {
  agents: "Fallback's agents",
  reader: "One model reads all the facts",
  straight: "The note goes straight to every company",
};
const ON_SECOND = Object.fromEntries(
  Object.entries(DESIGNS).map(([design, name]) => [`${design}-second`, `${name}, second model`]),
);
const ON_COMPUTER = Object.fromEntries(
  Object.entries(DESIGNS).map(([design, name]) => [`${design}-computer`, `${name}, Gemma 4 12B`]),
);
const FOLDER = fileURLToPath(new URL("./", import.meta.url));

const OTHER_FORMS = { insurance: ["insured", "5 million"] };

/**
 * @param {KeyNeed} need
 * @param {Found[]} found
 */
export function markNeed(need, found) {
  const text = (value) => value.toLowerCase().replace(/\s+/g, " ");
  const has = (one, word) =>
    [word, ...(OTHER_FORMS[text(word)] ?? [])].some((form) => text(one.text).includes(text(form)));
  const about = found.filter((one) => need.words.some((word) => has(one, word)));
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

/**
 * @param {Case[]} cases
 * @param {Run[]} runs
 */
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

/**
 * @param {string} set
 * @param {string} design
 * @returns {Run[] | null}
 */
export function readRuns(set, design) {
  const path = join(FOLDER, set, "runs", `${design}.json`);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

/**
 * @param {string} set
 * @returns {any[]}
 */
export const readCases = (set) => JSON.parse(readFileSync(join(FOLDER, set, "cases.json"), "utf8")).cases;

/**
 * @param {Run[]} runs
 * @returns {Run[]}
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
