// Every state of the page that a visitor can reach, and every other page we publish, checked with axe
// against WCAG 2.2 A and AA. It finds only part of all problems, so a person checks too (T7.5).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, before, describe, test } from "node:test";
import { COMPANIES } from "../../scripts/hosts.js";
import { approveCards, openPage, runSecondBackup } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const DESKTOP = { viewport: { width: 1366, height: 900 } };
const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true };

let sites;
let browser;
before(async () => {
  const ordinary = (_, response) => response.writeHead(200, { "content-type": "text/html" }).end("<h1>A shop</h1>");
  [sites, browser] = await Promise.all([
    startSites({ handlers: { ordinary }, unitsPerVisitor: 100_000 }),
    launchBrowser(),
  ]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

/**
 * What axe finds, in one line each: how bad it is, the rule, and where. Text it can't judge counts as a
 * finding too. It can't see through a gradient, or through whatever covers text that is scrolled away, and
 * would otherwise skip most of this page without a word. So both are taken out of its way first.
 */
async function findings(page, where) {
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.width, height: 9000 });
  // An open dialog lies on top of everything, which axe doesn't know. The rest can't be used then.
  await page.addStyleTag({
    content: `*, ::before, ::after { background-image: none !important }
      body:has(dialog[open]) > :not(dialog) { visibility: hidden !important }`,
  });
  await page.evaluate(() => {
    const boxes = [document.scrollingElement, ...document.querySelectorAll("#panel, dialog[open], dialog[open] *")];
    for (const box of boxes) box.scrollTo({ top: 0, behavior: "instant" });
    return Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {})));
  });
  if (!(await page.evaluate(() => "axe" in window))) await page.evaluate(AXE);
  const { violations, incomplete } = await page.evaluate((values) => {
    const part = document.querySelector("dialog[open]") ?? document;
    return /** @type {any} */ (globalThis).axe.run(part, { runOnly: { type: "tag", values } });
  }, RULES);
  await page.setViewportSize(size);

  const serious = violations.filter(({ impact }) => impact === "serious" || impact === "critical");
  const notJudged = incomplete
    .filter(({ id }) => id === "color-contrast")
    .map((rule) => ({ ...rule, impact: "unsure" }));
  return [...serious, ...notJudged].flatMap(({ id, impact, nodes }) =>
    nodes.map(({ target, any, failureSummary }) =>
      [where, impact, id, target.join(" "), any[0]?.message ?? failureSummary].join(" | "),
    ),
  );
}

const openTab = (page, id) => page.click(`#tabs a[href="#${id}"]`);
const assistantIsReady = (page) => page.locator("#assistant .ns-inputbar").waitFor();

describe("T7.2 no serious accessibility findings on Fallback", { concurrency: 2 }, () => {
  for (const colorScheme of ["light", "dark"]) {
    for (const [size, options] of Object.entries({ desktop: DESKTOP, phone: PHONE })) {
      test(`in every state, ${colorScheme}, ${size}`, async () => {
        const page = await openPage(browser, sites.url("fallback"), { ...options, colorScheme });
        const found = [];
        const check = async (where) => found.push(...(await findings(page, where)));

        await check("set-up");
        if (!(await page.isVisible("#fields"))) await page.click("#change");
        await page.selectOption("[name=backup]", { label: "Another supplier…" });
        await page.fill("#backup-address", "http://not safe");
        await page.press("#backup-address", "Enter");
        assert.match(await page.textContent("#backup-address-error"), /web address/);
        await check("a bad address");
        await page.fill("#backup-address", sites.url("ordinary"));
        await page.click("#run");
        await page.locator("#card").waitFor();
        await check("the card");
        await approveCards(page);
        await check("not known");
        await page.click("#fill-gap");
        await page.click("#save-reading");
        await check("the reading form, with a mistake");
        await page.press("#reading", "Escape");

        await runSecondBackup(page, sites);
        await check("backup holds");
        await page.fill("#note", "We send about 60,000 codes an hour");
        await page.click("#start-challenge");
        await page.locator("#challenge-card").waitFor();
        await check("a challenge's card");
        await page.click("#ask-yes");
        await page.locator("#challenge-card, #challenge-form").first().waitFor();
        await page.click("#ask-yes").catch(() => {});
        await page.locator("#challenge-form").waitFor();
        await check("an open doubt");
        await page.click("#play-recording");
        await page.click("#all-steps");
        await check("the recording");
        await page.click("#close-recording");

        await openTab(page, "assistant-section");
        await assistantIsReady(page);
        await check("the assistant");
        await page.locator("#assistant details").evaluateAll((all) => {
          for (const one of all) one.open = true;
        });
        await check("the assistant's settings");
        await page.fill("#ns-input", "What if our cloud provider fails for 12 hours?");
        await page.click("#ns-send");
        await page.locator("#suggestion-yes").waitFor();
        await check("a suggested drill");
        await openTab(page, "how");
        await check("how it works");
        await openTab(page, "proof");
        await check("the proof");
        await openTab(page, "about");
        await check("about");
        await page.locator("#about [data-register]").click();
        await page.click("#register-sample");
        await page.locator("#register-result").waitFor();
        await check("a bank's register");
        await page.press("#register", "Escape");
        await page.locator("#about [data-lists]").click();
        await page.click("#lists-sample");
        await page.locator("#copy-lists").waitFor();
        await check("two lists");
        await page.press("#lists", "Escape");
        await page.context().close();
        assert.deepEqual(found, []);
      });
    }
  }
});

describe("T7.2 no serious accessibility findings on the other pages", { concurrency: 3 }, () => {
  for (const site of COMPANIES) {
    test(site, async () => {
      const found = [];
      for (const colorScheme of ["light", "dark"]) {
        const context = await browser.newContext({ ...PHONE, colorScheme });
        const page = await context.newPage();
        await page.goto(sites.url(site));
        await assistantIsReady(page);
        await page.locator("#assistant details").evaluateAll((all) => {
          for (const one of all) one.open = true;
        });
        found.push(...(await findings(page, colorScheme)));
        await context.close();
      }
      assert.deepEqual(found, []);
    });
  }

  test("the format guide and the page for a wrong address", async () => {
    const found = [];
    for (const colorScheme of ["light", "dark"]) {
      const context = await browser.newContext({ ...DESKTOP, colorScheme });
      const page = await context.newPage();
      for (const address of [
        `${sites.url("fallback")}/format/`,
        `${sites.url("fallback")}/nothing`,
        `${sites.url("telecom-t")}/nothing`,
      ]) {
        await page.goto(address);
        if (address.endsWith("/format/")) {
          await page.fill("#check-site", sites.url("backup-one"));
          await page.fill("#check-about", "cloud-x.example");
          await page.press("#check-about", "Enter");
          await page.locator("#check-result .found").first().waitFor();
        }
        found.push(...(await findings(page, `${colorScheme} ${new URL(address).pathname}`)));
      }
      await context.close();
    }
    assert.deepEqual(found, []);
  });
});

test("T7.2 the check itself notices faint text and a button without a name", async () => {
  const page = await openPage(browser, sites.url("fallback"), DESKTOP);
  await page.evaluate(() => {
    document.querySelector("h1").style.color = "#ddd";
    document.querySelector("#collapse").replaceChildren();
    document.querySelector("#collapse").removeAttribute("title"); // A tooltip is a name too.
  });
  const rules = (await findings(page, "")).map((line) => line.split(" | ")[2]);
  await page.context().close();
  assert.deepEqual([...new Set(rules)].sort(), ["button-name", "color-contrast"]);
});
