// The adapter that lets trials use the live site's model without its visitors' units. Google is played by a function.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { MODELS } from "../../scripts/local-proxy.js";
import { computerModel, googleModel, LIMITS } from "../../trials/test-model.js";

const KEY = "a-secret-key";
const input = { messages: [{ role: "user", content: "Hello" }], max_completion_tokens: 100 };

/** @param {(call: number) => Response} answer */
function setUp(answer) {
  const at = { time: 0 };
  const sent = [];
  const ai = googleModel({
    key: KEY,
    now: () => at.time,
    wait: async (ms) => {
      at.time += ms;
    },
    fetch: async (_, { headers, body }) => {
      sent.push({ time: at.time, tokens: Math.ceil(body.length / 4), headers, body: JSON.parse(body) });
      return answer(sent.length);
    },
  });
  return { ai, sent };
}
const fine = () => new Response("data: [DONE]\n\n");

describe("T9.58 trials on the test model stay in its limits and never show the key", () => {
  test("no minute has more requests or tokens than the plan allows", async () => {
    const { ai, sent } = setUp(fine);
    const long = { ...input, messages: [{ role: "user", content: "word ".repeat(4000) }] };
    await Promise.all(Array.from({ length: 60 }, (_, call) => ai.run(MODELS.default, call % 3 ? input : long)));
    assert.equal(sent.length, 60);
    for (const { time } of sent) {
      const minute = sent.filter((call) => call.time >= time && call.time < time + 60_000);
      assert.ok(minute.length <= LIMITS.requests, `${minute.length} requests`);
      assert.ok(minute.reduce((sum, { tokens }) => sum + tokens, 0) <= LIMITS.tokens);
    }
  });
  test("it tries again when Google is busy, and reasoning is off as on the live site", async () => {
    const { ai, sent } = setUp((call) => (call < 4 ? new Response("busy", { status: 503 }) : fine()));
    await ai.run(MODELS.default, input);
    assert.deepEqual([sent.length, ai.counts], [4, { calls: 1, busy: 3 }]);
    assert.equal(sent[0].body.reasoning_effort, "none");
  });
  test("another error ends the call, and the key isn't in it", async () => {
    const { ai, sent } = setUp(() => new Response(`bad key ${KEY}`, { status: 400 }));
    await assert.rejects(ai.run(MODELS.default, input), (error) => !String(error).includes(KEY) && /400/.test(error));
    assert.equal(sent.length, 1);
  });
  test("the model on this computer gets the same call, and an error isn't an answer", async () => {
    const sent = [];
    const answers = [fine(), new Response("not found", { status: 404 })];
    const ai = computerModel({
      fetch: async (address, { body }) => {
        sent.push({ address, body: JSON.parse(body) });
        return answers.shift();
      },
    });
    await ai.run(MODELS.default, input);
    assert.equal(new URL(sent[0].address).hostname, "localhost");
    assert.deepEqual([sent[0].body.reasoning_effort, sent[0].body.stream], ["none", true]);
    await assert.rejects(ai.run(MODELS.default, input), /404/);
  });
  test("without a key it says what to do", () => {
    assert.throws(() => googleModel({ key: undefined }), /\.env/);
  });
  test("no site or script that is deployed uses it", () => {
    for (const folder of ["sites/fallback", "proxy", "scripts", "kit"]) {
      const root = new URL(`../../${folder}/`, import.meta.url);
      for (const file of readdirSync(root).filter((name) => name.endsWith(".js"))) {
        assert.doesNotMatch(readFileSync(new URL(file, root), "utf8"), /test-model|GEMINI/, `${folder}/${file}`);
      }
    }
  });
});
