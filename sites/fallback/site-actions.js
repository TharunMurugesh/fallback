// The one thing Fallback's agents can do on this page: read the result.

import { readResult } from "./result-store.js";

/** The challenge runtime calls this when it loads the page's own agents. */
export function registerActions(actions) {
  actions.register({
    name: "read_result",
    description:
      "Reads the drill on this page: the question, the result, the companies and the user's note. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: readResult,
  });
}
