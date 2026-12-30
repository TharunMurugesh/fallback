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
  if (offered.includes("website_read_pasted_list")) return readerStep(results);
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
  if (request.startsWith("Read the pasted list")) {
    return results.reader ? { text: "Done." } : { tools: [["reader", { request: "Read the pasted list." }]] };
  }
  if (!request.startsWith("Challenge")) {
    if (!results.website_read_result) return { tools: [["website_read_result", {}]] };
    return { text: "The page shows the result. (Scripted reply.)" };
  }
  if (!results.challenger) return { tools: [["challenger", { request: "Challenge the result on the page" }]] };
  return { text: `Summary: ${results.challenger}` };
}

/** Takes the first cell of each line for a company, and also makes one up, as a model sometimes does. */
function readerStep(results) {
  if (!results.website_read_pasted_list) return { tools: [["website_read_pasted_list", {}]] };
  if (results.website_suggest_companies) return { text: "Done." };
  const { pasted_text = "" } = JSON.parse(results.website_read_pasted_list).result;
  const companies = pasted_text
    .split("\n")
    .map((line) => line.split("|").map((cell) => cell.trim()))
    .filter(([name, used_for]) => name && used_for)
    .map(([name, used_for]) => ({ name, used_for, web_address: `${name.toLowerCase().split(" ")[0]}.example` }));
  const madeUp = { name: "Invented Cloud", used_for: "hosting", web_address: "invented.example" };
  return { tools: [["website_suggest_companies", { companies: [...companies, madeUp] }]] };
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
  if (!results.website_split_note) {
    return { tools: [["website_split_note", { needs: page.user_note.split(/, | and /).filter(Boolean) }]] };
  }
  const { needs = [], question_for_supplier } = JSON.parse(results.website_split_note).result;
  if (!results.supplier) return { tools: [["supplier", { request: question_for_supplier }]] };

  /** The sentence that decides a need. One with a condition or a "no" comes first. */
  const sentenceFor = ({ text }, reply) => {
    if (/ is down$/.test(text)) return sentences(reply).find((sentence) => /is down/.test(sentence)) ?? "";
    const told = /(tur|sun|mon|fri)day|night|morning/.test(text) ? /desk|any hour|closed/ : /an hour|the hour|add more/;
    const about = sentences(reply).filter((sentence) => told.test(sentence));
    return about.find((sentence) => /if our|closed/.test(sentence)) ?? about.at(0) ?? "";
  };
  const isPassedOn = (need) => /if our/.test(sentenceFor(need, results.supplier));
  const passedOn = needs.filter(isPassedOn);
  const behind = page.companies_behind.find(({ name }) => /telecom/i.test(name)) ?? page.companies_behind[0];
  if (passedOn.length > 0 && behind && !results.website_follow_up) {
    const numbers = passedOn.map(({ need }) => need);
    return { tools: [["website_follow_up", { company: behind.name, needs: numbers }]] };
  }
  if (/Call company_behind/.test(results.website_follow_up) && !results.company_behind) {
    const times = passedOn.map(({ text }) => text).filter((text) => /day|night|morning/.test(text));
    const question = `Can a customer add 50,000 more texts an hour today?${times.map((time) => ` And ${time}?`).join("")}`;
    return { tools: [["company_behind", { request: question }]] };
  }
  if (!results.website_report_findings) {
    const findings = needs.map((need) => {
      const quote = sentenceFor(need, (isPassedOn(need) && results.company_behind) || results.supplier);
      if (!quote) return { need: need.need, status: "nobody knows", quote };
      return {
        need: need.need,
        status: /if our|is down/.test(quote) ? "depends" : /closed|20,000/.test(quote) ? "no" : "yes",
        quote,
      };
    });
    return { tools: [["website_report_findings", { findings }]] };
  }
  return { text: `Replies: ${results.supplier} ${results.company_behind ?? ""}`.trim() };
}

const sentences = (text) => text.split(/(?<=[.!?])\s+/);

/** A company's agent knows only the facts in its instructions. This gives those about volume and hours. */
function companyReply(instructions, question) {
  const facts = instructions.split("\n").filter((line) => line.startsWith("- "));
  const about = (asked, told) => (asked.test(question) ? facts.filter((line) => told.test(line)).slice(0, 1) : []);
  const found = [
    ...about(/an hour|most often|codes/, /\d,000 .*an hour/),
    ...about(/set aside for you/, /set aside for us/),
    ...about(/within an hour/, /two hours/),
    ...about(/is down/, /is down/),
    ...about(/(mon|tues|wednes|thurs|fri|satur|sun)day|weekend|night|morning/i, /any hour|desk/),
  ].map((line) => line.slice(2));
  return found.join(" ") || "I don't know";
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
