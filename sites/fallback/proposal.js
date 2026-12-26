// @ts-check
// Turns what the assistant asked for into a drill that the page offers, and tells the assistant what to
// say about it. Nothing here changes the drill: only the visitor's click does (FR-07).
//
// A company must be on the list by a name of its own, because picking the closest one would be a guess (FR-05).
// A length can be any number: the page uses the next stricter one, and the card says so (FR-04).

import { list, setupProblemText } from "./words.js";

/** What the assistant passes for a company that the visitor didn't mention. */
export const UNCHANGED = "unchanged";

/** @typedef {{ host: string, name: string, alsoCalled?: string[] }} Company */
/** @typedef {{ failures: Company[], suppliers: Company[], lengths: { lasts_minutes: number[], accept_minutes: number[] } }} Choices */
/**
 * @typedef {object} Request The input of the `run_drill` action.
 * @property {string} company_that_fails
 * @property {number} [lasts_minutes]
 * @property {number} [longest_downtime_user_accepts_minutes]
 * @property {string} main_supplier
 * @property {string} backup_supplier
 */

/**
 * @param {Request} request A length that is left out keeps its value.
 * @param {Choices} choices
 * @returns {{ change: Record<string, string | number>, asked: Record<string, number> } | { unknown: string, isSupplier: boolean, offered: string[] }}
 *   `change` is for the drill's set-up. `asked` holds each length that the page doesn't offer.
 */
export function readProposal(request, { failures, suppliers, lengths }) {
  const change = /** @type {Record<string, string | number>} */ ({});
  const { company_that_fails: failed } = request;
  const companies = /** @type {const} */ ([
    ["failure", failed, failures],
    ["main", request.main_supplier, suppliers],
    ["backup", request.backup_supplier, suppliers],
  ]);
  for (const [setting, name, offered] of companies) {
    // The free model sometimes puts the company that fails down as a supplier as well.
    if (name === UNCHANGED || (offered === suppliers && name === failed)) continue;
    const company = offered.find((one) => isSameName(one, name));
    if (!company) return { unknown: name, isSupplier: offered === suppliers, offered: offered.map((one) => one.name) };
    change[setting] = company.host;
  }

  const asked = /** @type {Record<string, number>} */ ({});
  const minutes = /** @type {const} */ ([
    ["lasts_minutes", request.lasts_minutes, atLeast],
    ["accept_minutes", request.longest_downtime_user_accepts_minutes, atMost],
  ]);
  for (const [setting, wanted, strictest] of minutes) {
    if (wanted === undefined) continue;
    change[setting] = strictest(lengths[setting], wanted);
    if (change[setting] !== wanted) asked[setting] = wanted;
  }
  return { change, asked };
}

// A longer failure, or less accepted downtime, is the harder test. So rounding never earns good news.
const atLeast = (/** @type {number[]} */ offered, /** @type {number} */ wanted) =>
  offered.find((minutes) => minutes >= wanted) ?? offered[offered.length - 1];
const atMost = (/** @type {number[]} */ offered, /** @type {number} */ wanted) =>
  offered.findLast((minutes) => minutes <= wanted) ?? offered[0];

const isSameName = (/** @type {Company} */ { host, name, alsoCalled = [] }, /** @type {string} */ wanted) => {
  const said = wanted
    .trim()
    .toLowerCase()
    .replace(/^(our|my|the|your) /, "");
  return [host, name, ...alsoCalled].some((known) => known.toLowerCase() === said);
};

// What the action answers. Code writes the sentence, and the assistant passes it on: left to choose, the
// free model dropped a company from the list it was given.

/** @param {string} drill The suggested drill as a sentence, just as the card shows it. */
export const shown = (drill) => ({
  status: "waiting for the visitor",
  drill,
  tell_the_visitor: 'The card above this chat shows the drill. It starts when you click "Run this drill".',
});

export const busy = () => ({
  status: "not shown",
  tell_the_visitor: "A drill or a challenge is still going on. Finish or cancel it on the Drill tab first.",
});

/** @param {{ unknown: string, isSupplier: boolean, offered: string[] }} proposal */
export const notOffered = ({ unknown, isSupplier, offered }) => ({
  status: "not shown",
  tell_the_visitor: isSupplier
    ? `"${unknown}" isn't one of the suppliers listed here, which are ${list(offered)}. To test your own, choose "Another supplier" on the Drill tab.`
    : `"${unknown}" isn't on this page's list. It can rehearse a failure of ${list(offered)}. Which one is closest? Or choose "Another company" on the Drill tab and name it yourself.`,
});

/** @param {string} problem Why the drill can't start, from drill.js. */
export const refused = (problem) => ({ status: "not shown", tell_the_visitor: setupProblemText(problem) });
