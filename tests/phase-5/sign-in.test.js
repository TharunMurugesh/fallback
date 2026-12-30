// Signing in to an AI provider leaves the page, and everything has to be there on the way back.

import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { challenge, headline, labelOn, openPage, runDrill, runSecondBackup, saved } from "../support/page.js";
import { assistantReady, backToDrill, holding, modelCalls, provider } from "../support/provider.js";
import { launchBrowser, startSites } from "../support/sites.js";

const OTARI = "https://api.otari.ai";
const OTARI_KEY = `otk_${"0".repeat(40)}`;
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

describe("T5.6 a sign-in that leaves the page", () => {
  /** Signs in as a visitor would, on a page of the provider's own. */
  async function signIn({ refuse = false } = {}) {
    const requests = await provider(page, OTARI, (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith("/authorize")) {
        const back = new URL(url.searchParams.get("redirect_uri"));
        const reply = refuse ? { error: "access_denied" } : { code: "one-time" };
        for (const [name, value] of Object.entries({ ...reply, state: url.searchParams.get("state"), iss: OTARI }))
          back.searchParams.set(name, value);
        const body = `<!doctype html><title>Sign in</title><a id="allow" href="${back.href.replaceAll("&", "&amp;")}">Go back</a>`;
        return { status: 200, contentType: "text/html", body };
      }
      if (url.pathname.endsWith("/token")) {
        return { status: 200, contentType: "application/json", body: JSON.stringify({ access_token: OTARI_KEY }) };
      }
    });
    await page.click("a[href='#ai-key']");
    await page.click("#ns-connect-otari");
    await page.waitForURL(`${OTARI}/**`);
    await page.click("#allow");
    await page.waitForURL(`${sites.url("fallback")}/**`);
    await assistantReady(page);
    return requests;
  }

  const read = () => page.locator("#verdict, #earlier, .doubt").allInnerTexts();

  test("both verdicts, the note and the doubts come back, and the key works", async () => {
    await page.locator("#run:enabled").waitFor();
    await runDrill(page);
    await runSecondBackup(page, sites);
    await page.fill("#note", NOTE);
    await challenge(page, [true, true]);
    await page.locator(".doubt").first().getByRole("button", { name: "It rules it out for us" }).click();
    const before = await saved(page);
    const shown = await read();

    const requests = await signIn();
    assert.equal(new URL(page.url()).search, "", "the one-time code is still in the address");
    await backToDrill(page);
    assert.deepEqual(await saved(page), before);
    assert.ok(shown.length >= 3);
    assert.deepEqual(await read(), shown);
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
    assert.equal(await labelOn(page), "No");
    assert.equal(await page.inputValue("#note"), NOTE);
    assert.equal(await page.inputValue("[name=backup]"), sites.host("backup-two"));

    const from = requests.length;
    await challenge(page, [true, true]);
    const calls = modelCalls(requests.slice(from));
    assert.ok(calls.length > 0);
    assert.ok(calls.every(({ headers }) => headers.authorization === `Bearer ${OTARI_KEY}`));
  });

  test("a visitor who says no comes back to the same drill, without a key", async () => {
    await runSecondBackup(page, sites);
    await signIn({ refuse: true });
    await backToDrill(page);
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
    assert.deepEqual(await holding(page, "otk_"), []);
  });

  test("another tab starts with nothing from this one", async () => {
    await runSecondBackup(page, sites);
    const other = await page.context().newPage();
    await other.goto(sites.url("fallback"));
    await other.locator("#run:enabled").waitFor();
    assert.equal(await other.locator("#verdict").count(), 0);
  });
});
