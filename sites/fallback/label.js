// @ts-check

import {
  DOESNT_KNOW,
  hoursFor,
  isAbout,
  kindsIn,
  largestAmount,
  normal,
  openingHours,
  PARTNER,
  SAYS_NO,
} from "./terms.js";

/** @typedef {"No" | "Unknown" | "Conditionally" | "Yes"} Label */

/** @type {Label[]} */
export const LABELS = ["No", "Unknown", "Conditionally", "Yes"];

const UNFINISHED = ["not asked", "no reply", "not worked out"];
export const isUnfinished = ({ status }) => UNFINISHED.includes(status);

const FIRST =
  /\b(?:if|unless|until|provided|providing|assuming|depend(?:s|ing|ent)?|as long as|so long as|subject to|on condition|pending|as soon as|after|(?<!\bat )once(?! (?:an?|per|every|each)\b))\b/i;
const NOTICE = /\b(?:hours?|days?|weeks?|months?)(?:['’]s?|s['’])? (?:written |advance )?notice\b|\bnotice of\b/i;
const PARTNER_AGREES = new RegExp(
  `\\b(?:approved|agreed|confirmed|registered|cleared) (?:by|with) ${PARTNER}|\\b${PARTNER} (?:must|has to|have to|needs? to|decides?|approves?)\\b`,
  "iu",
);
const UNSURE =
  /\b(?:usually|normally|typically|might|maybe|perhaps|planned|planning|plan to|aim to|hope to|expect to|where possible|not yet)\b/i;
const TURNS_A_NO = /\b(?:unless|until)\b/i;

/** @param {import("./needs.js").Need} need */
export function isCondition({ text, status, quote, note = "" }) {
  if (status !== "depends" || quote === "" || note !== "") return false;
  const said = normal(quote);
  if (DOESNT_KNOW.test(said) || UNSURE.test(said) || /\?\s*$/.test(quote)) return false;
  if (SAYS_NO.test(said) && !TURNS_A_NO.test(said)) return false;
  if (!isAbout(quote, text)) return false;
  const offered = largestAmount(quote);
  if (offered > 0 && offered < largestAmount(text)) return false;
  if (kindsIn(text) === "when" && hoursFor(quote, text)?.status === "no") return false;
  return FIRST.test(quote) || NOTICE.test(quote) || PARTNER_AGREES.test(quote) || openingHours(quote) !== null;
}

/**
 * @param {import("./needs.js").Need} need
 * @returns {Label}
 */
export function labelOf(need) {
  if (need.status === "yes") return "Yes";
  if (need.status === "no") return "No";
  if (need.status === "says so") return "Conditionally";
  return isCondition(need) ? "Conditionally" : "Unknown";
}

/**
 * @param {Label[]} labels
 * @returns {Label}
 */
export const worstOf = (labels) => LABELS.find((label) => labels.includes(label)) ?? "Yes";

/**
 * @template {import("./needs.js").Need} N
 * @param {N[]} found
 * @returns {N}
 */
export function worstFinding(found) {
  const answered = found.filter((need) => !isUnfinished(need));
  if (answered.length === 0) return found[0];
  const worst = worstOf(answered.map(labelOf));
  return /** @type {N} */ (answered.find((need) => labelOf(need) === worst));
}

/**
 * @param {object} known
 * @param {string} known.verdict
 * @param {Label[]} known.causes
 * @param {boolean} known.isNeedNamed
 * @returns {Label | null}
 */
export function overallLabel({ verdict, causes, isNeedNamed }) {
  if (verdict === "not_needed") return null;
  const label = worstOf(causes);
  return isNeedNamed || label === "No" || label === "Unknown" ? label : null;
}
