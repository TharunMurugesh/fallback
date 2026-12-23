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
 * @property {string} [reviewed_on]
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
  if (answer.needs != null && !areValidNeeds(answer.needs, host)) return "invalid";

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

function areValidNeeds(needs, host) {
  return isListOfUpTo(needs, MAX_GROUPS) && needs.every((group) => isValidGroup(group, host));
}

function isValidGroup(group, host) {
  if (!isListOfUpTo(group?.any_of, MAX_COMPANIES_IN_GROUP)) return false;
  const hasSwitchTime = group.any_of.length === 1 || isWholeNumber(group.switch_minutes, 0);
  return hasSwitchTime && group.any_of.every((company) => isValidCompany(company, host));
}

function isValidCompany(company, host) {
  const id = companyId(company?.host);
  const hasName = typeof company?.name === "string" && company.name.trim() !== "";
  return hasName && id !== null && id !== host; // A supplier that lists itself is invalid.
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
