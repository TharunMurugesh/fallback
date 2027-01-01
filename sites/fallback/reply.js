// @ts-check
// Checks what a company sent back. Everything in it is untrusted: it is size-limited and checked
// against the published format before anything else reads it (QR-31). Never repairs a reply.

import { answerProblem, needsProblem } from "./core/answer.js";

export const MAX_REPLY_BYTES = 8 * 1024;

// A reply with one of these can't be shown as the company's answer to this question.
const REJECTED = {
  invalid: ({ needs }, host) => needsProblem(needs, host) ?? "The reply doesn't follow the format.",
  "invalid date": ({ reviewed_on }) => `reviewed_on is "${reviewed_on}", which isn't a real day, or is still to come.`,
  "another question": () => "The reply is about another question. It must repeat the drill, failure and length.",
  "failed company says it is up": () => "The company that fails can't say that it keeps working.",
};

/**
 * @param {new (schema: object, draft: string, stopAtFirst: boolean) => { validate: (value: unknown) => any }} Validator
 * @param {object} schema The published format.
 * @returns {(reply: unknown, question: import("./core/answer.js").Question, host: string) => object} Gives the answer, or
 *   `{ missing: reason, detail }` with what is wrong with it.
 */
export function createReplyChecker(Validator, schema) {
  const validator = new Validator(schema, "2020-12", true);

  return function checkReply(reply, question, host) {
    const text = toJson(reply);
    if (text === undefined) return { missing: "invalid", detail: "The reply isn't JSON data." };
    const bytes = new TextEncoder().encode(text).length;
    if (bytes > MAX_REPLY_BYTES) {
      return { missing: "invalid", detail: `The reply is ${bytes} bytes. The limit is ${MAX_REPLY_BYTES}.` };
    }

    const answer = JSON.parse(text);
    // Only the page writes these two: that an answer is the user's own reading, and that there is none.
    for (const ours of ["from", "missing"]) if (answer) delete answer[ours];
    const { valid, errors } = validator.validate(answer);
    if (!valid) return { missing: "invalid", detail: describe(errors) };

    const problem = answerProblem(answer, question, host);
    if (!problem || !Object.hasOwn(REJECTED, problem)) return answer;
    return { missing: problem, detail: REJECTED[problem](answer, host) };
  };
}

/** Undefined for anything JSON can't hold, such as a value that contains itself. */
function toJson(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return undefined;
  }
}

function describe(errors) {
  const deepest = errors.at(-1);
  return deepest ? `${deepest.instanceLocation}: ${deepest.error}` : "The reply doesn't follow the format.";
}
