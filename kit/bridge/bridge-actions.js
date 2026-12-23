// Shares this company's drill answers with any site that asks. Edit facts.json, not this file.

import { answerDrill } from "../answer-drill.js";

const FACTS = new URL("../facts.json", import.meta.url);

/** The challenge runtime calls this inside the bridge page. */
export function registerActions(actions) {
  actions.register({
    name: "answer_drill",
    description:
      "Says whether this company keeps working if another company fails for some time. Read only. " +
      "The answer follows the format fallback-answer/1.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"], // The facts are public files, so nothing here is private.
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["drill", "failure", "lasts_minutes"],
      properties: {
        drill: { type: "string", minLength: 1, maxLength: 100, description: "The drill's ID, repeated back." },
        failure: {
          type: "string",
          minLength: 1,
          maxLength: 253,
          description: "The host name of the company that fails.",
        },
        lasts_minutes: { type: "integer", minimum: 1, maximum: 525600, description: "How long it fails." },
      },
    },
    execute: async (question) => answerDrill(await readFacts(), question),
  });
}

async function readFacts() {
  const response = await fetch(FACTS);
  if (!response.ok) throw new Error(`facts.json answered ${response.status}`);
  return response.json();
}
