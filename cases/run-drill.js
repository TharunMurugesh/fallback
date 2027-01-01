import { judge } from "../sites/fallback/core/judge.js";
import { nextToAsk } from "../sites/fallback/core/plan.js";

/**
 * @param {{ question: object, main: string, backup: string }} setup
 * @param {(host: string) => object} ask
 */
export function runDrill(setup, ask) {
  const answers = {};
  for (let next = nextToAsk({ ...setup, answers }); next.length > 0; next = nextToAsk({ ...setup, answers })) {
    for (const host of next) answers[host] = ask(host);
  }
  return { answers, result: judge({ ...setup, answers }) };
}
