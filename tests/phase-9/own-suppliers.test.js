// A visitor who brings two suppliers of their own: how they find the way in, what fails for them, and what they see
// first. None of today's real suppliers answers a drill, so their lists are what there is to say.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { Drill } from "../../sites/fallback/drill.js";
import { headline, openPage, runDrill } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const SIZES = { phone: { width: 360, height: 740 }, laptop: { width: 1280, height: 800 } };
const SITE = { response: (_, response) => response.writeHead(404).end() };
let browser;
let sites;

before(async () => {
  const handlers = { mine: SITE.response, spare: SITE.response };
  [sites, browser] = await Promise.all([startSites({ handlers }), launchBrowser()]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

async function visit(t, viewport) {
  const page = await openPage(browser, sites.url("fallback"), { viewport });
  t.after(() => page.context().close());
  return page;
}
const isInView = (page, selector) =>
  page.evaluate((selector) => {
    const [part, bar, panel] = [selector, ".bar", "#panel"].map((id) =>
      document.querySelector(id).getBoundingClientRect(),
    );
    return part.height > 0 && part.top >= bar.bottom - 1 && part.bottom <= panel.bottom + 1;
  }, selector);
const focused = (page) => page.evaluate(() => document.activeElement.id);

/** Types both addresses, each accepted with Enter. */
async function useOwn(page) {
  await page.click("#use-own");
  await page.fill("#failure-name", "Big Cloud");
  await page.fill("#failure-address", "big-cloud.example");
  await page.press("#failure-address", "Enter");
  await page.fill("#main-address", sites.url("mine"));
  await page.press("#main-address", "Enter");
  await page.fill("#backup-address", sites.url("spare"));
  await page.press("#backup-address", "Enter");
}

/** Enters what a supplier needs, as the visitor read it on its public list. */
async function enterList(page, site, companies) {
  await page.click(`[data-list="${sites.host(site)}"]`);
  for (const [index, [name, address]] of companies.entries()) {
    const box = page.locator(".reading .choice", { hasText: address });
    if (await box.count()) {
      await box.locator("input").check();
      continue;
    }
    await page.click("#add-company");
    const row = page.locator(".own-companies li").nth(index);
    await row.locator("input").nth(0).fill(name);
    await row.locator("input").nth(1).fill(address);
  }
  await page.fill("#reading-date", new Date().toISOString().slice(0, 10));
  await page.click("#save-reading");
  await page.locator("#reading").waitFor({ state: "detached" });
}

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`T9.48 on a ${size}, the way to your own suppliers is on the first view and in the demo's verdict`, async (t) => {
    const page = await visit(t, viewport);
    assert.ok(await isInView(page, "#use-own"), "it is off the first view");
    await runDrill(page);
    await page.click("#own-next");
    assert.equal(await focused(page), "failure-name");
    for (const field of ["#main-address", "#backup-address"]) assert.ok(await page.isVisible(field), field);
  });

  test(`T9.50 on a ${size}, Enter accepts an address and starts nothing`, async (t) => {
    const page = await visit(t, viewport);
    await page.click("#use-own");
    await page.fill("#failure-name", "Big Cloud");
    await page.fill("#failure-address", "big-cloud.example");
    await page.press("#failure-address", "Enter");
    assert.equal(await focused(page), "main-address", "the supplier isn't next");
    await page.fill("#main-address", "not an address");
    await page.press("#main-address", "Enter");
    assert.match(await page.textContent("#main-address-error"), /web address/);
    assert.equal(await focused(page), "main-address");
    await page.fill("#main-address", sites.url("mine"));
    await page.press("#main-address", "Enter");
    assert.equal(await page.locator("#card").count(), 0, "Enter started the drill");
    assert.equal(await focused(page), "backup-address", "the other address isn't next");
    await page.fill("#backup-address", sites.url("spare"));
    await page.press("#backup-address", "Enter");
    assert.equal(await page.locator("#card").count(), 0);
    assert.equal(await focused(page), "run");
    assert.equal(await page.isVisible("#use-own"), false, "it offers what is already done");
  });

  test(`T9.49 on a ${size}, two real suppliers never meet a made-up failure, and what they share comes first`, async (t) => {
    const page = await visit(t, viewport);
    await useOwn(page);
    assert.match(await page.textContent("#summary"), /^Big Cloud fails/);
    const offered = await page.locator("[name=failure] option").allTextContents();
    assert.deepEqual(offered, ["Big Cloud", "Another company…"]);
    await runDrill(page);
    assert.equal(await page.locator("#hits-both").count(), 0, "it names a shared company before any list");
    await enterList(page, "mine", [
      ["Pay Co", "pay.example"],
      ["Mail Co", "mail.example"],
    ]);
    await enterList(page, "spare", [["Pay Co", "pay.example"]]);
    assert.ok(await isInView(page, "#hits-both"), "the shared company needs a scroll");
    assert.match(await page.innerText("#hits-both"), /Pay Co[\s\S]*Would hit both suppliers/i);
    assert.doesNotMatch(await page.innerText("#next-failures"), /Pay Co/, "it is there twice");
    assert.match(await page.innerText("#next-failures"), /Mail Co/);
    assert.equal(await headline(page), "Not known", "a list became a verdict");
    const drill = `${await page.textContent("#summary")} ${await page.innerText("#stage")}`;
    assert.doesNotMatch(drill, /Cloud X|Tolverne|Umberfell|Mottlecode/);
    assert.equal(await page.textContent("#run"), "Run it again");
  });
}

describe("T9.49 what fails goes with the suppliers", () => {
  const CLOUD = { host: "cloud-x.example", name: "Cloud X" };
  const names = { [CLOUD.host]: CLOUD.name, "a.example": "A", "b.example": "B" };
  const newDrill = () =>
    new Drill({
      ...{ ask: async () => ({}), names, asksWhatFails: true, today: () => "2026-12-28", newId: () => "d" },
      setup: { failure: CLOUD.host, lasts_minutes: 240, accept_minutes: 60, main: "a.example", backup: "b.example" },
    });
  const failureOf = (drill) => drill.state.setup.failure_name;

  test("T9.91 one supplier of your own keeps the demo's failure, two need one that you type, and going back brings it back", () => {
    const drill = newDrill();
    drill.change({ backup: "mine.test" });
    assert.equal(failureOf(drill), "Cloud X");
    drill.change({ main: "other.test" });
    assert.equal(failureOf(drill), "");
    assert.equal(drill.problem, "nothing fails yet");
    drill.start();
    assert.equal(drill.state.phase, "setup", "it started without anything that fails");
    drill.change({ main: "a.example", backup: "b.example" });
    assert.equal(failureOf(drill), "Cloud X");
  });
  test("a failure that the visitor chose stays, whoever the suppliers are", () => {
    const drill = newDrill();
    drill.change({ failure: "pay.test", failure_name: "Pay Co" });
    drill.change({ main: "other.test", backup: "mine.test" });
    assert.equal(failureOf(drill), "Pay Co");
  });
  test("the assistant can't suggest a made-up one for two real suppliers", () => {
    const drill = newDrill();
    drill.change({ main: "other.test", backup: "mine.test" });
    assert.equal(drill.propose({ failure: CLOUD.host }, {}), "the failure is made up");
    assert.equal(drill.state.proposal, null);
    assert.equal(drill.propose({ failure: CLOUD.host, main: "a.example" }, {}), null);
  });
});

describe("T9.91 typing what fails", () => {
  test("a well-known name is enough, and its address shows and can be changed", async (t) => {
    const page = await visit(t, SIZES.laptop);
    await page.click("#use-own");
    await page.fill("#failure-name", "AWS");
    await page.press("#failure-name", "Tab");
    assert.equal(await page.inputValue("#failure-address"), "aws.amazon.com");
    await page.press("#failure-address", "Enter");
    assert.match(await page.textContent("#summary"), /^AWS fails/);
    await page.selectOption("[name=failure]", { label: "Another company…" });
    await page.fill("#failure-name", "Nobody Knows It");
    await page.press("#failure-name", "Enter");
    assert.match(await page.textContent("#failure-address-error"), /web address/);
  });
  test("without one, the drill doesn't start, and the page says what to type", async (t) => {
    const page = await visit(t, SIZES.phone);
    await page.click("#use-own");
    await page.fill("#main-address", sites.url("mine"));
    await page.fill("#backup-address", sites.url("spare"));
    await page.click("#run");
    assert.equal(await page.locator("#card").count(), 0);
    assert.match(await page.textContent("#failure-address-error"), /Type its name/);
    assert.equal(await focused(page), "failure-name");
  });
});

describe("T9.51 a result that reads clearly", () => {
  test("no line says that only one supplier uses a company while another says that both need it", async (t) => {
    const page = await visit(t, SIZES.laptop);
    await runDrill(page);
    await runDrill(page, "#try-another"); // Both need the second telecom, and it doesn't confirm the backup's link.
    const verdict = await page.innerText("#verdict");
    assert.match(verdict, /Both suppliers need Umberfell Telecom/);
    assert.match(verdict, /Quillping says it uses Umberfell Telecom, and Umberfell Telecom hasn't confirmed that/);
    assert.doesNotMatch(await page.innerText("#stage"), /\bonly the (?:backup|main supplier)\b/i);
  });
  test("each answer's source is one click away", async (t) => {
    const page = await visit(t, SIZES.phone); // T4.7 has the other half: a company's own note is never folded.
    await runDrill(page);
    const row = page.locator("#evidence > li").first();
    assert.doesNotMatch(await row.innerText(), /Last reviewed/i);
    await row.locator("summary").click();
    assert.match(await row.innerText(), /Asked at[\s\S]*Last reviewed/);
  });
});
