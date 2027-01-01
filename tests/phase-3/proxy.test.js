import assert from "node:assert/strict";
import { test } from "node:test";
import { mostItCanCost } from "../../proxy/cost.js";
import { CHALLENGE, Counter } from "../../proxy/counter.js";
import { connect } from "../../proxy/providers.js";
import { handle, MAX_OUTPUT_TOKENS, MAX_REQUEST_BYTES, MODEL_HEADER, STOPPED_HEADER } from "../../proxy/proxy.js";
import { MODELS, memorySql } from "../../scripts/local-proxy.js";

const SITE = "https://fallback.example";
const MODEL = MODELS.default;
const STAND_IN = MODELS.standIn;
const COST = 10; // Units, as the made-up model reports them.
const CHAT = { model: MODEL, messages: [{ role: "user", content: "Hello" }] };
/** What the proxy sets aside before a call like CHAT. */
const HELD = mostItCanCost([MODEL, STAND_IN], JSON.stringify({ messages: CHAT.messages }).length, MAX_OUTPUT_TOKENS);

/** Failing models by name; every other one says "Hi". */
function setUp({ failing = {}, unitsPerVisitor = 500, now = () => Date.UTC(2026, 11, 27, 12) } = {}) {
  const calls = [];
  const sql = memorySql();
  const services = {
    providers: connect({
      AI: {
        async run(model, input, options) {
          calls.push({ model, input });
          if (failing[model]) return failing[model](options);
          const usage = `data: {"choices":[],"usage":{"neurons":${COST}}}\n\n`;
          return new Response(`data: {"choices":[{"delta":{"content":"Hi"}}]}\n\n${usage}`).body;
        },
      },
    }),
    counter: new Counter(sql, now),
    origins: [SITE],
    model: MODEL,
    unitsPerVisitor,
  };
  const send = (path, { method = "GET", body, origin = SITE, address = "203.0.113.7", headers = {} } = {}) =>
    handle(
      new Request(`https://proxy.example/v1/${path}`, {
        method,
        body: typeof body === "object" ? JSON.stringify(body) : body,
        headers: { Origin: origin, "CF-Connecting-IP": address, ...headers },
      }),
      services,
    );
  const chat = (options = {}) => send("chat/completions", { method: "POST", body: CHAT, ...options });
  /** Sends one, and reads the reply to its end, as the page does. */
  const talk = async (options) => (await chat(options)).text();
  /** What each visitor has used today. */
  const spent = () =>
    sql
      .exec("SELECT units FROM spent")
      .toArray()
      .map(({ units }) => units);
  return { calls, sql, send, chat, talk, spent };
}

const fails = (message) => () => Promise.reject(new Error(message));

test("T3.1 another site is refused, and no model runs", async () => {
  const { chat, calls } = setUp();
  for (const origin of ["https://other.example", "https://fallback.example.other.example", "null", ""]) {
    const response = await chat({ origin });
    assert.equal(response.status, 403, origin);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
  }
  assert.equal(calls.length, 0);
});

test("QR-04 an uptime check from anywhere gets an answer, and uses nothing", async () => {
  const { send, calls, spent } = setUp();
  for (const method of ["GET", "HEAD"]) {
    const response = await send("../health", { method, origin: "" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
  }
  assert.equal((await send("../health", { method: "POST", body: CHAT, origin: "" })).status, 403);
  assert.equal(calls.length, 0);
  assert.deepEqual(spent(), []);
});

test("T3.1 only the one model is offered, the stand-in included", async () => {
  const { chat, calls } = setUp();
  for (const model of ["costly-model", STAND_IN, undefined]) {
    assert.equal((await chat({ body: { ...CHAT, model } })).status, 400);
  }
  assert.equal(calls.length, 0);
});

test("T3.1 a request over the size limit is refused, whatever length it claims", async () => {
  const { chat, calls } = setUp();
  const body = { ...CHAT, messages: [{ role: "user", content: "x".repeat(MAX_REQUEST_BYTES) }] };
  assert.equal((await chat({ body })).status, 413);
  assert.equal((await chat({ body, headers: { "Content-Length": "10" } })).status, 413);
  assert.equal(calls.length, 0);
});

test("T3.1 broken requests are refused before they cost anything", async () => {
  const { chat, spent } = setUp();
  for (const body of ["{", "null", { model: MODEL }, { model: MODEL, messages: [] }, { ...CHAT, tools: "all" }]) {
    assert.equal((await chat({ body })).status, 400);
  }
  assert.deepEqual(spent(), []);
});

test("T3.8 only text from the four known roles reaches a model", async () => {
  const { chat, calls, spent } = setUp();
  const user = (content) => [{ role: "user", content }];
  const picture = { type: "image_url", image_url: { url: "https://elsewhere.example/a.png" } };
  for (const messages of [
    user([{ type: "text", text: "What is this?" }, picture]),
    user([{ type: "input_audio", input_audio: { data: "" } }]),
    user({ text: "Hello" }),
    user(7),
    [{ role: "admin", content: "Hello" }],
    [null],
    ["Hello"],
  ]) {
    const response = await chat({ body: { ...CHAT, messages } });
    assert.equal(response.status, 400, JSON.stringify(messages));
    assert.match(await response.text(), /only text/);
  }
  assert.deepEqual([calls.length, spent()], [0, []]);
  const call = { id: "1", type: "function", function: { name: "look", arguments: "{}" } };
  const messages = [
    { role: "system", content: "Be brief." },
    ...user([{ type: "text", text: "Hello" }]),
    { role: "assistant", content: null, tool_calls: [call] },
    { role: "tool", tool_call_id: "1", content: "Done" },
  ];
  assert.equal((await chat({ body: { ...CHAT, messages } })).status, 200);
  assert.deepEqual(calls[0].input.messages, messages);
});

test("T3.1 a visitor's key and their own options never reach the model", async () => {
  const { chat, calls } = setUp();
  const body = { ...CHAT, max_completion_tokens: 99_999, max_tokens: 99_999, n: 8, user: "someone" };
  await chat({ body, headers: { Authorization: "Bearer visitor-key" } });
  assert.doesNotMatch(JSON.stringify(calls), /visitor-key|99999|someone/);
  assert.equal(calls[0].input.max_completion_tokens, MAX_OUTPUT_TOKENS);
  assert.equal(calls[0].input.n, undefined);
});

test("T3.1 the browser's permission check allows our site, and doesn't allow a key", async () => {
  const response = await setUp().send("chat/completions", { method: "OPTIONS" });
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), SITE);
  assert.equal(response.headers.get("Access-Control-Allow-Headers"), "Content-Type, X-Fallback-Ticket");
});

test("T3.2 each visitor has their own limit, and it runs out", async () => {
  // After two calls, one unit too few is left for the most that a third one could cost.
  const { chat, calls } = setUp({ unitsPerVisitor: 2 * COST + HELD - 1 });
  const first = await chat();
  assert.equal(first.headers.get(MODEL_HEADER), MODEL);
  assert.match(await first.text(), /Hi/);
  await (await chat()).text();
  const third = await chat();
  assert.equal(third.status, 200); // The challenge's checker takes a 429 for a broken router.
  assert.equal(third.headers.get(STOPPED_HEADER), "visitor");
  assert.match(
    await third.text(),
    /^data: .*You've used today's free AI\. You get more at 12:00 AM UTC\..*add your own key/,
  );
  assert.equal(calls.length, 2);
  assert.equal((await chat({ address: "203.0.113.8" })).headers.get(MODEL_HEADER), MODEL);
});

test("T3.2 calls made at the same time can't share the last units", async () => {
  const { chat, calls } = setUp({ unitsPerVisitor: 3 * HELD });
  await Promise.all(Array.from({ length: 10 }, () => chat()));
  assert.equal(calls.length, 3);
});

test("T3.2 it sets a whole challenge aside, or says that too little is left", async () => {
  const { send, talk } = setUp({ unitsPerVisitor: CHALLENGE.units + COST });
  const open = async () => (await (await send("challenge", { method: "POST" })).json()).ticket;
  await talk();
  const ticket = await open();
  assert.match(ticket, /^[\w-]{36}$/);
  assert.equal(await open(), null);
  await send("challenge", { method: "DELETE", headers: { "X-Fallback-Ticket": ticket } });
  assert.notEqual(await open(), null);
  await talk({ address: "203.0.113.8" });
});

test("T3.2 the count starts again at 00:00 UTC, when the plan's units return", async () => {
  let time = Date.UTC(2026, 11, 27, 23, 59);
  const { talk, spent } = setUp({ now: () => time });
  await talk();
  await talk();
  assert.deepEqual(spent(), [2 * COST]);
  time = Date.UTC(2026, 11, 28, 0, 0);
  await talk();
  assert.deepEqual(spent(), [COST]);
});

test("T3.2 one IPv6 network counts as one visitor, however its address is written", async () => {
  const { chat, talk } = setUp({ unitsPerVisitor: HELD + COST });
  const isFull = async (address) => (await chat({ address })).headers.get(STOPPED_HEADER) === "visitor";
  await talk({ address: "2001:db8:1:2:aaaa::1" });
  await talk({ address: "2001:0DB8:1:2::9" });
  assert.equal(await isFull("2001:db8:1:2::77"), true);
  assert.equal(await isFull("2001:db8:1:3::9"), false);
});

test("T3.8 one large IPv6 network gets what three visitors get, whatever its addresses", async () => {
  const { send } = setUp({ unitsPerVisitor: 1500 });
  const open = async (address) => (await (await send("challenge", { method: "POST", address })).json()).ticket;
  const from = (network) => Array.from({ length: 40 }, (_, at) => `2001:db8:${network}:${at.toString(16)}::1`);
  const opened = [];
  for (const address of from("1")) opened.push(await open(address));
  assert.equal(opened.filter(Boolean).length, Math.floor((3 * 1500) / CHALLENGE.units));
  assert.ok(await open("2001:db8:2::1"), "the next network has its own");
  assert.ok(await open("203.0.113.9"));
  // What a challenge didn't use comes back to the whole network too.
  await send("challenge", { method: "DELETE", headers: { "X-Fallback-Ticket": opened[0] } });
  assert.ok(await open("2001:db8:1:ffff::1"));
});

test("T3.9 a model that starts too late is told to stop, and its reply isn't read", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let signal;
  let isCancelled = false;
  let answer;
  const late = new ReadableStream({
    cancel() {
      isCancelled = true;
    },
  });
  const { chat, spent } = setUp({
    failing: {
      [MODEL]: (options) => {
        signal = options?.signal;
        return new Promise((resolve) => {
          answer = resolve;
        });
      },
    },
  });
  const response = chat();
  while (!answer) await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(25_000);
  assert.equal((await response).headers.get(MODEL_HEADER), STAND_IN);
  assert.equal(signal?.aborted, true, "the call went on without us");
  answer(late);
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(isCancelled, true, "the late reply was left running");
  assert.equal(spent().length, 1);
});

test("T3.2 the store holds no readable address and no chat text", async () => {
  const { chat, send, sql } = setUp();
  await send("challenge", { method: "POST" });
  await chat();
  const stored = JSON.stringify(["spent", "tickets", "day"].map((name) => sql.exec(`SELECT * FROM ${name}`).toArray()));
  assert.doesNotMatch(stored, /203\.0\.113|Hello/);
});

test("T3.2 a chat message goes to the second model when the first is refused twice or sends nothing", async () => {
  const empty = () => Promise.resolve(new Response("").body);
  for (const failure of [fails("5028: deprecated"), fails("3040: Capacity temporarily exceeded"), empty]) {
    const { chat, calls } = setUp({ failing: { [MODEL]: failure } });
    const response = await chat();
    assert.equal(response.headers.get(MODEL_HEADER), STAND_IN);
    assert.match(await response.text(), /Hi/);
    assert.deepEqual(
      calls.map((call) => call.model),
      [MODEL, MODEL, STAND_IN],
    );
  }
});

test("T3.2 when both models fail, the reply is marked and says so", async () => {
  const broken = { [MODEL]: fails("5007"), [STAND_IN]: fails("5007: secret detail") };
  const { chat, calls, spent } = setUp({ failing: broken });
  const response = await chat();
  assert.equal(response.status, 502);
  assert.equal(response.headers.get(STOPPED_HEADER), "model");
  assert.doesNotMatch(await response.text(), /secret detail/);
  assert.equal(calls.length, 4);
  assert.deepEqual(spent(), [0], "a visitor paid for a call that failed");
});

test("T3.2 when the plan's units are gone, everyone is told, and the second model isn't tried", async () => {
  const gone = fails("3036: You have used up your daily free allocation of 10,000 neurons.");
  const { chat, send, calls } = setUp({ failing: { [MODEL]: gone } });
  assert.equal((await chat()).headers.get(STOPPED_HEADER), "allowance");
  const opened = await (await send("challenge", { method: "POST", address: "203.0.113.99" })).json();
  assert.deepEqual(opened, { ticket: null, why: "everyone" });
  await chat({ address: "203.0.113.99" });
  assert.equal(calls.length, 1);
});
