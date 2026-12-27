// The two simpler designs that Fallback's agents are compared with (QR-07). Both use the same model and the
// same definitions of each status as our challenger, and both see every company behind the supplier.

import { readFileSync } from "node:fs";
import { CostReader } from "../proxy/cost.js";
import { factsForAssistant } from "../scripts/build.js";
import { MODELS } from "../scripts/local-proxy.js";

const MAX_OUTPUT = 800; // More than our own agents may use for one reply.

const RULES = `Split the note into separate needs, each copied word for word. An amount is one need. A day or a time is another. Anything else they can't do without is one more.

For each need, give a status:
- "yes" only if a company says that they can do exactly this. "no" if a company rules it out, for example because its hours leave out that day, or its amount is too small. "depends" if there is still a condition. "nobody knows" if no company says anything about it.
- If the supplier can do something only if another company can, find that other company's words, and let them decide. If they meet the condition, it is "yes". If they rule it out, it is "no". It stays "depends" only when that company says nothing about it.
- Compare amounts, and compare days and times with opening hours.
- quote: the sentence that decides it, copied word for word. Leave it empty only for "nobody knows".

Answer with JSON only, and think in "why" before you choose the status: [{"need": "", "why": "", "quote": "", "status": ""}]`;

/** One model reads the public facts of the supplier and of every company behind it. It never sees `on_request`. */
export async function reader(ai, { note, supplier, behind }) {
  const all = [supplier, ...behind].map((company) => `${titleOf(company)}\n${bullets(company.facts)}`);
  const call = await ask(ai, [
    {
      role: "system",
      content: `A firm wants to know whether a backup supplier can really do what it needs. You read what the companies publish about themselves.\n\n${RULES}`,
    },
    { role: "user", content: `The firm's note: ${note}\n\n${all.join("\n\n")}` },
  ]);
  return { calls: [], needs: needsIn(call.text), answer: call.text, units: call.units };
}

/** The note goes to every company's own agent as it is. Then one model reads the replies. */
export async function straight(ai, { note, supplier, behind }) {
  const companies = [supplier, ...behind];
  const calls = await Promise.all(
    companies.map(async (company) => {
      const { text, units } = await ask(ai, [
        { role: "system", content: companyInstructions(company) },
        { role: "user", content: note },
      ]);
      return { to: company.id, question: note, reply: text, units };
    }),
  );
  const replies = calls.map(({ reply }, index) => `${titleOf(companies[index])}\n${reply}`);
  const call = await ask(ai, [
    {
      role: "system",
      content: `A firm wants to know whether a backup supplier can really do what it needs. Its note was sent to the supplier and to the companies behind it. You read their replies.\n\n${RULES}`,
    },
    { role: "user", content: `The firm's note: ${note}\n\n${replies.join("\n\n")}` },
  ]);
  const units = calls.reduce((total, one) => total + one.units, call.units);
  return {
    calls: calls.map(({ to, question, reply }) => ({ to, question, reply })),
    ...{ needs: needsIn(call.text), answer: call.text, units },
  };
}

const bullets = (facts) => facts.map((fact) => `- ${fact}`).join("\n");
const titleOf = ({ name, service, for: job }) =>
  job
    ? `${name}, which the supplier uses for ${job}. Its service: ${service}.`
    : `${name}, the supplier. Its service: ${service}.`;

/** The same instructions that a company's agent has on its own site. */
function companyInstructions({ name, service, facts, on_request }) {
  const kit = readFileSync(new URL("../kit/assistant.hocon", import.meta.url), "utf8");
  const [, instructions] = kit.match(/"instructions": """\n([\s\S]*?)"""/) ?? [];
  if (!instructions) throw new Error("The kit's instructions weren't found");
  return instructions
    .replace("{{who}}", name)
    .replace("{{service}}", service)
    .replace("{{agent_facts}}", factsForAssistant(facts, on_request));
}

/**
 * One call to the model. A connection that breaks says nothing about a design, so the call is made again. Our
 * own agents get a second try too, from the proxy. A bad answer is never asked for twice.
 */
async function ask(ai, messages, pauses = [1000, 4000]) {
  try {
    return await askOnce(ai, messages);
  } catch (error) {
    if (pauses.length === 0) throw error;
    await new Promise((resolve) => setTimeout(resolve, pauses[0]));
    return ask(ai, messages, pauses.slice(1));
  }
}

async function askOnce(ai, messages) {
  const stream = await ai.run(MODELS.default, {
    ...{ messages, stream: true, max_completion_tokens: MAX_OUTPUT },
    chat_template_kwargs: { enable_thinking: false }, // As in our proxy.
  });
  const cost = new CostReader(MODELS.default);
  const decoder = new TextDecoder();
  let sent = "";
  for await (const piece of stream) {
    cost.read(piece);
    sent += decoder.decode(piece, { stream: true });
  }
  return { text: wordsIn(sent), units: cost.units ?? 0 };
}

/** The words of a streamed chat reply. */
export function wordsIn(sent) {
  const lines = sent.split("\n").filter((line) => line.startsWith("data: {"));
  return lines
    .map((line) => JSON.parse(line.slice(6)).choices?.[0]?.delta?.content ?? "")
    .join("")
    .trim();
}

/** The list in a model's answer, also when it is in a code block. An answer without one has no needs. */
export function needsIn(answer) {
  try {
    const list = JSON.parse(answer.slice(answer.indexOf("["), answer.lastIndexOf("]") + 1));
    return list
      .filter((one) => typeof one?.need === "string" && typeof one.status === "string")
      .map(({ need, status, quote }) => ({ text: need, status: status.toLowerCase(), quote: String(quote ?? "") }));
  } catch {
    return [];
  }
}
