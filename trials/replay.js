// @ts-check

import { fileURLToPath } from "node:url";
import { Needs } from "../sites/fallback/needs.js";
import { markNeed, readCases, readRuns } from "./score.js";

/** @typedef {{ to: string, question: string, reply: string | null }} Call */

/**
 * @param {any} trial
 * @param {any} run
 * @returns {{ needs: import("../sites/fallback/needs.js").Need[], isSecondRefused: boolean }}
 */
export function replay({ supplier, behind }, run) {
  const names = [supplier, ...behind].map(({ name }) => name);
  const needs = new Needs(run.note, "", names);
  needs.split(run.needs.map(({ text }) => text));
  const companies = [supplier, ...behind];
  const hear = ({ to, question, reply }) => {
    needs.asked(to, question);
    needs.publishes(to, companies.find(({ id }) => id === to)?.facts ?? []);
    if (reply) needs.replied(to, reply);
  };
  /** @type {Call[]} */
  const [first, second] = run.calls;
  if (first) hear(first);
  let isSecondRefused = false;
  if (second) {
    const company = behind.find(({ id }) => id === second.to);
    const itsNeeds = run.needs.flatMap(({ by }, index) => (by === second.to ? [index + 1] : []));
    const job = [company.name, company.service, company.for].filter(Boolean).join(" ");
    isSecondRefused = !needs.passOn(second.to, itsNeeds, job);
    if (!isSecondRefused) hear(second);
  }
  const read = (status) => (status === "says so" ? "yes" : status);
  needs.report(run.needs.map(({ status, quote }, index) => ({ need: index + 1, status: read(status), quote })));
  return { needs: needs.list, isSecondRefused };
}

export function compare(set, runs = "agents") {
  const caseOf = new Map(readCases(set).map((trial) => [trial.id, trial]));
  const sums = { runs: 0, needs: 0, rightBefore: 0, rightNow: 0, falseYes: 0 };
  /** @type {string[]} */
  const lost = [];
  /** @type {string[]} */
  const refused = [];
  for (const run of readRuns(set, runs) ?? []) {
    const trial = caseOf.get(run.case);
    const { needs, isSecondRefused } = replay(trial, run);
    sums.runs += 1;
    if (isSecondRefused && trial.key.second) refused.push(run.case);
    for (const need of trial.key.needs) {
      const [before, now] = [markNeed(need, run.needs), markNeed(need, needs)];
      sums.needs += 1;
      sums.rightBefore += Number(before.isRight);
      sums.rightNow += Number(now.isRight);
      sums.falseYes += Number(now.isFalseYes);
      if (before.isRight && !now.isRight) {
        lost.push(`${run.case}: "${need.words.join(" ")}" is ${need.status}, now ${now.said.join(", ") || "-"}`);
      }
    }
  }
  return { ...sums, lost, refused };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(compare(process.argv[2] ?? "practice"));
