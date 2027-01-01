// @ts-check

import { companyId } from "./host.js";

/**
 * @typedef {object} Question
 * @property {string} drill
 * @property {string} failure
 * @property {string} failure_name
 * @property {number} lasts_minutes
 * @property {number} accept_minutes
 * @property {string} today
 */

/** @typedef {{ for: string, any_of: { host: string, name: string }[], switch_minutes?: number }} Group */

/**
 * @typedef {object} Answer
 * @property {string} [missing]
 * @property {string} [format]
 * @property {{ drill: string, failure: string, lasts_minutes: number }} [question]
 * @property {string} [answer]
 * @property {number} [back_after_minutes]
 * @property {string} [hosting]
 * @property {Group[]} [needs]
 * @property {boolean} [needs_left_out]
 * @property {string} [reviewed_on]
 * @property {string[]} [serves]
 * @property {"user"} [from]
 */

export const FORMAT = "fallback-answer/1";
export const MAX_AGE_DAYS = 365;

const MAX_GROUPS = 6;
const MAX_COMPANIES_IN_GROUP = 6;
const CLOCK_SLACK_DAYS = 1;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const HAS_NOTHING_TO_SAY = ["unknown", "declined"];
const SAYS_WHAT_HAPPENS = ["works", "stops", "recovers"];

/**
 * @param {Answer | undefined} answer
 * @param {Question} question
 * @param {string} host
 * @returns {string | null}
 */
export function answerProblem(answer, question, host) {
  if (!answer) return "not asked";
  if (answer.missing) return answer.missing;
  if (answer.format !== FORMAT) return "invalid";
  if (!isForThisDrill(answer.question, question)) return "another question";
  const says = answer.answer ?? "";
  if (HAS_NOTHING_TO_SAY.includes(says)) return says;
  if (!SAYS_WHAT_HAPPENS.includes(says)) return "invalid";
  if (answer.answer === "recovers" && !isWholeNumber(answer.back_after_minutes, 1)) return "invalid";
  if (answer.hosting != null && !["own", "listed"].includes(answer.hosting)) return "invalid";
  if (answer.needs != null && needsProblem(answer.needs, host)) return "invalid";
  if (answer.needs_left_out != null && typeof answer.needs_left_out !== "boolean") return "invalid";

  const age = daysBetween(answer.reviewed_on, question.today);
  if (Number.isNaN(age) || age < -CLOCK_SLACK_DAYS) return "invalid date";
  if (age > MAX_AGE_DAYS) return "out of date";

  const isTheFailedCompany = host === companyId(question.failure);
  return isTheFailedCompany && answer.answer !== "stops" ? "failed company says it is up" : null;
}

/** @param {Answer} answer */
export function statedDowntime(answer) {
  if (answer.answer === "works") return 0;
  if (answer.answer === "stops") return Infinity;
  return answer.back_after_minutes ?? Infinity;
}

export function isWholeNumber(value, least) {
  return Number.isInteger(value) && value >= least;
}

export function isDate(text) {
  return !Number.isNaN(dayNumber(text));
}

function isForThisDrill(asked, question) {
  return (
    asked?.drill === question.drill &&
    asked.failure === question.failure &&
    asked.lasts_minutes === question.lasts_minutes
  );
}

/**
 * @param {unknown} needs
 * @param {string} host
 * @returns {string | null}
 */
export function needsProblem(needs, host) {
  if (!isListOfUpTo(needs, MAX_GROUPS)) return `needs must have 1 to ${MAX_GROUPS} groups.`;
  return firstProblem(needs, (group) => groupProblem(group, host));
}

function groupProblem(group, host) {
  const companies = group?.any_of;
  if (!isListOfUpTo(companies, MAX_COMPANIES_IN_GROUP)) {
    return `any_of must have 1 to ${MAX_COMPANIES_IN_GROUP} companies.`;
  }
  if (companies.length > 1 && !isWholeNumber(group.switch_minutes, 0)) {
    return "switch_minutes is missing from a group of two or more companies.";
  }
  return firstProblem(companies, (company) => companyProblem(company, host));
}

function companyProblem(company, host) {
  const id = companyId(company?.host);
  if (id === null) return `The host "${String(company?.host).slice(0, 100)}" isn't a public company's host name.`;
  if (id === host) return `The answer lists its own host, ${id}, in needs.`;
  const hasName = typeof company.name === "string" && company.name.trim() !== "";
  return hasName ? null : `The company at ${id} has no name.`;
}

function firstProblem(items, problemOf) {
  for (const item of items) {
    const problem = problemOf(item);
    if (problem) return problem;
  }
  return null;
}

function isListOfUpTo(value, most) {
  return Array.isArray(value) && value.length > 0 && value.length <= most;
}

function daysBetween(earlier, later) {
  return dayNumber(later) - dayNumber(earlier);
}

function dayNumber(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return NaN;
  const date = new Date(`${text}T00:00:00Z`);
  const isReal = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
  return isReal ? date.getTime() / MS_PER_DAY : NaN;
}
