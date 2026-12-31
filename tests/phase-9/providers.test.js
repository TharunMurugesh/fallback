// When a free AI provider fails or runs out, the next one takes over, and nothing mixes two of them.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { CHALLENGE, Counter } from "../../proxy/counter.js";
import { connect, PROVIDERS } from "../../proxy/providers.js";
import { handle, MODEL_HEADER, STOPPED_HEADER, TICKET_HEADER } from "../../proxy/proxy.js";
import { MODELS, memorySql, UNITS_PER_VISITOR } from "../../scripts/local-proxy.js";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { challenge, headline, openPage, runDrill, runSecondBackup } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const SITE = "https://fallback.example";
const KEYS = { VAAYA_API_KEY: "key-of-vaaya", GROQ_API_KEY: "key-of-groq" };
const [GEMMA, VAAYA, GROQ, GLM] = PROVIDERS.map(({ model }) => model);
const GONE = "3036: You have used up your daily free allocation of 10,000 neurons.";
const MINUTE = 60_000;
const QUESTION = { role: "user", content: "Why did I get this result?" };
const TOOL_RESULT = [
  { role: "assistant", tool_calls: [{ id: "1" }] },
  { role: "tool", content: "A result" },
];

/** `failing` gives a problem for each model: a message for Cloudflare's, a Response for the others. */
function setUp({ failing = {}, keys = KEYS, tokens = 100 } = {}) {
  const at = { time: Date.UTC(2026, 11, 30, 9), failing };
  const calls = [];
  const waits = [];
  const hi = () =>
    new Response(
      `data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":${tokens},"completion_tokens":0}}\n\n`,
    );
  const ai = {
    async run(model, input) {
      calls.push({ model, input });
      if (at.failing[model]) throw new Error(at.failing[model]);
      return hi().body;
    },
  };
  const fetch = async (address, { headers, body, redirect }) => {
    const { model, ...input } = JSON.parse(body);
    calls.push({ model, input, address, headers, redirect });
    return at.failing[model]?.(calls.filter((call) => call.model === model).length) ?? hi();
  };
  const sql = memorySql();
  const services = {
    providers: connect({ AI: ai, ...keys }, fetch),
    counter: new Counter(sql, () => at.time),
    ...{ origins: [SITE], model: MODELS.default, unitsPerVisitor: UNITS_PER_VISITOR },
    wait: async (ms) => waits.push(ms),
  };
  const send = (method, path, { address = "203.0.113.7", ticket = "", messages = [QUESTION] } = {}) =>
    handle(
      new Request(`https://proxy.example/v1/${path}`, {
        method,
        headers: { Origin: SITE, "CF-Connecting-IP": address, ...(ticket && { [TICKET_HEADER]: ticket }) },
        ...(path.startsWith("chat") && { body: JSON.stringify({ model: MODELS.default, messages }) }),
      }),
      services,
    );
  /** Sends one call, and says who answered it, or why nobody did. */
  const call = async (options) => {
    const response = await send("POST", "chat/completions", options);
    const text = await response.text();
    return { model: response.headers.get(MODEL_HEADER), stopped: response.headers.get(STOPPED_HEADER), text };
  };
  const open = async ({ skip = "", address } = {}) =>
    (await send("POST", `challenge${skip && `?skip=${skip}`}`, { address })).json();
  const close = (ticket) => send("DELETE", "challenge", { ticket });
  return { at, calls, waits, sql, call, open, close, asked: () => calls.map(({ model }) => model) };
}
const refuses =
  (status, headers = {}) =>
  () =>
    new Response('{"error":{"code":"nope","message":"key-of-vaaya key-of-groq secret detail"}}', { status, headers });

describe("T9.69 a chat message goes to the next provider, in the agreed order", () => {
  test("Gemma at Cloudflare, Gemma at Vaaya, Qwen at Groq, then GLM at Cloudflare", async () => {
    const failing = {};
    const order = [
      [GEMMA, "5007: broken"],
      [VAAYA, refuses(500)],
      [GROQ, refuses(503)],
      [GLM, "5007: broken"],
    ];
    for (const [model, problem] of order) {
      assert.equal((await setUp({ failing }).call()).model, model);
      failing[model] = problem;
    }
    const { stopped, text } = await setUp({ failing }).call();
    assert.equal(stopped, "model");
    assert.doesNotMatch(text, /secret detail|key-of/);
  });
  test("GLM isn't tried when Cloudflare's units are gone, because it needs the same ones", async () => {
    const { call, asked } = setUp({ failing: { [GEMMA]: GONE, [VAAYA]: refuses(500), [GROQ]: refuses(500) } });
    const { stopped, text } = await call();
    assert.equal(stopped, "allowance");
    assert.match(text, /The free AI is used up for everyone right now\. Drills still work\./);
    assert.ok(!asked().includes(GLM));
  });
  test("a company without a key is left out, so deleting its secret switches it off", async () => {
    const { call } = setUp({ failing: { [GEMMA]: GONE }, keys: { GROQ_API_KEY: "key-of-groq" } });
    assert.equal((await call()).model, GROQ);
  });
  test("a provider that failed is left alone for a minute, so the next message doesn't wait for it", async () => {
    const { at, call, asked } = setUp({ failing: { [GEMMA]: "5007: broken" } });
    await call();
    await call({ address: "203.0.113.8" });
    assert.deepEqual(asked(), [GEMMA, GEMMA, VAAYA, VAAYA]);
    at.failing = {};
    at.time += MINUTE;
    assert.equal((await call()).model, GEMMA);
  });
  test("each company gets only its own key, with thinking off, and no redirect may take the key along", async () => {
    const { call, calls } = setUp({ failing: { [GEMMA]: GONE, [VAAYA]: refuses(500) } });
    await call();
    for (const { address, headers, input, redirect } of calls.filter((one) => one.address)) {
      const name = new URL(address).hostname === "vaaya.ai" ? "vaaya" : "groq";
      assert.equal(headers.Authorization, `Bearer key-of-${name}`);
      assert.equal(input.reasoning_effort, "none");
      assert.equal(redirect, "manual");
    }
  });
  test("no key and nothing a provider said gets into the log", async (t) => {
    const log = t.mock.method(console, "error", () => {});
    await setUp({ failing: { [GEMMA]: GONE, [VAAYA]: refuses(401), [GROQ]: refuses(400) } }).call();
    const lines = log.mock.calls.map((one) => one.arguments.join(" ")).join("\n");
    assert.match(lines, /Vaaya failed.*401 nope/);
    assert.doesNotMatch(lines, /key-of|secret detail/);
  });
  test("a failure inside a normal reply counts as one", async () => {
    const broken = () => new Response('data: {"error":{"message":"overloaded"}}\n\n');
    const { call } = setUp({ failing: { [GEMMA]: GONE, [VAAYA]: broken } });
    assert.equal((await call()).model, GROQ);
  });
  test("a provider that never starts its reply is replaced", async (t) => {
    const { call } = setUp({ failing: { [GEMMA]: GONE, [VAAYA]: () => new Promise(() => {}) } });
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let answer = /** @type {any} */ (null);
    call().then((given) => {
      answer = given;
    });
    for (let i = 0; i < 5000 && !answer; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      t.mock.timers.tick(1000);
    }
    assert.equal(answer?.model, GROQ);
  });
});

describe("T9.69 no message and no challenge mixes two providers", () => {
  test("the later calls of a message stay where it began, also when the first provider is back", async () => {
    const { at, call } = setUp({ failing: { [GEMMA]: "5007: broken" } });
    assert.equal((await call()).model, VAAYA);
    at.failing = {};
    at.time += MINUTE;
    assert.equal((await call({ messages: [QUESTION, ...TOOL_RESULT] })).model, VAAYA);
    assert.equal((await call()).model, GEMMA, "the same words again are a new message");
  });
  test("a provider that fails later in a message ends it, and the next message goes on elsewhere", async () => {
    const { at, call, asked } = setUp();
    assert.equal((await call()).model, GEMMA);
    at.failing = { [GEMMA]: "5007: broken" };
    const { model, stopped, text } = await call({ messages: [QUESTION, ...TOOL_RESULT] });
    assert.deepEqual([model, stopped], [null, "model"]);
    assert.match(text, /Please send your message again/);
    assert.ok(!asked().includes(VAAYA));
    assert.equal((await call()).model, VAAYA);
  });
  test("a challenge never moves. It stops, and starts again with the providers that haven't failed it", async () => {
    const { at, call, open, close, asked } = setUp();
    const first = await open();
    assert.deepEqual([first.provider, first.company], ["gemma", "Cloudflare"]);
    await call({ ticket: first.ticket });
    at.failing = { [GEMMA]: "5007: broken" };
    assert.deepEqual((await call({ ticket: first.ticket })).stopped, "model");
    assert.ok(!asked().includes(VAAYA));
    await close(first.ticket);
    at.failing = {};
    at.time += MINUTE; // Cloudflare works again, but it has already failed this challenge.
    const second = await open({ skip: "gemma" });
    assert.equal(second.company, "Vaaya");
    for (let i = 0; i < 9; i++) assert.equal((await call({ ticket: second.ticket })).model, VAAYA);
  });
  test("somebody else's failure doesn't stop a challenge that is running", async () => {
    const { at, call, open } = setUp();
    const { ticket } = await open();
    at.failing = { [GEMMA]: "5007: broken" };
    await call({ address: "203.0.113.8" });
    at.failing = {};
    assert.equal((await call({ ticket })).model, GEMMA);
  });
  test("a named turn, such as a pasted list, stays with one provider for all our agents", async () => {
    const { at, call } = setUp({ failing: { [GEMMA]: "5007: broken" } });
    const name = crypto.randomUUID();
    assert.equal((await call({ ticket: name })).model, VAAYA);
    at.failing = {};
    at.time += MINUTE;
    assert.equal((await call({ ticket: name, messages: [{ role: "user", content: "Read it" }] })).model, VAAYA);
  });
});

describe("T9.69 nothing starts where there is no room for all of it", () => {
  const address = (number) => `203.0.113.${number}`;
  test("three starts a minute at Vaaya and one challenge at a time at Groq. Then it says so", async () => {
    const { at, call, open, close } = setUp({ failing: { [GEMMA]: GONE } });
    await call({ address: address(1) }); // This shows that Cloudflare's units are gone, and is the first at Vaaya.
    const opened = [];
    for (let number = 2; number <= 5; number++) opened.push(await open({ address: address(number) }));
    assert.deepEqual(
      opened.map(({ company, why }) => company ?? why),
      ["Vaaya", "Vaaya", "Groq", "everyone"],
    );
    at.time += MINUTE;
    assert.equal((await open({ address: address(6) })).company, "Vaaya");
    assert.equal((await open({ address: address(7) })).why, "everyone", "all three and Groq's one are still running");
    await close(opened[2].ticket);
    assert.equal((await open({ address: address(8) })).company, "Groq");
  });
  test("a day's 200,000 tokens and 100 requests are never passed, and Vaaya's day starts at midnight in India", async () => {
    const { at, calls, call, open, close } = setUp({ failing: { [GEMMA]: GONE }, tokens: 1200 });
    const tally = (model) => calls.filter((one) => one.model === model).length;
    await call({ address: address(200) });
    const last = { Vaaya: 0, Groq: 0 };
    for (let number = 1; number < 60; number++) {
      at.time += MINUTE;
      const { ticket, company } = await open({ address: address(number), skip: "gemma,glm" });
      if (!ticket) continue;
      last[company] = number;
      for (let i = 0; i < 10; i++) assert.equal((await call({ ticket })).stopped, null, `${company}, ${number}`);
      await close(ticket);
    }
    assert.ok(tally(VAAYA) * 1200 <= 200_000 && tally(VAAYA) >= 100, `${tally(VAAYA)} calls at Vaaya`);
    assert.ok(tally(GROQ) <= 100 && tally(GROQ) >= 80, `${tally(GROQ)} calls at Groq`);
    assert.ok(last.Groq < 59, "both were used up before the end");
    at.time = Date.UTC(2026, 11, 30, 18, 29);
    const inVaaya = async (from) => (await open({ address: address(from), skip: "gemma,groq,glm" })).company;
    assert.equal(await inVaaya(101), undefined);
    at.time = Date.UTC(2026, 11, 30, 18, 30);
    assert.equal(await inVaaya(102), "Vaaya");
  });
  test("one visitor's 1,500 units end with the first message, while others can still start", async () => {
    const { open } = setUp();
    let started = 0;
    let last = await open();
    for (; last.ticket; last = await open()) started += 1;
    assert.equal(started, Math.floor(UNITS_PER_VISITOR / CHALLENGE.units));
    assert.deepEqual(last, { ticket: null, why: "visitor" });
    assert.equal((await open({ address: address(8) })).company, "Cloudflare");
  });
  test("the visitor's limit is one for all providers together", async () => {
    const { at, call, sql } = setUp({ tokens: 1000 });
    await call();
    at.failing = { [GEMMA]: GONE };
    await call();
    at.failing = { [GEMMA]: GONE, [VAAYA]: refuses(500) };
    await call();
    const [{ units }] = sql.exec("SELECT units FROM spent").toArray();
    assert.equal(units.toFixed(3), "27.273", "three calls of 1,000 tokens, each at the same price");
  });
  test("a short limit is waited for, and a long one moves the message on", async () => {
    const once = (number) => (number === 1 ? refuses(429, { "Retry-After": "7" })() : null);
    const short = setUp({ failing: { [GEMMA]: GONE, [VAAYA]: once } });
    assert.equal((await short.call()).model, VAAYA);
    assert.deepEqual(short.waits, [7000]);
    const long = setUp({ failing: { [GEMMA]: GONE, [VAAYA]: refuses(429, { "Retry-After": "60200" }) } });
    assert.equal((await long.call()).model, GROQ);
    assert.deepEqual(long.waits, []);
  });
});

describe("T9.69 what a visitor sees when a provider fails", () => {
  let browser;
  before(async () => {
    browser = await launchBrowser();
  });
  after(() => browser?.close());

  /** The six sites with all providers. A model named in `broken` fails when a company's own agent has to answer. */
  async function visit(t, broken, when = (input) => !input.tools) {
    const model = scriptedModel();
    const used = [];
    const run = (name, input) => {
      used.push(name);
      return broken.includes(name) && when(input) ? null : model.run(name, input);
    };
    const ai = {
      async run(name, input) {
        return (await run(name, input)) ?? Promise.reject(new Error("5007: broken"));
      },
    };
    const fetch = async (_, { body }) => {
      const { model: name, ...input } = JSON.parse(body);
      const stream = await run(name, input);
      return stream ? new Response(stream) : new Response("{}", { status: 500 });
    };
    const sites = await startSites({ ai, keys: KEYS, fetch });
    t.after(() => sites.close());
    const page = await openPage(browser, sites.url("fallback"));
    t.after(() => page.context().close());
    return { sites, page, used };
  }
  /** The models in the order they began. */
  const inOrder = (used) => used.filter((name, index) => name !== used[index - 1]);

  test("the challenge starts again with the next company, says with whom, and asks for approval again", async (t) => {
    const { sites, page, used } = await visit(t, [GEMMA]);
    await runSecondBackup(page, sites);
    await page.fill("#note", "We send about 60,000 codes an hour");
    const notes = [];
    const onCard = async () => {
      notes.push(await page.locator("#started-again").allTextContents());
      notes.push(await page.locator("#who-pays").textContent());
    };
    await page.click("#start-challenge");
    await page.locator("#challenge-card").waitFor();
    await onCard();
    await page.click("#ask-yes");
    await page.locator("#started-again").waitFor();
    await page.locator("#challenge-card").waitFor();
    await onCard();
    await page.click("#ask-yes");
    await page.locator("#challenge-card .host", { hasText: "telecom-u" }).waitFor();
    await page.click("#ask-yes");
    await page.locator("#challenge-form").waitFor();
    assert.deepEqual(notes[0], []);
    assert.match(notes[1], /free AI allowance, at Cloudflare\./);
    assert.match(notes[2].join(), /at Cloudflare stopped.*starting again with the one at Vaaya\. You approve each/);
    assert.match(notes[3], /free AI allowance, at Vaaya\./);
    assert.deepEqual(inOrder(used), [GEMMA, VAAYA]);
    const kept = await page.evaluate(() => JSON.parse(sessionStorage.getItem("fallback-drill")).entries);
    assert.equal(kept.length, 1, "the attempt that failed isn't kept as a challenge of its own");
    assert.deepEqual([kept[0].company, kept[0].stopped, kept[0].replies.length], ["Vaaya", null, 2]);
    assert.match(await page.locator(".doubt").first().innerText(), /gemma-4-26b-a4b-it at Vaaya/);
    assert.doesNotMatch(JSON.stringify(sites.requests), /key-of-/, "a key was in a request to one of our sites");
  });

  test("when all of them fail, drills and the recording are left", async (t) => {
    const { sites, page, used } = await visit(t, [GEMMA, VAAYA, GROQ, GLM]);
    await runSecondBackup(page, sites);
    const { outcome } = await challenge(page, [true, true, true, true]);
    assert.equal(outcome.stopped, "model");
    assert.deepEqual(inOrder(used), [GEMMA, VAAYA, GROQ, GLM]);
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
    await page.locator("#play-recording").click();
    await page.getByText("Recorded, not live").first().waitFor();
    await page.keyboard.press("Escape");
    await runDrill(page);
    assert.match(await headline(page), /Stays up/);
  });

  test("the chat goes on with the next company by itself", async (t) => {
    const { page, used } = await visit(t, [GEMMA], () => true);
    await page.waitForFunction(() => window.__nsweb?.engine);
    await runDrill(page);
    const answer = await page.evaluate(async () => {
      const { engine } = window.__nsweb;
      await engine.runTurn("Why did I get this result?");
      return engine.history.at(-1).content;
    });
    assert.match(answer, /The page shows the result/);
    assert.deepEqual(inOrder(used), [GEMMA, VAAYA]);
  });
});
