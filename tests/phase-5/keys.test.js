// A visitor's own AI key: adding it, where it goes, deleting it, and a provider that refuses it.

import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { challenge, headline, openPage, runSecondBackup } from "../support/page.js";
import { assistantReady, backToDrill, holding, modelCalls, provider } from "../support/provider.js";
import { launchBrowser, startSites } from "../support/sites.js";

const GOOGLE = "https://generativelanguage.googleapis.com";
const GOOGLE_KEY = `AIza${"0".repeat(35)}`;
const NOTE = "We send about 60,000 codes an hour";
let browser;
let sites;
let page;

before(async () => {
  [sites, browser] = await Promise.all([startSites({ unitsPerVisitor: 100_000 }), launchBrowser()]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});
beforeEach(async (t) => {
  page = await openPage(browser, sites.url("fallback"));
  t.after?.(() => page.context().close());
});

const problem = () => page.locator("#challenge-problem");

async function addKey(key) {
  await page.click("a[href='#ai-key']");
  await page.fill("#ns-key", key);
  await Promise.all([page.waitForEvent("load"), page.click("#ns-apply")]);
  await assistantReady(page);
}

describe("T5.5 the visitor's own key", () => {
  test("added after a drill, it goes only to its provider, and the drill is still there", async () => {
    await runSecondBackup(page, sites);
    await page.fill("#note", NOTE);
    const google = await provider(page, GOOGLE);
    await addKey(GOOGLE_KEY);
    await backToDrill(page);
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
    assert.equal(await page.inputValue("#note"), NOTE);

    const everywhere = [];
    page.context().on("request", (request) => everywhere.push(request));
    const from = sites.requests.length;
    const early = google.length;
    const { outcome } = await challenge(page, [true, true]);
    assert.equal(outcome.stopped, null);
    assert.equal(outcome.replies.length, 2);
    const ran = modelCalls(google.slice(early));
    assert.ok(ran.length >= 7, "every agent, and both companies' agents, run on the visitor's own model");
    for (const { headers } of ran) assert.equal(headers.authorization, `Bearer ${GOOGLE_KEY}`);
    for (const { url } of google) assert.equal(url.includes(GOOGLE_KEY), false, "a key in an address ends up in logs");
    assert.equal(outcome.model.split("/").at(-1), "gemini-3.5-flash-lite");
    assert.deepEqual(
      [...new Set(ran.map(({ body }) => JSON.parse(body).model.split("/").at(-1)))],
      ["gemini-3.5-flash-lite"],
    );

    for (const request of everywhere) {
      if (new URL(request.url()).origin === GOOGLE) continue;
      const sent = JSON.stringify([request.url(), await request.allHeaders(), request.postData()]);
      assert.equal(sent.includes(GOOGLE_KEY), false, `the key went to ${request.url()}`);
    }
    const free = sites.requests.slice(from).filter(({ path }) => path.startsWith("/v1/"));
    assert.deepEqual(free, [], "the free model's proxy was used too");
  });

  test("one click deletes it from everywhere, and the free model is back", async () => {
    const google = await provider(page, GOOGLE);
    await addKey(GOOGLE_KEY);
    assert.ok((await holding(page, GOOGLE_KEY)).length > 0);
    await Promise.all([page.waitForEvent("load"), page.click("#delete-key")]);
    await assistantReady(page);
    assert.deepEqual(await holding(page, GOOGLE_KEY), []);
    assert.equal(await page.locator("#delete-key").isVisible(), false);

    await page.click("#tabs a[href='#drill']");
    await runSecondBackup(page, sites);
    const { outcome } = await challenge(page, [true, true]);
    assert.equal(outcome.replies[0].reply.length > 0, true);
    assert.deepEqual(modelCalls(google), []);
  });

  test("T5.11 'Clear everything' deletes it too, says so first, and asks nobody anything", async () => {
    await runSecondBackup(page, sites);
    await addKey(GOOGLE_KEY);
    await backToDrill(page);
    if (!(await page.locator("#start-again").isVisible())) await page.click("#change");
    assert.equal(await page.innerText("#start-again"), "Clear everything, your AI key too");
    await Promise.all([page.waitForEvent("load"), page.click("#start-again")]);
    await assistantReady(page);
    assert.deepEqual(await holding(page, GOOGLE_KEY), []);
    assert.equal(await page.locator("#verdict").count(), 0);
  });
  test("T5.11 without a key, clearing doesn't load the page again", async () => {
    await runSecondBackup(page, sites);
    await assistantReady(page);
    await page.evaluate(() => {
      globalThis.isSamePage = true;
    });
    if (!(await page.locator("#start-again").isVisible())) await page.click("#change");
    assert.equal(await page.innerText("#start-again"), "Clear everything and start over");
    await page.click("#start-again");
    await page.locator("#verdict").waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => globalThis.isSamePage), true);
  });

  const refusals = {
    401: /didn't accept the key/,
    402: /out of credit/,
    403: /refused the request/,
    429: /limit is reached/,
  };
  for (const [status, message] of Object.entries(refusals)) {
    test(`a provider that answers ${status} gets a clear message, and no company is asked`, async () => {
      await runSecondBackup(page, sites);
      const body = JSON.stringify({ error: { message: "No.", code: Number(status) } });
      await provider(page, GOOGLE, () => ({ status: Number(status), contentType: "application/json", body }));
      await addKey(GOOGLE_KEY);
      await backToDrill(page);
      const from = sites.requests.length;
      await page.click("#start-challenge");
      await problem().waitFor();
      assert.match(await problem().textContent(), message);
      assert.match(await problem().textContent(), /Check or delete your key/);
      assert.equal((await problem().textContent()).includes(GOOGLE_KEY), false);
      const companies = sites.requests.slice(from).filter(({ host }) => host.startsWith("backup"));
      assert.deepEqual(companies, []);
      assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
    });
  }
});
