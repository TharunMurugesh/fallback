// What Fallback's agents can do on this page: read the result, suggest a drill, and, while a challenge runs,
// work through the visitor's needs. None of it starts or changes a drill, because only the visitor can.

import { followUp, reportFindings, splitNote } from "./challenge-desk.js";
import { readPastedList, suggestCompanies } from "./list-desk.js";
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
  registerChallengeActions(actions);
  registerListActions(actions);
}

/** Each reply says what to do next. Told once at the start, the free model skipped steps. */
function registerChallengeActions(actions) {
  const list = (items, description) => ({ type: "array", maxItems: 12, items, description });
  const need = { type: "integer", minimum: 1, maximum: 99, description: "Its number." };
  const action = (name, description, properties, execute) =>
    actions.register({
      name,
      description,
      effect: "read", // It only writes on the page's own list, for this one challenge.
      inputSchema: { type: "object", additionalProperties: false, required: Object.keys(properties), properties },
      execute,
    });
  action(
    "split_note",
    "Lists the needs in user_note. Returns the supplier's question.",
    { needs: list({ type: "string", maxLength: 200 }, "Each need, word for word.") },
    splitNote,
  );
  action(
    "follow_up",
    "Names the company that the reply depends on.",
    {
      company: { type: "string", maxLength: 100, description: "From companies_behind." },
      needs: list(need, "Needs that depend on it."),
    },
    followUp,
  );
  action(
    "report_findings",
    "Says what the replies mean for each need.",
    {
      findings: list(
        {
          type: "object",
          additionalProperties: false,
          required: ["need", "status", "quote"],
          properties: {
            need,
            status: { type: "string", enum: ["yes", "no", "depends", "nobody knows"] },
            quote: { type: "string", maxLength: 600, description: "Word for word." },
          },
        },
        "One for each need.",
      ),
    },
    reportFindings,
  );
}

/** For our reader agent alone. The page checks every name against the text, and the visitor ticks what applies. */
function registerListActions(actions) {
  actions.register({
    name: "read_pasted_list",
    description: "Reads the list of companies that the visitor pasted.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: readPastedList,
  });
  const text = (maxLength, description) => ({ type: "string", maxLength, description });
  actions.register({
    name: "suggest_companies",
    description: "Suggests companies from the pasted list to the visitor. 10 at most in one call.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["companies"],
      properties: {
        companies: {
          type: "array",
          maxItems: 20,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["name", "used_for", "web_address"],
            properties: {
              name: text(100, "Copied word for word."),
              used_for: text(100, "What it does, in 5 words or fewer."),
              web_address: text(100, "Its main site, such as stripe.com. Empty if you aren't sure."),
            },
          },
        },
      },
    },
    execute: suggestCompanies,
  });
}
