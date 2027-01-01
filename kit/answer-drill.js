// @ts-check

/**
 * @param {Record<string, any>} facts
 * @param {{ drill: string, failure: string, lasts_minutes: number }} question
 */
export function answerDrill(facts, { drill, failure, lasts_minutes }) {
  const reply = { format: "fallback-answer/1", question: { drill, failure, lasts_minutes } };
  const fact = Object.hasOwn(facts.answers, failure) ? facts.answers[failure] : undefined;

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

function backAfter(fact, failure, lastsMinutes) {
  if (fact.back_after_minutes !== undefined) return fact.back_after_minutes;
  if (fact.restart_minutes !== undefined) return lastsMinutes + fact.restart_minutes;
  throw new Error(
    `facts.json: the answer for ${failure} is "recovers", so it needs restart_minutes or back_after_minutes`,
  );
}
