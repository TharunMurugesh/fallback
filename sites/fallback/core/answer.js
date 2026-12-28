// @ts-check
// Decides whether an answer can be used for this drill. Never repairs one.
// Rules: docs/architecture.md, sections 6.4 and 6.5.

import { companyId } from "./host.js";

/**
 * What the page needs to know about the drill.
 * @typedef {object} Question
 * @property {string} drill
 * @property {string} failure The host of the company that fails.
 * @property {string} failure_name
 * @property {number} lasts_minutes
 * @property {number} accept_minutes The longest downtime the user can accept. Never sent to a supplier.
 * @property {string} today Such as "2026-12-23". Passed in, so the same input always gives the same result.
 */

/**
 * Companies that can stand in for each other.
 * @typedef {{ for: string, any_of: { host: string, name: string }[], switch_minutes?: number }} Group
 */

/**
 * A company's answer, or only `missing` with the reason there is none. Section 6.4 of the architecture.
 * @typedef {object} Answer
 * @property {string} [missing]
 * @property {string} [format]
 * @property {{ drill: string, failure: string, lasts_minutes: number }} [question]
 * @property {string} [answer]
 * @property {number} [back_after_minutes]
 * @property {string} [hosting]
 * @property {Group[]} [needs]
 * @property {boolean} [needs_left_out] True when the supplier needs companies that `needs` doesn't name.
 * @property {string} [reviewed_on]
 * @property {string[]} [serves] Hosts of customers that agreed to be named. Never changes a verdict.
 * @property {"user"} [from] Set on the user's own reading.
 */

export const FORMAT = "fallback-answer/1";
export const MAX_AGE_DAYS = 365;

const MAX_GROUPS = 6;
const MAX_COMPANIES_IN_GROUP = 6;
const CLOCK_SLACK_DAYS = 1; // The supplier may be a day ahead of the user's time zone.
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const HAS_NOTHING_TO_SAY = ["unknown", "declined"];
const SAYS_WHAT_HAPPENS = ["works", "stops", "recovers"];

/**
 * Why an answer can't be used, or null when it can.
 * @param {Answer | undefined} answer
 * @param {Question} question
 * @param {string} host The company ID it was filed under.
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

/**
 * How long a usable answer says the company is down, in minutes from the start of the failure.
 * @param {Answer} answer
 */
export function statedDowntime(answer) {
  if (answer.answer === "works") return 0;
  if (answer.answer === "stops") return Infinity; // Whatever else it says.
  return answer.back_after_minutes ?? Infinity;
}

export function isWholeNumber(value, least) {
  return Number.isInteger(value) && value >= least;
}

/** Whether text is a real date written as 2026-12-23. */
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
 * What is wrong with the companies an answer lists, for the person who wrote it. Null when nothing is.
 * @param {unknown} needs
 * @param {string} host The company ID the answer was filed under.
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
  // JavaScript turns 31 February into 3 March, so check that the date survived.
  const isReal = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
  return isReal ? date.getTime() / MS_PER_DAY : NaN;
}
