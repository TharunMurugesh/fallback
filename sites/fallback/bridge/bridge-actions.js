import { FAILURES } from "../choices.js";
import { LENGTHS } from "../first-drill.js";

const address = (path) => new URL(`../format/${path}`, import.meta.url).href;
const ANSWERS = {
  works: "You keep working.",
  recovers: "You stop, and know when you are back.",
  stops: "You stop, and can't say for how long. Also when only part of your service works.",
  unknown: 'You have nothing on file about this company. Never guess "works".',
  declined: "You won't say. That is a proper answer.",
};

export function registerActions(actions) {
  const share = (name, description, execute) =>
    actions.register({
      name,
      description,
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute,
    });
  share(
    "list_failures",
    "Lists the companies whose failure a drill on Fallback can rehearse, and for how many minutes. A supplier can use it to see which failures customers will ask about.",
    () => ({ failures: FAILURES.map(({ host, name }) => ({ host, name })), lasts_minutes: LENGTHS.lasts_minutes }),
  );
  share(
    "explain_format",
    "Explains how a company answers drills from its own site: the format's version, its schema, its guide and what each of the five answers means.",
    () => ({
      format: "fallback-answer/1",
      schema: address("fallback-answer-1.schema.json"),
      guide: address(""),
      answers: Object.entries(ANSWERS).map(([answer, when]) => ({ answer, when })),
    }),
  );
}
