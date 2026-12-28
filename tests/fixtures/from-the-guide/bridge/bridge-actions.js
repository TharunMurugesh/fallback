import { answerDrill } from "../drill-answers.js";

// The runtime hides an action from other sites unless it says "bridge" and names its callers.
export function registerActions(actions) {
  actions.register({
    name: "answer_drill",
    description:
      "Says whether Harrowgate Relay still works if the named company fails for the given time. Returns one fallback-answer/1 object. Changes nothing.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["drill", "failure", "lasts_minutes"],
      properties: {
        drill: {
          type: "string",
          minLength: 1,
          maxLength: 100,
          description: "The drill's id, repeated back in the answer.",
        },
        failure: { type: "string", minLength: 1, maxLength: 253, description: "Host name of the company that fails." },
        lasts_minutes: { type: "integer", minimum: 1, description: "How long the failure lasts." },
      },
    },
    execute: answerDrill,
  });
}
