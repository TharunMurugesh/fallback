// @ts-check

import { answerProblem } from "./answer.js";
import { companyId } from "./host.js";
import { companiesOn, createWitnessCheck } from "./witness.js";

const MOST = 6;
const WORST_FIRST = ["both", "backup", "main"];

/**
 * @typedef {object} NextFailure
 * @property {string} failure
 * @property {string} name
 * @property {boolean} isThisDrill
 * @property {"both" | "backup" | "main"} hits
 * @property {{ supplier: string, through: string[] }[]} because
 */

/**
 * @param {{ question: import("./answer.js").Question, main: string, backup: string, answers: Record<string, import("./answer.js").Answer>, knownNames?: Record<string, string>, lists?: Record<string, import("./answer.js").Answer> }} drill
 * @returns {NextFailure[]}
 */
export function nextFailures(drill) {
  const { question, main, backup, lists = {} } = drill;
  const answers = { ...drill.answers, ...lists };
  const doubtAbout = createWitnessCheck({ ...drill, answers });
  const isUsable = (host) => answerProblem(answers[host], question, host) === null;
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
  if (![main, backup].some((supplier) => Object.hasOwn(lists, supplier))) candidates.delete(failed);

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
