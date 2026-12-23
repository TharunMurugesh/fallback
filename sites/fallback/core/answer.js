// Decides whether an answer can be used for this drill. Never repairs one.
// Rules: docs/architecture.md, sections 6.4 and 6.5.

import { companyId } from "./host.js";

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
 * @param {object | undefined} answer A supplier's answer, or `{ missing: reason }`.
 * @param {object} question
 * @param {string} host The company ID it was filed under.
 * @returns {string | null}
 */
export function answerProblem(answer, question, host) {
  if (!answer) return "not asked";
  if (answer.missing) return answer.missing;
  if (answer.format !== FORMAT) return "invalid";
  if (!isForThisDrill(answer.question, question)) return "another question";
  if (HAS_NOTHING_TO_SAY.includes(answer.answer)) return answer.answer;
  if (!SAYS_WHAT_HAPPENS.includes(answer.answer)) return "invalid";
  if (answer.answer === "recovers" && !isWholeNumber(answer.back_after_minutes, 1)) return "invalid";
  if (answer.hosting != null && !["own", "listed"].includes(answer.hosting)) return "invalid";
  if (answer.needs != null && !areValidNeeds(answer.needs, host)) return "invalid";

  const age = daysBetween(answer.reviewed_on, question.today);
  if (Number.isNaN(age) || age < -CLOCK_SLACK_DAYS) return "invalid date";
  if (age > MAX_AGE_DAYS) return "out of date";

  const isTheFailedCompany = host === companyId(question.failure);
  return isTheFailedCompany && answer.answer !== "stops" ? "failed company says it is up" : null;
}

/** How long a usable answer says the company is down, in minutes from the start of the failure. */
export function statedDowntime(answer) {
  if (answer.answer === "works") return 0;
  return answer.answer === "recovers" ? answer.back_after_minutes : Infinity;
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
