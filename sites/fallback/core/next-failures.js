// @ts-check
// Says which other failures would hit the suppliers, from the lists alone. It contacts nobody and uses no
// model. It can only give bad news: a company that isn't on a list may still matter (BR-19).
// Rules: docs/architecture.md, section 4.8.

import { answerProblem } from "./answer.js";
import { companyId } from "./host.js";
import { companiesOn, createWitnessCheck } from "./witness.js";

const MOST = 6;
const WORST_FIRST = ["both", "backup", "main"];

/**
 * @typedef {object} NextFailure
 * @property {string} failure A company ID.
 * @property {string} name As the first list that has it calls it.
 * @property {boolean} isThisDrill The failure of this drill, which is here only when a list is all we have.
 * @property {"both" | "backup" | "main"} hits
 * @property {{ supplier: string, through: string[] }[]} because One for each supplier that it hits.
 *   `through` has the companies in between, and is empty when the supplier lists the failure itself.
 */

/**
 * @param {{ question: import("./answer.js").Question, main: string, backup: string, answers: Record<string, import("./answer.js").Answer>, knownNames?: Record<string, string>, lists?: Record<string, import("./answer.js").Answer> }} drill
 *   `answers` may hold the user's own readings. `lists` has the companies that only a list is known of.
 * @returns {NextFailure[]}
 */
export function nextFailures(drill) {
  const { question, main, backup, lists = {} } = drill;
  const answers = { ...drill.answers, ...lists };
  const doubtAbout = createWitnessCheck({ ...drill, answers });
  const isUsable = (host) => answerProblem(answers[host], question, host) === null;
  /** Each group on a company's list, by company ID. A false site under a real name would only mislead. */
  const groupsOf = (host) =>
    isUsable(host)
      ? (answers[host].needs ?? []).map((group) =>
          companiesOn({ needs: [group] }).filter((company) => !("other" in (doubtAbout(host, company) ?? {}))),
        )
      : [];

  const candidates = new Map();
  const suppliersLists = [main, backup].flatMap((supplier) => groupsOf(supplier).flat());
  for (const { id, name } of [...suppliersLists, ...suppliersLists.flatMap(({ id }) => groupsOf(id).flat())]) {
    if (!candidates.has(id)) candidates.set(id, name);
  }
  const failed = companyId(question.failure);
  for (const host of [main, backup]) candidates.delete(host);
  // A drill that ran has said what this failure does. A list alone hasn't, so then it is still news.
  if (![main, backup].some((supplier) => Object.hasOwn(lists, supplier))) candidates.delete(failed);

  /** How a failure takes a supplier down, or null when the lists don't say that it would. */
  const wayInto = (supplier, failure) => {
    const isHit = ({ id }) =>
      id === failure || groupsOf(id).some((group) => group.length > 0 && group.every((other) => other.id === failure));
    const ways = groupsOf(supplier)
      .filter((group) => group.length > 0 && group.every(isHit))
      .map((group) => group.map(({ id }) => String(id)).filter((id) => id !== failure));
    if (ways.length === 0) return null;
    const [shortest] = ways.sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()));
    return { supplier, through: shortest };
  };

  return [...candidates]
    .map(([failure, name]) => {
      const because = [main, backup].map((supplier) => wayInto(supplier, failure)).filter((way) => way !== null);
      const hits = because.length === 2 ? "both" : because[0]?.supplier === backup ? "backup" : "main";
      return {
        failure,
        name,
        isThisDrill: failure === failed,
        hits: /** @type {NextFailure["hits"]} */ (hits),
        because,
      };
    })
    .filter(({ because }) => because.length > 0)
    .sort((a, b) => WORST_FIRST.indexOf(a.hits) - WORST_FIRST.indexOf(b.hits) || (a.failure < b.failure ? -1 : 1))
    .slice(0, MOST);
}
