// The two things Fallback's agents can do on this page: read the result, and suggest a drill. Neither one
// starts or changes a drill, because only the visitor can.

import { UNCHANGED } from "./proposal.js";
import { readResult } from "./result-store.js";
import { suggestDrill } from "./suggestions.js";

const minutes = (description) => ({ type: "integer", minimum: 1, maximum: 525600, description });
const company = (description) => ({
  type: "string",
  minLength: 1,
  maxLength: 100,
  description: `${description} Pass "${UNCHANGED}" if they don't say.`,
});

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
  // No company is named here. When they were, our lead credited one with what another had said, in 1 of 5
  // real challenges. The visitor types the names, and proposal.js checks them. The three companies are
  // required, because the model put the one that fails under a supplier when it could leave a field out.
  actions.register({
    name: "run_drill",
    description:
      "Shows the visitor a drill to start, or a change to the one on the page. Nothing runs until they click. " +
      "Pass only what the visitor said.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["company_that_fails", "main_supplier", "backup_supplier"],
      properties: {
        company_that_fails: company(
          "Only the name of who fails, or its kind, such as: Cloud X, cloud provider, payment provider.",
        ),
        lasts_minutes: minutes("How long it fails, in minutes."),
        longest_downtime_user_accepts_minutes: minutes("The longest downtime the visitor can accept, in minutes."),
        main_supplier: company("The name of the supplier they use now."),
        backup_supplier: company("The name of their backup, or of the one they want to test."),
      },
    },
    execute: suggestDrill,
  });
}
