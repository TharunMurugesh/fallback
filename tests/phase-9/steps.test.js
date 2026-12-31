// The path through a drill: numbered steps in the bar, the same numbers on the page, and a page that glides along.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { runDrill, openPage as visit } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const DESK = { width: 1366, height: 768 };
const PHONE = { width: 360, height: 740 };
let browser;
let sites;

before(async () => {
  [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

async function openPage(t, options = {}) {
  const page = await visit(browser, sites.url("fallback"), { viewport: DESK, ...options });
  t.after(() => page.context().close());
  return page;
}

describe("T9.77 the steps in the bar", () => {
  const steps = (page) =>
    page.locator("[data-step]").evaluateAll((all) =>
      all.map((step) => ({
        name: step.dataset.step,
        isLink: step.hasAttribute("href"),
        isNow: step.getAttribute("aria-current") === "step",
      })),
    );
  const links = async (page) => (await steps(page)).filter(({ isLink }) => isLink).map(({ name }) => name);
  const now = async (page) => (await steps(page)).filter(({ isNow }) => isNow).map(({ name }) => name);

  test("only the steps that are there lead somewhere, and each one lands on its part and is marked", async (t) => {
    const page = await openPage(t);
    assert.deepEqual([await links(page), await now(page)], [["setup"], ["setup"]]);
    await page.click("#run");
    await page.locator("#card").waitFor();
    assert.deepEqual([await links(page), await now(page)], [["setup", "ask"], ["ask"]]);
    await page.click("#ask");
    await page.locator("#so-far").waitFor();
    await page.click("#ask");
    await page.locator("#verdict").waitFor();
    assert.deepEqual(await links(page), ["setup", "verdict", "challenge", "evidence", "report"]);
    await page.waitForFunction(() => document.querySelector("[data-step=verdict]").ariaCurrent === "step");
    for (const [step, title] of [
      ["challenge", "#challenge-title"],
      ["evidence", "#needs-title"],
      ["report", "#report-title"],
      ["setup", "#setup-title"],
      ["verdict", "#verdict-title"],
    ]) {
      await page.click(`[data-step=${step}]`);
      await page.waitForFunction((name) => document.querySelector(`[data-step=${name}]`).ariaCurrent === "step", step);
      const { y } = await page.locator(title).boundingBox();
      const bar = await page.locator(".bar").boundingBox();
      assert.ok(y >= bar.y + bar.height && y < DESK.height, `${title} is at ${y}`);
    }
  });

  test("on a small phone all six fit, and each keeps its name", async (t) => {
    const page = await openPage(t, { viewport: { width: 320, height: 640 } });
    await runDrill(page);
    const { right, edge } = await page.locator(".jumps ol").evaluate((list) => ({
      right: list.lastElementChild.getBoundingClientRect().right,
      edge: document.documentElement.clientWidth,
    }));
    assert.ok(right <= edge, `the last step ends at ${right}`);
    for (const name of ["1 Set up", "3 Verdict", "4 Challenge", "5 Evidence", "6 Report"]) {
      assert.equal(await page.getByRole("link", { name, exact: true }).count(), 1, name);
    }
  });

  test("every part has the same number and name as its step, in the same order", async (t) => {
    const page = await openPage(t);
    await runDrill(page);
    const words = (all) => all.map((one) => one.textContent.replace(/\s+/g, ""));
    const inTheBar = await page.locator("[data-step]").evaluateAll(words);
    const onThePage = await page.locator("#drill .step-mark").evaluateAll(words);
    assert.deepEqual(
      onThePage,
      inTheBar.filter((step) => step !== "2Ask"),
    );
  });

  test("the page glides to a new step, and jumps for a visitor who asked for less motion", async (t) => {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const page = await openPage(t, { viewport: PHONE, reducedMotion });
      await page.locator("#panel").evaluate((panel) => {
        const seen = new Set();
        /** @type {any} */ (window).seen = seen;
        panel.addEventListener("scroll", () => seen.add(Math.round(panel.scrollTop)));
      });
      await runDrill(page);
      await page.waitForFunction(() => {
        const [title, bar] = ["#verdict-title", ".bar"].map((id) => document.querySelector(id).getBoundingClientRect());
        return title.top > bar.bottom && title.top < innerHeight / 2;
      });
      const count = await page.evaluate(() => /** @type {any} */ (window).seen.size);
      if (reducedMotion === "reduce") assert.ok(count <= 8, `it stopped at ${count} places`);
      else assert.ok(count > 12, `it was seen at only ${count} places`);
    }
  });
});
