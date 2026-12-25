// How fast the page is on a mid-range phone, with the same slow network and processor that Lighthouse
// uses. Other work on this computer can only make a run slower, so the fastest of three counts.

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { openPage, runDrill } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const PHONE = { viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, hasTouch: true, isMobile: true };
const SLOW_4G = { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000 };
const SLOWER_PROCESSOR = { rate: 4 };
const RUNS = 3;

let sites;
let browser;
before(async () => {
  // Processor and network limits exist only in Chromium.
  const name = process.env.BROWSER === "chrome" ? "chrome" : "chromium";
  [sites, browser] = await Promise.all([startSites(), launchBrowser(name)]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

test("T7.3 the page loads within 2.5 seconds on a phone profile, and the verdict shows within 5 seconds of the last approval", async (t) => {
  const runs = [];
  for (let run = 0; run < RUNS; run++) runs.push(await visitOnAPhone());
  t.diagnostic(JSON.stringify(runs));
  const fastest = (measure) => Math.min(...runs.map((run) => run[measure]));

  assert.ok(fastest("largestText") <= 2500, "the main content comes too late (QR-10)");
  assert.ok(fastest("usable") <= 2500, "the button comes too late");
  assert.ok(fastest("response") <= 200, "a tap takes too long to show (QR-10)");
  assert.ok(Math.max(...runs.map(({ shift }) => shift)) < 0.1, "the page jumps while it loads (QR-10)");
  assert.ok(fastest("verdict") <= 5000, "the verdict comes too late (QR-11)");
});

async function visitOnAPhone() {
  const page = await openPage(browser, sites.url("fallback"), PHONE, async (opened) => {
    const session = await opened.context().newCDPSession(opened);
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions", SLOW_4G);
    await session.send("Emulation.setCPUThrottlingRate", SLOWER_PROCESSOR);
    await opened.addInitScript(measure);
    // The companies' pages open in frames, which those limits don't reach.
    await opened.route(/backup|supplier|telecom/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, SLOW_4G.latency));
      await route.continue();
    });
  });
  await page.evaluate(() => document.fonts.ready);
  await runDrill(page);
  const measured = await page.evaluate(() => /** @type {any} */ (globalThis).measured);
  await page.context().close();
  return measured;
}

/** Runs in the page, before anything else. */
function measure() {
  const measured = { largestText: 0, usable: 0, shift: 0, response: 0, verdict: 0 };
  Object.assign(globalThis, { measured });
  const watch = (type, use, options = {}) =>
    new PerformanceObserver((entries) => entries.getEntries().forEach(use)).observe({
      type,
      buffered: true,
      ...options,
    });
  watch("largest-contentful-paint", ({ startTime }) => (measured.largestText = Math.round(startTime)));
  watch("layout-shift", (entry) => (measured.shift += entry.hadRecentInput ? 0 : entry.value));
  const longer = (entry) => (measured.response = Math.max(measured.response, entry.interactionId ? entry.duration : 0));
  watch("event", longer, { durationThreshold: 16 });

  let approvedAt = 0;
  document.addEventListener(
    "click",
    ({ target }) => (approvedAt = target.closest?.("#ask") ? performance.now() : approvedAt),
    true,
  );
  new MutationObserver(() => {
    if (document.querySelector("#run:enabled")) measured.usable ||= Math.round(performance.now());
    if (document.querySelector("#verdict")) measured.verdict ||= Math.round(performance.now() - approvedAt);
  }).observe(document, { childList: true, subtree: true, attributes: true });
}

test("T7.3 every script the page starts with is asked for at once, and nothing else", async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(sites.url("fallback"));
  await page.waitForLoadState("load");
  const { listed, loaded } = await page.evaluate(() => {
    const [{ loadEventStart }] = performance.getEntriesByType("navigation");
    return {
      listed: [...document.querySelectorAll("link[rel=modulepreload]")].map((link) => /** @type {any} */ (link).href),
      // The assistant starts after that, and drills don't wait for it (QR-03).
      loaded: performance
        .getEntriesByType("resource")
        .filter(({ name, startTime }) => name.endsWith(".js") && startTime < loadEventStart)
        .map(({ name }) => name),
    };
  });
  await context.close();
  const inThePage = /\/(main|sidebar-boot|tm-theme|tm-theme-boot)\.js$/;
  assert.deepEqual(
    listed.filter((name) => !loaded.includes(name)),
    [],
    "listed, but never used",
  );
  assert.deepEqual(
    loaded.filter((name) => !listed.includes(name) && !inThePage.test(name)),
    [],
    "not listed, so it comes late",
  );
});
