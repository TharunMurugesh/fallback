import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { whyOutOfReach } from "../../sites/fallback/local-model.js";
import { openPage } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const PHONE = { width: 390, height: 844 };
const LAPTOP = { width: 1280, height: 800 };
let browser;
let sites;

before(async () => {
  [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

async function visit(t, viewport = LAPTOP) {
  const page = await openPage(browser, sites.url("fallback"), { viewport });
  t.after(() => page.context().close());
  await page.waitForFunction(() => document.querySelector("#assistant-status").textContent === "");
  return page;
}

const isInView = (page, selector) =>
  page.evaluate((selector) => {
    const [part, panel] = [selector, "#panel"].map((id) => document.querySelector(id).getBoundingClientRect());
    return part.height > 0 && part.top >= panel.top && part.bottom <= panel.bottom;
  }, selector);

describe("the first screen and the Assistant tab", () => {
  for (const [name, viewport] of Object.entries({
    phone: PHONE,
    "small phone": { width: 360, height: 740 },
    laptop: LAPTOP,
    "small laptop": { width: 1366, height: 650 },
  })) {
    test(`on a ${name}, it says why agents are needed, who it is for and what the companies sell`, async (t) => {
      const page = await visit(t, viewport);
      const intro = await page.innerText(".intro");
      assert.match(intro, /anyone who pays for a backup supplier/);
      assert.match(intro, /a bank's customers can't sign in without codes sent by text/);
      assert.match(intro, /Mottlecode\* sends them\. Brindletext is the backup/);
      assert.ok(await isInView(page, ".intro .note-mark"), "nothing points to the note about the companies");
      assert.match(intro, /not what happens to you when one fails\. Our agents ask\./);
      assert.match(intro, /In October 2025, one cloud outage disrupted login codes at a large supplier/);
      assert.ok(await isInView(page, ".intro"));
      assert.ok(await isInView(page, "#run"), "the button that starts the drill is off the first screen");
    });
  }
  test("the asterisk leads to the note that the companies are made up, and the note leads back", async (t) => {
    const page = await visit(t);
    await page.click(".intro .note-mark");
    await page.waitForFunction(() => {
      const note = document.querySelector("#made-up").getBoundingClientRect();
      return note.top >= 0 && note.bottom <= innerHeight;
    });
    assert.match(await page.innerText("#made-up"), /The companies in this demo.* are made up\./);
    await page.click("#made-up a");
    await page.waitForFunction(() => document.querySelector("#who-for").getBoundingClientRect().top >= 0);
  });
  test("the real case links to its sources, names no company, and doesn't say that anyone was asked", async (t) => {
    const page = await visit(t);
    assert.match(await page.locator("#it-happens a").getAttribute("href"), /\/docs\/proof\.md#the-real-cases$/);
    const line = await page.innerText("#it-happens");
    assert.doesNotMatch(line, /twilio|sinch|amazon|aws|asked|replied|would (also )?have failed/i);
  });
  for (const [name, viewport] of Object.entries({ phone: PHONE, laptop: LAPTOP })) {
    test(`on a ${name}, where to type is in view, with no developer wording`, async (t) => {
      const page = await visit(t, viewport);
      await page.click('#tabs a[href="#assistant-section"]');
      await page.locator("#ns-input").waitFor();
      assert.ok(await isInView(page, "#ns-input"));
      assert.ok(await isInView(page, "#ns-send"));
      const text = await page.innerText("#assistant-section");
      assert.match(text, /leave out anything confidential/);
      assert.doesNotMatch(text, /website action|developer|@cf|llm|router|json|trace|web of agents|\bmock\b/i);
    });
  }
  test("the technical view is still there for those who want it", async (t) => {
    const page = await visit(t);
    await page.click('#tabs a[href="#assistant-section"]');
    await page.click("#technical summary");
    assert.match(await page.innerText("#technical"), /website actions connected/);
    await page.click("#ns-devtoggle");
    assert.ok(await page.locator("#ns-log").isVisible());
  });
});

describe("a model on the visitor's own computer", () => {
  test("the live site says that it can't reach one, whatever the address looks like", () => {
    for (const address of [
      "http://localhost:11434/v1",
      "localhost:11434/v1",
      "https://127.0.0.1:1234",
      "http://[::1]:8080",
      "http://192.168.1.20:11434",
      "http://my-pc:11434/v1",
      "http://studio.local/v1",
    ]) {
      assert.match(whyOutOfReach(address), /can't reach a model on your own computer.*nothing was sent/, address);
    }
    assert.match(whyOutOfReach("http://models.example/v1"), /starts with https/);
    for (const address of ["", " ", "https://models.example/v1", "https://openrouter.ai/api/v1"]) {
      assert.equal(whyOutOfReach(address), "", address);
    }
  });

  test("the page says it before anything is sent or saved, and a right address goes on", async (t) => {
    const page = await visit(t);
    const line = page.locator("#local-model");
    const sent = [];
    page.on("request", (request) => sent.push(request.url()));
    await page.click("a[href='#ai-key']");
    await page.evaluate(async () => {
      const { watchModelAddress } = await import("/local-model.js");
      const [panel, line] = ["#assistant", "#local-model"].map((id) => document.querySelector(id));
      watchModelAddress(panel, line, true);
    });
    await page.fill("#ns-key", "any-word");
    await page.fill("#ns-router", "http://localhost:11434/v1");
    assert.match(await line.innerText(), /A copy of Fallback that runs on your computer can\. How to run one\./);
    await page.fill("#ns-model", "gemma");
    sent.length = 0;
    await page.click("#ns-apply");
    await page.click("#ns-save-profile");
    await page.waitForTimeout(300);
    assert.deepEqual(sent, []);
    assert.equal(
      await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes("any-word")),
      false,
    );

    await page.fill("#ns-router", "https://models.example/v1");
    assert.equal(await line.isVisible(), false);
  });

  test("a copy on the visitor's own computer reaches one", async (t) => {
    const page = await visit(t);
    const asked = [];
    await page.route("http://localhost:11434/**", (route) => {
      asked.push(route.request().url());
      return route.fulfill({ json: { data: [{ id: "gemma" }] }, headers: { "access-control-allow-origin": "*" } });
    });
    await page.click("a[href='#ai-key']");
    await page.fill("#ns-key", "any-word");
    await page.fill("#ns-router", "http://localhost:11434/v1");
    await page.fill("#ns-model", "gemma");
    await Promise.all([page.waitForEvent("load"), page.click("#ns-apply")]);
    assert.deepEqual(asked, ["http://localhost:11434/v1/models"]);
  });
});
