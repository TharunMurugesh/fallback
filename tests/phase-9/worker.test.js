// The proxy in Cloudflare's own runtime. Node accepts things that this runtime refuses, and the other tests run in Node.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { convertV4MiniflareOptions, Miniflare, Response } from "miniflare";
import { PROVIDERS } from "../../proxy/providers.js";
import { MODEL_HEADER } from "../../proxy/proxy.js";

const SITE = "https://fallback.example";
const PROXY = new URL("../../proxy/", import.meta.url);
const settings = readFileSync(new URL("wrangler.jsonc", PROXY), "utf8");
const [, VAAYA, GROQ] = PROVIDERS;
const REPLY =
  'data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":1}}\n\n';

let worker;
let asked;
let answers; // By address. Everything outside goes through this, so no test reaches a real company.

before(async () => {
  const files = readdirSync(PROXY).filter((name) => name.endsWith(".js"));
  // The Worker's own file has to be the first.
  files.sort((a, b) => Number(b === "worker.js") - Number(a === "worker.js"));
  const options = convertV4MiniflareOptions({
    modulesRoot: fileURLToPath(PROXY),
    modules: files.map((name) => ({ type: "ESModule", path: fileURLToPath(new URL(name, PROXY)) })),
    compatibilityDate: settings.match(/"compatibility_date": "([\d-]+)"/)?.[1],
    durableObjects: { VISITORS: { className: "VisitorCounter", useSQLite: true } },
    // There is no Cloudflare model here, so the first provider fails and the others have to take over.
    bindings: {
      ...{ ALLOWED_ORIGINS: SITE, MODEL: PROVIDERS[0].model, UNITS_PER_VISITOR: "1500" },
      ...{ VAAYA_API_KEY: "key-of-vaaya", GROQ_API_KEY: "key-of-groq" },
    },
    outboundService(request) {
      asked.push({ address: request.url, key: request.headers.get("Authorization") });
      return answers[request.url]?.() ?? new Response("", { status: 404 });
    },
  });
  worker = new Miniflare(options);
  await worker.ready;
});
after(() => worker?.dispose());
beforeEach(() => {
  asked = [];
});

async function ask() {
  const response = await worker.dispatchFetch("https://proxy.example/v1/chat/completions", {
    method: "POST",
    headers: { Origin: SITE, "CF-Connecting-IP": "203.0.113.7" },
    body: JSON.stringify({ model: PROVIDERS[0].model, stream: true, messages: [{ role: "user", content: "Hi?" }] }),
  });
  return { model: response.headers.get(MODEL_HEADER), text: await response.text() };
}

describe("T9.75 in Cloudflare's own runtime, the other companies take over", () => {
  test("Vaaya answers, and when it sends us elsewhere, its key doesn't go along and Groq answers", async () => {
    const reply = () => new Response(REPLY, { headers: { "Content-Type": "text/event-stream" } });
    answers = { [VAAYA.address]: reply, [GROQ.address]: reply };
    const first = await ask();
    assert.equal(first.model, VAAYA.model, first.text);
    assert.match(first.text, /"content":"Hi"/);
    assert.deepEqual(asked, [{ address: VAAYA.address, key: "Bearer key-of-vaaya" }]);

    asked = [];
    const elsewhere = "https://elsewhere.example/";
    answers = {
      ...answers,
      [VAAYA.address]: () => new Response(null, { status: 307, headers: { Location: elsewhere } }),
    };
    const second = await ask();
    assert.equal(second.model, GROQ.model, second.text);
    assert.ok(!asked.some(({ address }) => address === elsewhere), "the key followed a redirect");
    assert.deepEqual(asked.at(-1), { address: GROQ.address, key: "Bearer key-of-groq" });
  });
});
