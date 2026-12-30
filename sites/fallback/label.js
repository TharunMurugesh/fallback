// @ts-check
// Decides the label: will this backup work for you? It only ever takes the worst of what is known, so nothing
// that an agent finds can make it better (FR-99). It has no words for the page in it. Those are in words.js.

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

/** The worst first. Causes are listed in this order too. @type {Label[]} */
export const LABELS = ["No", "Unknown", "Conditionally", "Yes"];

/** These say that a challenge didn't get to a need, and nothing about the company. */
const UNFINISHED = ["not asked", "no reply", "not worked out"];
export const isUnfinished = ({ status }) => UNFINISHED.includes(status);

/** What must happen first, in words that name it. "Only" and "except" are limits, and "when" can be anything. */
const FIRST =
  /\b(?:if|unless|until|provided|providing|assuming|depend(?:s|ing|ent)?|as long as|so long as|subject to|on condition|pending|as soon as|after|(?<!\bat )once(?! (?:an?|per|every|each)\b))\b/i;
const NOTICE = /\b(?:hours?|days?|weeks?|months?)(?:['’]s?|s['’])? (?:written |advance )?notice\b|\bnotice of\b/i;
const PARTNER_AGREES = new RegExp(
  `\\b(?:approved|agreed|confirmed|registered|cleared) (?:by|with) ${PARTNER}|\\b${PARTNER} (?:must|has to|have to|needs? to|decides?|approves?)\\b`,
  "iu",
);
/** Nobody can plan on these, whatever else the sentence says. */
const UNSURE =
  /\b(?:usually|normally|typically|might|maybe|perhaps|planned|planning|plan to|aim to|hope to|expect to|where possible|not yet)\b/i;
/** With one of these, a "no" is what happens when the condition isn't met: "not unless our telecom agrees". */
const TURNS_A_NO = /\b(?:unless|until)\b/i;

/**
 * Whether the company's own sentence says what must happen first. `needs.js` says "depends" about that, and also
 * about a reply that settles nothing. Only the first may be called "Conditionally", so when in doubt this is false.
 * @param {import("./needs.js").Need} need
 */
export function isCondition({ text, status, quote, note = "" }) {
  // A note says why code couldn't compare two amounts, or add them. Then no condition would settle it.
  if (status !== "depends" || quote === "" || note !== "") return false;
  const said = normal(quote);
  if (DOESNT_KNOW.test(said) || UNSURE.test(said) || /\?\s*$/.test(quote)) return false;
  if (SAYS_NO.test(said) && !TURNS_A_NO.test(said)) return false;
  if (!isAbout(quote, text)) return false;
  const offered = largestAmount(quote);
  if (offered > 0 && offered < largestAmount(text)) return false; // Even if it is met, it isn't enough.
  if (kindsIn(text) === "when" && hoursFor(quote, text)?.status === "no") return false;
  return FIRST.test(quote) || NOTICE.test(quote) || PARTNER_AGREES.test(quote) || openingHours(quote) !== null;
}

/** @param {import("./needs.js").Need} need @returns {Label} */
export function labelOf(need) {
  if (need.status === "yes") return "Yes";
  if (need.status === "no") return "No";
  // It reads as a yes, and the visitor can judge that. What code can't read at all is unknown.
  if (need.status === "says so") return "Conditionally";
  return isCondition(need) ? "Conditionally" : "Unknown";
}

/** @param {Label[]} labels @returns {Label} "Yes" when there are none. */
export const worstOf = (labels) => LABELS.find((label) => labels.includes(label)) ?? "Yes";

/**
 * One need that several challenges asked about, the newest first. A second try may finish what the first one
 * didn't, but it can't take back a worse answer. Only the visitor can, by marking that challenge as settled.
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
 * @param {string} known.verdict From core/judge.js. It isn't changed here.
 * @param {Label[]} known.causes The label of each cause.
 * @param {boolean} known.isNeedNamed Whether the visitor named a need, and its challenge isn't settled.
 * @returns {Label | null} Null while there is nothing true to say about the visitor's needs.
 */
export function overallLabel({ verdict, causes, isNeedNamed }) {
  if (verdict === "not_needed") return null;
  const label = worstOf(causes);
  // These two say something good about the visitor's needs, so they wait until there are some.
  return isNeedNamed || label === "No" || label === "Unknown" ? label : null;
}
