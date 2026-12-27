// @ts-check
// Says which companies to ask next. Rules: docs/architecture.md, section 4.3.

import { answerProblem, statedDowntime } from "./answer.js";
import { companyId } from "./host.js";
import { createWitnessCheck } from "./witness.js";

export const MAX_NEEDED_COMPANIES = 6;

/**
 * The company IDs to ask next, or an empty list when there is nobody left.
 * @param {{ question: import("./answer.js").Question, main: string, backup: string, answers: Record<string, import("./answer.js").Answer>, knownNames?: Record<string, string> }} drill
 * @returns {string[]}
 */
export function nextToAsk(drill) {
  const { question, main, backup, answers } = drill;
  const suppliers = [main, backup];
  const newSuppliers = suppliers.filter((id) => !(id in answers));
  if (newSuppliers.length > 0) return newSuppliers;

  const failed = companyId(question.failure);
  const doubtAbout = createWitnessCheck(drill);
  const chosen = new Set();
  for (const supplier of suppliers) {
    for (const company of neededInFairOrder(answers[supplier], question, supplier)) {
      const id = companyId(company.host);
      const isAlreadyCovered = id === null || id === failed || id in answers || suppliers.includes(id);
      // Its answer couldn't count, so there is no reason to contact it.
      if (!isAlreadyCovered && !doubtAbout(supplier, { id, name: company.name })) chosen.add(id);
    }
  }
  const alreadyRecorded = Object.keys(answers).filter((id) => !suppliers.includes(id)).length;
  return [...chosen].slice(0, Math.max(0, MAX_NEEDED_COMPANIES - alreadyRecorded));
}

/** One company from each group before any group gets a second, so the limit can't leave a group out. */
function neededInFairOrder(answer, question, supplier) {
  if (answerProblem(answer, question, supplier) || !answer?.needs) return [];
  if (statedDowntime(answer) > question.accept_minutes) return []; // Its own word settles it.

  const groups = answer.needs.map((group) => group.any_of);
  const longest = Math.max(...groups.map((group) => group.length));
  const inOrder = [];
  for (let position = 0; position < longest; position++) {
    for (const group of groups) if (group[position]) inOrder.push(group[position]);
  }
  return inOrder;
}
