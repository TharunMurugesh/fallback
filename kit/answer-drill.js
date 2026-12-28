// @ts-check
// Turns a supplier's facts into its answer to one drill question. Pure, so it needs no server.

/**
 * @param {Record<string, any>} facts The supplier's facts.json.
 * @param {{ drill: string, failure: string, lasts_minutes: number }} question
 */
export function answerDrill(facts, { drill, failure, lasts_minutes }) {
  const reply = { format: "fallback-answer/1", question: { drill, failure, lasts_minutes } };
  const fact = Object.hasOwn(facts.answers, failure) ? facts.answers[failure] : undefined;

  // Nothing on file must never read as "works".
  if (!fact) return { ...reply, answer: "unknown" };
  if (fact.answer === "unknown" || fact.answer === "declined") return { ...reply, answer: fact.answer };

  return {
    ...reply,
    answer: fact.answer,
    ...(fact.answer === "recovers" && { back_after_minutes: backAfter(fact, failure, lasts_minutes) }),
    applies_to: { service: facts.service, plan: facts.plan },
    basis: facts.basis,
    reviewed_on: facts.reviewed_on,
    ...(facts.hosting && { hosting: facts.hosting }),
    ...(facts.needs && { needs: facts.needs }),
    ...(facts.needs_left_out && { needs_left_out: facts.needs_left_out }),
    ...(facts.serves && { serves: facts.serves }),
  };
}

/** `restart_minutes` counts from the end of the failure, so a longer failure gives a later time. */
function backAfter(fact, failure, lastsMinutes) {
  if (fact.back_after_minutes !== undefined) return fact.back_after_minutes;
  if (fact.restart_minutes !== undefined) return lastsMinutes + fact.restart_minutes;
  throw new Error(
    `facts.json: the answer for ${failure} is "recovers", so it needs restart_minutes or back_after_minutes`,
  );
}
