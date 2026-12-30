// The main drill, as someone does it without a mouse: with the keyboard alone, and by touch.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { headline, openPage } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const WIDTHS = [320, 768, 1440];
const BROWSERS = { Chromium: process.env.BROWSER === "chrome" ? "chrome" : "chromium", Firefox: "firefox" };

let sites;
before(async () => {
  sites = await startSites();
});
after(() => sites?.close());

for (const [name, browserName] of Object.entries(BROWSERS)) {
  describe(`T7.1 the main drill in ${name}`, { concurrency: 3 }, () => {
    let browser;
    before(async () => {
      browser = await launchBrowser(browserName);
    });
    after(() => browser?.close());

    for (const width of WIDTHS) {
      test(`by keyboard alone, ${width} px wide`, async () => {
        const page = await openPage(browser, sites.url("fallback"), { viewport: { width, height: 740 } });
        await doTheDrill(page, async (selector) => {
          await tabTo(page, selector);
          await page.keyboard.press("Enter");
        });
        await page.context().close();
      });
      test(`by touch, ${width} px wide`, async () => {
        const options = { viewport: { width, height: 740 }, hasTouch: true };
        const page = await openPage(browser, sites.url("fallback"), options);
        await doTheDrill(page, (selector) => page.tap(selector));
        await page.context().close();
      });
    }
  });
}

/** Both backups, one after the other. `press` is how this visitor presses a button. */
async function doTheDrill(page, press) {
  const approveCards = async () => {
    await page.locator("#card").waitFor();
    while (await page.locator("#card").count()) {
      await isNoWiderThanTheScreen(page);
      const card = await page.locator("#card").elementHandle();
      await press("#ask");
      await card.waitForElementState("hidden");
      await page.locator("#card, #verdict").first().waitFor();
    }
    await isNoWiderThanTheScreen(page);
  };
  await isNoWiderThanTheScreen(page);
  await press("#run");
  await approveCards();
  assert.equal(await headline(page), "Don't count on it if Cloud X fails");
  await press("#try-another");
  await approveCards();
  assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
}

/** Moves on with Tab until the control has the focus, and checks that a person can see that it has. */
async function tabTo(page, selector) {
  for (let presses = 0; presses < 80; presses++) {
    await page.keyboard.press("Tab");
    const state = await page.evaluate((wanted) => {
      const element = document.activeElement;
      if (!element?.matches(wanted)) return null;
      const box = element.getBoundingClientRect();
      const onTop = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      const { outlineStyle, outlineWidth } = getComputedStyle(element);
      return { isCovered: !element.contains(onTop), hasRing: outlineStyle !== "none" && parseFloat(outlineWidth) >= 2 };
    }, selector);
    if (state)
      return assert.deepEqual(state, { isCovered: false, hasRing: true }, `the focus on ${selector} can't be seen`);
  }
  assert.fail(`Tab never reaches ${selector}`);
}

async function isNoWiderThanTheScreen(page) {
  const extra = await page.evaluate(() =>
    [document.documentElement, document.querySelector("#panel")].map((box) => box.scrollWidth - box.clientWidth),
  );
  assert.deepEqual(extra, [0, 0], "the page scrolls sideways");
}
