// What this company's assistant can do on its own page. It isn't shared with other sites: they get
// exact drill answers from bridge/bridge-actions.js, without a model.

const FACTS = new URL("./facts.json", import.meta.url);

/** The challenge runtime calls this when it loads the page's assistant. */
export function registerActions(actions) {
  actions.register({
    name: "read_drill_answers",
    description:
      "Reads what this company has published about outages: whether it keeps working when another company " +
      "fails, how fast it recovers, which companies it needs and when this was reviewed. Call it for any " +
      "question about outages or about companies it depends on.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: readAnswers,
  });
}

async function readAnswers() {
  const response = await fetch(FACTS);
  if (!response.ok) throw new Error(`facts.json answered ${response.status}`);
  const { service, reviewed_on, needs = [], answers } = await response.json();
  return { service, reviewed_on, needs, answers };
}
