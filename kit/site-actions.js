const FACTS = new URL("./facts.json", import.meta.url);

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
