// @ts-check
// Says which needed companies can't back up a supplier's answer. The supplier writes its own list, so it
// could name a company that it controls. The judge and the plan both ask here, so that they can't
// disagree. Rules: BR-2 and BR-17 in docs/requirements.md, and docs/architecture.md, section 4.4.

import { answerProblem } from "./answer.js";
import { companyId, lookOf, mixesAlphabets } from "./host.js";

/**
 * Why a company on a list confirms nothing. `other` is the site that already has its name.
 * @typedef {{ reason: "its name is like the failed company's" | "another site uses its name", other: string } | { reason: "it is on the supplier's own site" | "its name mixes two alphabets" }} Doubt
 */

/** @typedef {{ id: string | null, name: string }} Listed */

/**
 * @param {object} drill
 * @param {import("./answer.js").Question} drill.question
 * @param {string} drill.main
 * @param {string} drill.backup
 * @param {Record<string, import("./answer.js").Answer>} drill.answers
 * @param {Record<string, string>} [drill.knownNames] The page's own list, from company ID to name. A company
 *   on it is the real one.
 * @returns {(lister: string, listed: Listed) => Doubt | null}
 */
export function createWitnessCheck({ question, main, backup, answers, knownNames = {} }) {
  const failed = companyId(question.failure);
  const failedName = lookOf(question.failure_name);
  const realSite = new Map(Object.entries(knownNames).map(([id, name]) => [lookOf(name), id]));
  const sitesNamed = new Map();
  for (const [host, answer] of Object.entries(answers)) {
    if (answerProblem(answer, question, host)) continue;
    for (const { id, name } of companiesOn(answer)) {
      const key = lookOf(name);
      sitesNamed.set(key, new Set(sitesNamed.get(key)).add(id));
    }
  }

  return (lister, { id, name }) => {
    if (id === null || id === failed) return null; // The failed company is down, whoever says so.
    const key = lookOf(name);
    if (key === failedName) return { reason: "its name is like the failed company's", other: String(failed) };

    const real = realSite.get(key);
    // Without a real one to go by, nobody can tell which of two sites is false. So neither counts.
    const other = real ?? [...(sitesNamed.get(key) ?? [])].sort().find((site) => site !== id);
    if (other !== undefined && other !== id) return { reason: "another site uses its name", other };
    if (mixesAlphabets(name)) return { reason: "its name mixes two alphabets" };

    const isSupplier = lister === main || lister === backup;
    return isSupplier && id.endsWith(`.${lister}`) ? { reason: "it is on the supplier's own site" } : null;
  };
}

/**
 * Every company an answer lists, by company ID.
 * @param {import("./answer.js").Answer | undefined} answer
 * @returns {Listed[]}
 */
export function companiesOn(answer) {
  return (answer?.needs ?? []).flatMap((group) =>
    group.any_of.map(({ host, name }) => ({ id: companyId(host), name })),
  );
}
