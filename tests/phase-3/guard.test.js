import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { Guard, MAX_MODEL_BYTES, MAX_MODEL_CALLS, TIME_LIMIT_MS } from "../../sites/fallback/guard.js";

const MODEL = "https://proxy.example/v1/chat/completions";

function setUp({ reply = () => new Response("ok"), timeLimit } = {}) {
  const sent = [];
  const stops = [];
  const guard = new Guard({
    fetch: async (url, options) => {
      sent.push({ url: String(url), options });
      return reply(options);
    },
    ownOrigin: "https://fallback.example",
    modelUrl: "https://proxy.example/v1/",
    onStop: (reason) => stops.push(reason),
    timeLimit,
  });
  return { guard, sent, stops };
}

test("T3.3 only our site, the model and approved companies can be reached", async () => {
  const { guard, sent } = setUp();
  await guard.fetch("/agent-manifest.json");
  await guard.fetch("https://fallback.example/links.json");
  await guard.fetch(MODEL);
  const blocked = [
    "https://backup.example/agent-manifest.json",
    "https://proxy.example/v1/other",
    "https://proxy.example.evil.example/v1/chat/completions",
    "http://fallback.example/links.json",
  ];
  for (const url of blocked) await assert.rejects(guard.fetch(url), /didn't approve/, url);
  assert.equal(sent.length, 3);

  guard.approve("https://backup.example");
  await guard.fetch("https://backup.example/agent-manifest.json");
  await assert.rejects(guard.fetch(new Request("https://other.example/")), /didn't approve/);
  guard.finish();
});

test("T3.3 an approved company can't pass a request on to another", async () => {
  const { guard, sent } = setUp();
  guard.approve("https://backup.example");
  await guard.fetch("https://backup.example/x", { redirect: "follow" });
  await guard.fetch(MODEL);
  assert.deepEqual(
    sent.map(({ options }) => options.redirect),
    ["error", "error"],
  );
  guard.finish();
});

test("T3.3 it stops at 16 model calls, and then refuses everything", async () => {
  const { guard, sent, stops } = setUp();
  for (let call = 0; call < MAX_MODEL_CALLS; call++) await guard.fetch(MODEL);
  assert.deepEqual(stops, []);
  await assert.rejects(guard.fetch(MODEL), /too many/);
  await assert.rejects(guard.fetch("/links.json"), /stopped: calls/);
  assert.equal(sent.length, 16);
  assert.deepEqual(stops, ["calls"]);
});

test("T3.3 a company's assistant can't send a visitor's own model more than a challenge needs", async () => {
  const { guard, sent, stops } = setUp();
  const post = (body) => ({ method: "POST", body });
  await guard.fetch(MODEL, post("x".repeat(MAX_MODEL_BYTES)));
  for (const body of ["x".repeat(MAX_MODEL_BYTES + 1), "雲".repeat(MAX_MODEL_BYTES / 2)]) {
    await assert.rejects(guard.fetch(MODEL, post(body)), /too long/);
  }
  await assert.rejects(guard.fetch(new Request(MODEL, post("x".repeat(MAX_MODEL_BYTES + 1)))), /too long/);
  await guard.fetch("/links.json", post("x".repeat(MAX_MODEL_BYTES + 1)));
  assert.equal(sent.length, 2, "nothing that is too long leaves the page");
  assert.deepEqual(stops, [], "the company counts as not replying, and the rest goes on");
  guard.finish();
});

test("T3.3 it stops at the time limit and ends what is still open", async () => {
  assert.equal(TIME_LIMIT_MS, 90_000);
  const never = ({ signal }) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  const { guard, stops } = setUp({ reply: never, timeLimit: 50 });
  await assert.rejects(guard.fetch(MODEL), /stopped: time/);
  assert.deepEqual(stops, ["time"]);
});

test("T3.3 time spent reading a card doesn't count", async () => {
  const { guard, stops } = setUp({ timeLimit: 300 });
  guard.pause();
  await wait(500);
  assert.deepEqual(stops, []);
  guard.resume();
  await wait(500);
  assert.deepEqual(stops, ["time"]);
});

test("T3.3 the proxy's own message stops the challenge and is never passed on", async () => {
  const cases = { allowance: "allowance", visitor: "visitor", calls: "calls", model: "model", anything: "model" };
  for (const [header, reason] of Object.entries(cases)) {
    const { guard, stops } = setUp({
      reply: () => new Response("used up", { headers: { "X-Fallback-Stopped": header } }),
    });
    await assert.rejects(guard.fetch(MODEL), /isn't available/);
    assert.deepEqual(stops, [reason]);
  }
});

test("T3.3 once the findings are in, the page answers the last model calls itself", async () => {
  const { guard, sent } = setUp();
  await guard.fetch(MODEL);
  guard.conclude();
  const answer = await (await guard.fetch(MODEL, { method: "POST" })).text();
  assert.match(answer, /"content":"Done\."/);
  assert.match(answer, /"finish_reason":"stop"[\s\S]*data: \[DONE\]/);
  assert.deepEqual([sent.length, guard.modelCalls], [1, 1], "nothing was sent, and it isn't counted");
  await assert.rejects(guard.fetch("https://backup.example/agent-manifest.json"), /didn't approve/);
  guard.stop("user");
  await assert.rejects(guard.fetch(MODEL), /was stopped/, "a stop still ends everything");
});
