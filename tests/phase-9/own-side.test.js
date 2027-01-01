// What goes wrong on our own side is never told as something a company did or said.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { Counter, REST_AFTER_FAILURE, TRY_AGAIN_AFTER } from "../../proxy/counter.js";
import { connect } from "../../proxy/providers.js";
import { handle, STOPPED_HEADER } from "../../proxy/proxy.js";
import { MODELS, memorySql } from "../../scripts/local-proxy.js";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { headline, openPage, runDrill } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

let browser;
let sites;
const isReader = ({ tools = [] }) => tools.some((tool) => tool.function.name === "website_read_pasted_list");
/** The reader's model never answers, so a list stays half read. */
const change = (normal, input) => (isReader(input) ? new Promise(() => {}) : normal);
before(async () => {
  [browser, sites] = await Promise.all([launchBrowser(), startSites({ ai: scriptedModel({ change }) })]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});
async function visit(t) {
  const page = await openPage(browser, sites.url("fallback"));
  t.after(() => page.context().close());
  return page;
}
const problem = (page) => page.locator("#stage [role=alert]");

describe("T9.43 a drill doesn't depend on the assistant, and offline is our side", () => {
  test("a drill asks the companies while the assistant's guard holds the page's fetch", async (t) => {
    const page = await visit(t);
    await page.evaluate(() => {
      globalThis.fetch = () => Promise.reject(new Error("Blocked: the visitor didn't approve it"));
    });
    await runDrill(page);
    assert.equal(await headline(page), "Don't count on it if Cloud X fails");
  });
  test("closing the form of a list that is being read frees the assistant", async (t) => {
    const page = await visit(t);
    for (const field of ["main", "backup"]) {
      await page.selectOption(`[name=${field}]`, { label: "Another supplier…" });
      await page.fill(`#${field}-address`, `${field}-of-mine.example`);
    }
    await page.click("#run"); // Our made-up cloud can't fail for them, so now it asks what does.
    await page.keyboard.type("Big Cloud");
    await page.fill("#failure-address", "big-cloud.example");
    await runDrill(page);
    await page.locator("#nobody [data-list]").first().click();
    await page.click(".paste summary");
    await page.fill("#pasted", "Pay Co | Cards");
    await page.locator("#read-list:enabled").waitFor();
    await page.waitForFunction(() => window.__nsweb?.engine);
    await page.click("#read-list");
    const status = page.locator("#assistant-status");
    await page.waitForFunction(() => /reading/.test(document.querySelector("#assistant-status").textContent));
    await page.locator("#reading").getByRole("button", { name: "Cancel" }).click();
    await page.waitForFunction(() => document.querySelector("#assistant-status").textContent === "");
    assert.equal(await status.textContent(), "");
  });
  test("offline, the page names its own connection, blames nobody and gives no verdict", async (t) => {
    const page = await visit(t);
    await runDrill(page);
    await page.context().setOffline(true);
    await page.click("#try-another");
    await page.click("#ask");
    await problem(page).waitFor();
    assert.match(await problem(page).innerText(), /This page has no connection/);
    assert.doesNotMatch(await page.innerText("#stage"), /didn't answer/);
    await page.context().setOffline(false);
    await runDrill(page, "#try-another");
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
  });
});

test("T9.44 after the answer format failed to load once, the next drill works without a reload", async (t) => {
  const page = await visit(t);
  let fails = 1;
  await page.route("**/fallback-answer-1.schema.json", (route) =>
    fails-- > 0 ? route.fulfill({ status: 503, body: "" }) : route.continue(),
  );
  await page.click("#run");
  await page.click("#ask");
  await problem(page).waitFor();
  assert.match(await problem(page).innerText(), /Something went wrong on this page/);
  await runDrill(page);
  assert.equal(await headline(page), "Don't count on it if Cloud X fails");
});

test("T9.44 when the code that asks companies failed to load once, the next drill loads it", async (t) => {
  let fails = 1;
  const page = await openPage(browser, sites.url("fallback"), {}, (opened) =>
    opened.route("**/ask.js", (route) => (fails-- > 0 ? route.abort() : route.continue())),
  );
  t.after(() => page.context().close());
  await page.waitForLoadState("load");
  await runDrill(page);
  assert.equal(await headline(page), "Don't count on it if Cloud X fails");
  assert.ok(fails < 0, "it was asked for once only");
});

describe("T9.45 the free model is tried again soon after it was used up", () => {
  const SITE = "https://fallback.example";
  const GONE = "4006: you have used up your daily free allocation of 10,000 neurons";
  function setUp(error) {
    const at = { time: Date.UTC(2026, 11, 28, 3), error };
    const calls = [];
    const ai = {
      async run(model) {
        calls.push(model);
        if (at.error) throw new Error(at.error);
        return new Response(`data: {"choices":[{"delta":{"content":"Hi"}}],"usage":{"neurons":7}}\n\n`).body;
      },
    };
    const sql = memorySql();
    const services = {
      providers: connect({ AI: ai }),
      counter: new Counter(sql, () => at.time),
      origins: [SITE],
      unitsPerVisitor: 500,
    };
    const chat = async (address = "203.0.113.7") => {
      const body = JSON.stringify({ model: MODELS.default, messages: [{ role: "user", content: "Hello" }] });
      const headers = { Origin: SITE, "CF-Connecting-IP": address };
      const request = new Request("https://proxy.example/v1/chat/completions", { method: "POST", headers, body });
      const response = await handle(request, { ...services, model: MODELS.default });
      return { stopped: response.headers.get(STOPPED_HEADER), text: await response.text() };
    };
    return { at, calls, chat };
  }

  test("nobody is sent to Cloudflare for 15 minutes, and then it works again", async () => {
    const { at, calls, chat } = setUp(GONE);
    assert.equal((await chat()).stopped, "allowance");
    at.error = "";
    at.time += TRY_AGAIN_AFTER - 1000;
    assert.equal((await chat("203.0.113.8")).stopped, "allowance");
    assert.equal(calls.length, 1, "a visitor's call went out too early");
    at.time += 1000;
    assert.equal((await chat("203.0.113.8")).stopped, null);
    assert.ok(TRY_AGAIN_AFTER <= 15 * 60_000);
  });
  test("when it is still used up, the 15 minutes start again", async () => {
    const { at, calls, chat } = setUp(GONE);
    await chat();
    at.time += TRY_AGAIN_AFTER;
    await chat();
    await chat();
    assert.equal(calls.length, 2);
  });
  test("the store of an older version still works", async () => {
    const sql = memorySql();
    sql.exec("CREATE TABLE day (date TEXT, salt TEXT, used_up INTEGER)");
    sql.exec("INSERT INTO day VALUES ('2026-12-28', 'salt', 1)");
    sql.exec("CREATE TABLE tickets (id TEXT PRIMARY KEY, visitor TEXT, units REAL, calls INTEGER, ends INTEGER)");
    sql.exec("INSERT INTO tickets VALUES ('old', 'someone', 240, 16, 0)");
    const counter = new Counter(sql, () => Date.UTC(2026, 11, 28, 3));
    assert.ok("ticket" in (await counter.open("203.0.113.7", 1500, { offered: ["gemma"] })));
  });
  test("another error that only mentions the allowance doesn't switch it off", async () => {
    const { at, calls, chat } = setUp("5007: the prompt asks about a daily free allocation, or 3036 of them");
    assert.equal((await chat()).stopped, "model");
    at.error = "";
    at.time += REST_AFTER_FAILURE;
    assert.equal((await chat()).stopped, null);
    assert.equal(calls.length, 5, "both models failed twice, then the first one worked");
  });
  test("T9.46 the proxy promises no time", async () => {
    const { text } = await setUp(GONE).chat();
    assert.match(text, /used up for everyone right now/);
    assert.doesNotMatch(text, /\d:\d\d|UTC|midnight|within a day/);
  });
});
