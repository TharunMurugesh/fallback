// @ts-check

import { answerProblem, FORMAT } from "./answer.js";
import { companyId } from "./host.js";

export const SOURCES = ["contract", "call", "public page", "other"];
export const MAX_COMPANIES = 6;

/**
 * @typedef {object} Reading
 * @property {"works" | "stops" | "recovers"} [answer]
 * @property {number} [back_after_minutes]
 * @property {{ host: string, name: string, for?: string }[]} needs
 * @property {string} source
 * @property {string} reviewed_on
 */

/** @typedef {{ question: import("./answer.js").Question, answers: Record<string, import("./answer.js").Answer>, readings?: Record<string, Reading> }} Drill */

/**
 * @param {Reading} reading
 * @param {import("./answer.js").Question} question
 * @returns {import("./answer.js").Answer}
 */
export function answerFrom({ answer, back_after_minutes, needs, reviewed_on }, { drill, failure, lasts_minutes }) {
  return {
    format: FORMAT,
    question: { drill, failure, lasts_minutes },
    answer,
    ...(answer === "recovers" && { back_after_minutes }),
    reviewed_on,
    ...(needs.length > 0 && {
      needs: needs.map(({ host, name, for: use }) => ({ for: use || "its service", any_of: [{ host, name }] })),
    }),
    from: "user",
  };
}

export function isOpenToReading({ question, answers }, host) {
  const isTheFailedCompany = host === companyId(question.failure);
  return Object.hasOwn(answers, host) && !isTheFailedCompany && answerProblem(answers[host], question, host) !== null;
}

/**
 * @param {Drill} drill
 * @returns {Record<string, import("./answer.js").Answer>}
 */
export function knownAnswers(drill) {
  const known = { ...drill.answers };
  for (const [host, reading] of Object.entries(drill.readings ?? {})) {
    if (!reading.answer || !isOpenToReading(drill, host)) continue;
    const answer = answerFrom(reading, drill.question);
    if (answerProblem(answer, drill.question, host) === null) known[host] = answer;
  }
  return known;
}

/**
 * @param {Drill} drill
 * @returns {Record<string, import("./answer.js").Answer>}
 */
export function onlyLists(drill) {
  const lists = {};
  for (const [host, reading] of Object.entries(drill.readings ?? {})) {
    if (reading.answer || reading.needs.length === 0 || !isOpenToReading(drill, host)) continue;
    const list = answerFrom({ ...reading, answer: "works" }, drill.question);
    if (answerProblem(list, drill.question, host) === null) lists[host] = list;
  }
  return lists;
}
