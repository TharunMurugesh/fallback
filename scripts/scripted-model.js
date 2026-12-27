// Stands in for the free models on this computer and in tests. It follows the same steps a good
// model should, and shows nothing about how well a real model does. That is what the live trial is for.

/** Has the same interface as Cloudflare's AI binding. */
export function scriptedModel({ change = (reply) => reply } = {}) {
  const calls = [];
  return {
    calls,
    async run(model, input) {
      calls.push({ model, input });
      const reply = await change(nextStep(input), input, calls.length);
      return stream(model, reply);
    },
  };
}

/** @returns {{ text?: string, tools?: [string, object][] }} */
function nextStep({ messages, tools = [] }) {
  const offered = tools.map((tool) => tool.function.name);
  const results = Object.fromEntries(
    messages.filter((m) => m.role === "tool").map((m) => [m.name, wordsIn(m.content)]),
  );
  const request = messages.findLast((message) => message.role === "user").content;
  if (offered.includes("challenger")) return leadStep(request, results);
  if (offered.includes("supplier")) return challengerStep(results);
  return { text: companyReply(messages[0].content, request) };
}

/** The runtime wraps another agent's reply in JSON. A real model reads only the words in it. */
function wordsIn(content) {
  try {
    const { cruse, text } = JSON.parse(content);
    return cruse ? text : content;
  } catch {
    return content;
  }
}

function leadStep(request, results) {
  if (/what if/i.test(request)) {
    if (!results.website_run_drill) return { tools: [["website_run_drill", worryIn(request)]] };
    return { text: JSON.parse(results.website_run_drill).result.tell_the_visitor };
  }
  if (!request.startsWith("Challenge")) {
    if (!results.website_read_result) return { tools: [["website_read_result", {}]] };
    return { text: "The page shows the result. (Scripted reply.)" };
  }
  if (!results.challenger) return { tools: [["challenger", { request: "Challenge the result on the page" }]] };
  return { text: `Summary: ${results.challenger}` };
}

/** Knows one kind of failure and one unit of time. A real model has to understand the rest. */
function worryIn(request) {
  const [, hours] = request.match(/(\d+) hours?/) ?? [];
  const [, failed] = request.match(/what if (.*?) (?:fails|goes down)/i) ?? [];
  const company_that_fails = failed ?? "unchanged";
  return {
    company_that_fails,
    main_supplier: "unchanged",
    backup_supplier: "unchanged",
    ...(hours && { lasts_minutes: Number(hours) * 60 }),
  };
}

function challengerStep(results) {
  if (!results.website_read_result) return { tools: [["website_read_result", {}]] };
  const { result: page } = JSON.parse(results.website_read_result);
  const onlyAnswer = page.challenger_next_step.split("Answer only: ")[1];
  if (onlyAnswer) return { text: onlyAnswer };
  if (!results.supplier) {
    return {
      tools: [["supplier", { request: "Can a standby customer send 60,000 codes an hour from the first hour?" }]],
    };
  }
  if (/if our telecom/.test(results.supplier) && page.company_behind && !results.company_behind) {
    const question = "If a supplier needs 50,000 more texts an hour today, can you give it?";
    return { tools: [["company_behind", { request: question }]] };
  }
  return { text: `Gap: volume. ${results.supplier} ${results.company_behind ?? ""}`.trim() };
}

/** A company's agent knows only the facts in its instructions. This gives the one about volume. */
function companyReply(instructions, question) {
  const facts = instructions.split("\n").filter((line) => /^- .*\d,000 .*an hour/.test(line));
  return /an hour/.test(question) && facts.length > 0 ? facts[0].slice(2) : "I don't know";
}

const UNITS = 6.4; // What a live call cost on average.

/** Cut into pieces, as a real model streams. The last piece says what the call cost. */
function stream(model, { text = "", tools = [] }) {
  const pieces = text.match(/.{1,20}/gsu) ?? [];
  const chunks = [
    ...pieces.map((content) => ({ delta: { content } })),
    ...tools.map(([name, args], index) => ({
      delta: {
        tool_calls: [
          { index, id: `call_${index}`, type: "function", function: { name, arguments: JSON.stringify(args) } },
        ],
      },
    })),
    { delta: {}, finish_reason: tools.length > 0 ? "tool_calls" : "stop" },
  ];
  const lines = chunks.map((choice) => `data: ${JSON.stringify({ model, choices: [{ index: 0, ...choice }] })}\n\n`);
  const cost = `data: ${JSON.stringify({ model, choices: [], usage: { neurons: UNITS } })}\n\n`;
  return new Response(`${lines.join("")}${cost}data: [DONE]\n\n`).body;
}
