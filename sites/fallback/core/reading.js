// @ts-check
// The user's own reading of a company that gave no usable answer (FR-58). It becomes an answer in the
// same format and follows the same rules (BR-13), but it is kept apart from the real answers, so that
// a real one always wins. Rules: docs/architecture.md, section 4.7.

import { answerProblem, FORMAT } from "./answer.js";
import { companyId } from "./host.js";

export const SOURCES = ["contract", "call", "public page", "other"];
/** Each company on a reading is a group of its own, and an answer has six groups at most. */
export const MAX_COMPANIES = 6;

/**
 * What the user typed. It has no drill ID, so it can be used again when the same question is asked again.
 * @typedef {object} Reading
 * @property {"works" | "stops" | "recovers"} answer
 * @property {number} [back_after_minutes] From the start of the failure.
 * @property {{ host: string, name: string }[]} needs Every company it can't run without.
 * @property {string} source One of SOURCES: where the user read it.
 * @property {string} reviewed_on The date of that source.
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
    // The user isn't asked which companies can stand in for each other, so every one counts as needed.
    ...(needs.length > 0 && { needs: needs.map((company) => ({ for: "its service", any_of: [company] })) }),
    from: "user",
  };
}

/** Whether the user may enter a reading: the company was asked, or left out, and has no usable answer. */
export function isOpenToReading({ question, answers }, host) {
  const isTheFailedCompany = host === companyId(question.failure);
  return Object.hasOwn(answers, host) && !isTheFailedCompany && answerProblem(answers[host], question, host) !== null;
}

/**
 * Every company's answer, with the user's reading in place of one that can't be used. A reading of a
 * company that hasn't had its turn yet is left out, or that company would never be asked.
 * @param {Drill} drill
 * @returns {Record<string, import("./answer.js").Answer>}
 */
export function knownAnswers(drill) {
  const known = { ...drill.answers };
  for (const [host, reading] of Object.entries(drill.readings ?? {})) {
    if (!isOpenToReading(drill, host)) continue;
    const answer = answerFrom(reading, drill.question);
    if (answerProblem(answer, drill.question, host) === null) known[host] = answer;
  }
  return known;
}
