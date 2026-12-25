import assert from "node:assert/strict";
import { test } from "node:test";
import { Counter } from "../../proxy/counter.js";
import { handle, MAX_OUTPUT_TOKENS, MAX_REQUEST_BYTES, MODEL_HEADER, STOPPED_HEADER } from "../../proxy/proxy.js";
import { memorySql } from "../../scripts/local-proxy.js";

const SITE = "https://fallback.example";
const MODEL = "first-model";
const STAND_IN = "second-model";
const CHAT = { model: MODEL, messages: [{ role: "user", content: "Hello" }] };

/** Failing models by name; every other one says "Hi". */
function setUp({ failing = {}, callsPerVisitor = 48, now = () => Date.UTC(2026, 11, 27, 12) } = {}) {
  const calls = [];
  const sql = memorySql();
  const services = {
    ai: {
      async run(model, input) {
        calls.push({ model, input });
        if (failing[model]) return failing[model]();
        return new Response('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\n').body;
      },
    },
    counter: new Counter(sql, now),
    origins: [SITE],
    model: MODEL,
    standIn: STAND_IN,
    callsPerVisitor,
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
  const callsLeft = async (address) => (await (await send("allowance", { address })).json()).calls_left;
  return { calls, sql, send, chat, callsLeft };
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
  const { send, calls, callsLeft } = setUp();
  for (const method of ["GET", "HEAD"]) {
    const response = await send("../health", { method, origin: "" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
  }
  assert.equal((await send("../health", { method: "POST", body: CHAT, origin: "" })).status, 403);
  assert.equal(calls.length, 0);
  assert.equal(await callsLeft(), 48);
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

test("T3.1 broken requests are refused before they use up a call", async () => {
  const { chat, callsLeft } = setUp();
  for (const body of ["{", "null", { model: MODEL }, { model: MODEL, messages: [] }, { ...CHAT, tools: "all" }]) {
    assert.equal((await chat({ body })).status, 400);
  }
  assert.equal(await callsLeft(), 48);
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
  assert.equal(response.headers.get("Access-Control-Allow-Headers"), "Content-Type");
});

test("T3.2 each visitor has their own count, and it runs out", async () => {
  const { chat, callsLeft, calls } = setUp({ callsPerVisitor: 2 });
  const first = await chat();
  assert.equal(first.headers.get(MODEL_HEADER), MODEL);
  assert.match(await first.text(), /Hi/);
  await chat();
  const third = await chat();
  assert.equal(third.status, 200); // The challenge's checker takes a 429 for a broken router.
  assert.equal(third.headers.get(STOPPED_HEADER), "allowance");
  assert.match(await third.text(), /^data: .*used up.*add your own key/);
  assert.equal(calls.length, 2);
  assert.equal(await callsLeft(), 0);
  assert.equal(await callsLeft("203.0.113.8"), 2);
});

test("T3.2 calls made at the same time can't share the last one", async () => {
  const { chat, calls } = setUp({ callsPerVisitor: 3 });
  await Promise.all(Array.from({ length: 10 }, () => chat()));
  assert.equal(calls.length, 3);
});

test("T3.2 it says whether a whole challenge still fits", async () => {
  const { send, chat } = setUp({ callsPerVisitor: 17 });
  const enough = async () => (await (await send("allowance")).json()).enough_for_a_challenge;
  await chat();
  assert.equal(await enough(), true); // 16 left
  await chat();
  assert.equal(await enough(), false); // 15 left
});

test("T3.2 the count starts again at 00:00 UTC, when the plan's units return", async () => {
  let time = Date.UTC(2026, 11, 27, 23, 59);
  const { chat, callsLeft } = setUp({ callsPerVisitor: 2, now: () => time });
  await chat();
  assert.equal(await callsLeft(), 1);
  time = Date.UTC(2026, 11, 28, 0, 0);
  assert.equal(await callsLeft(), 2);
});

test("T3.2 one IPv6 network counts as one visitor, however its address is written", async () => {
  const { chat, callsLeft } = setUp();
  await chat({ address: "2001:db8:1:2:aaaa::1" });
  assert.equal(await callsLeft("2001:0DB8:1:2::9"), 47);
  assert.equal(await callsLeft("2001:db8:1:3::9"), 48);
});

test("T3.2 the store holds no readable address and no chat text", async () => {
  const { chat, sql } = setUp();
  await chat();
  const stored = JSON.stringify([sql.exec("SELECT * FROM calls").toArray(), sql.exec("SELECT * FROM day").toArray()]);
  assert.doesNotMatch(stored, /203\.0\.113|Hello/);
});

test("T3.2 the second model takes over once, when the first is refused or sends nothing", async () => {
  const empty = () => Promise.resolve(new Response("").body);
  for (const failure of [fails("5028: deprecated"), fails("3040: Capacity temporarily exceeded"), empty]) {
    const { chat, calls } = setUp({ failing: { [MODEL]: failure } });
    const response = await chat();
    assert.equal(response.headers.get(MODEL_HEADER), STAND_IN);
    assert.match(await response.text(), /Hi/);
    assert.deepEqual(
      calls.map((call) => call.model),
      [MODEL, STAND_IN],
    );
  }
});

test("T3.2 when both models fail, the reply is marked and says so", async () => {
  const { chat, calls } = setUp({ failing: { [MODEL]: fails("5007"), [STAND_IN]: fails("5007: secret detail") } });
  const response = await chat();
  assert.equal(response.status, 502);
  assert.equal(response.headers.get(STOPPED_HEADER), "model");
  assert.doesNotMatch(await response.text(), /secret detail/);
  assert.equal(calls.length, 2);
});

test("T3.2 when the plan's units are gone, everyone is told, and the second model isn't tried", async () => {
  const gone = fails("3036: You have used up your daily free allocation of 10,000 neurons.");
  const { chat, calls, callsLeft } = setUp({ failing: { [MODEL]: gone } });
  assert.equal((await chat()).headers.get(STOPPED_HEADER), "allowance");
  assert.equal(await callsLeft("203.0.113.99"), 0);
  await chat({ address: "203.0.113.99" });
  assert.equal(calls.length, 1);
});
