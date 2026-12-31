// The frame around the page: tabs, the side bar, the fixed bar and the two themes, in a real browser.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { launchBrowser, startSites } from "../support/sites.js";

const DESK = { width: 1366, height: 768 };
const PHONE = { width: 360, height: 740 };
const WHITE = "rgb(251, 251, 251)";
const BLACK = "rgb(18, 18, 18)";
let browser;
let sites;

before(async () => {
  [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

async function openPage(t, { path = "/", viewport = DESK, ...options } = {}) {
  const context = await browser.newContext({ viewport, ...options });
  context.setDefaultTimeout(10_000);
  t.after(() => context.close());
  const page = await context.newPage();
  await page.goto(sites.url("fallback") + path);
  await page.locator("#run:enabled").waitFor({ state: "attached" });
  return page;
}

const TABS = ["About", "Drill", "Assistant", "How it works", "Proof"];
const TOOLS = ["Compare contracts", "Your AI key"];
const tab = (page, name) => page.locator("#tabs a", { hasText: name });
/** The browser switches tabs just after the click, so this waits for it. */
async function openTab(page, name) {
  await tab(page, name).click();
  await page.locator("#bar-title", { hasText: name }).waitFor();
}
const views = (page) => page.locator("[data-view]:visible").evaluateAll((all) => all.map((view) => view.dataset.view));
const style = (page, selector, property) =>
  page.locator(selector).evaluate((element, name) => getComputedStyle(element)[name], property);
const width = async (page, selector) => (await page.locator(selector).boundingBox()).width;

async function runDrill(page) {
  await page.click("#run");
  await page.click("#ask");
  await page.locator("#so-far").waitFor();
  await page.click("#ask");
  await page.locator("#verdict").waitFor();
}

describe("tabs", () => {
  test("one is open at a time, the bar names it, and Back works", async (t) => {
    const page = await openPage(t);
    assert.deepEqual(await views(page), ["Drill"]);
    for (const name of ["About", "Assistant", "How it works", "Proof"]) {
      await openTab(page, name);
      assert.deepEqual(await views(page), [name]);
      assert.equal(await page.textContent("#bar-title"), name);
      assert.equal(await page.title(), `${name} | Fallback`);
      assert.deepEqual(await page.locator("#tabs [aria-current=page]").allTextContents(), [name]);
    }
    await page.goBack();
    await page.locator("#bar-title", { hasText: "How it works" }).waitFor();
    assert.deepEqual(await views(page), ["How it works"]);
  });

  test("an address with a tab in it opens that tab, and an unknown one opens the drill", async (t) => {
    assert.deepEqual(await views(await openPage(t, { path: "/#how" })), ["How it works"]);
    assert.deepEqual(await views(await openPage(t, { path: "/#nothing-here" })), ["Drill"]);
  });

  test("with the keyboard, focus moves to the tab's own heading", async (t) => {
    const page = await openPage(t);
    await tab(page, "How it works").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.activeElement.id === "how-title");
  });

  test("the visitor's own key opens the assistant's settings", async (t) => {
    const page = await openPage(t);
    await page.locator("#assistant .ns-settings").waitFor({ state: "attached" });
    await page.click(".side [href='#ai-key']");
    await page.locator("#ns-key").waitFor();
    assert.deepEqual(await views(page), ["Assistant"]);
  });
});

test("a reload brings the verdict into view, without a ring around it", async (t) => {
  const page = await openPage(t, { viewport: PHONE });
  await runDrill(page);
  assert.equal(await page.evaluate(() => document.activeElement.id), "verdict-title");
  // Every look that Playwright takes counts as a visitor's touch, so the page reports by itself.
  await page.addInitScript(() => {
    const watch = new MutationObserver(() => {
      const title = document.querySelector("#verdict-title");
      if (!title) return;
      watch.disconnect();
      const ring = getComputedStyle(title).outlineStyle;
      const { top } = title.getBoundingClientRect();
      console.log(JSON.stringify({ focused: document.activeElement.id, ring, top }));
    });
    watch.observe(document, { childList: true, subtree: true });
  });
  const report = page.waitForEvent("console", (message) => message.text().includes('"focused"'));
  await page.reload();
  const { focused, ring, top } = JSON.parse((await report).text());
  assert.deepEqual([focused, ring], ["", "none"]);
  assert.ok(top > 0 && top < PHONE.height / 2, `the verdict is at ${top}`);
});

describe("the drill, seen from another tab", () => {
  test("the bar says what the drill waits for, then its verdict, and leads back to it (FR-25)", async (t) => {
    const page = await openPage(t);
    const chip = page.locator("#bar-verdict");
    await openTab(page, "Assistant");
    assert.equal(await chip.isVisible(), false, "there is nothing to say before the first drill");

    await openTab(page, "Drill");
    await page.click("#run");
    await openTab(page, "Assistant");
    assert.equal(await chip.textContent(), "Drill: waiting for your approval");
    await chip.click();
    await page.click("#ask"); // Waits for the drill's tab.
    await page.locator("#so-far").waitFor();
    await page.click("#ask");
    await page.locator("#verdict").waitFor();
    assert.equal(await chip.isVisible(), false, "the verdict itself is on this tab");

    await openTab(page, "Assistant");
    assert.equal(await chip.textContent(), "Works for you? No");
    await chip.click();
    await page.locator("#verdict-title").waitFor();
    assert.deepEqual(await views(page), ["Drill"]);
    const { y } = await page.locator("#verdict-title").boundingBox();
    assert.ok(y > 64 && y < DESK.height / 2, `the verdict is at ${y}`);
  });
});

describe("the side bar", () => {
  test("runs from top to bottom at the left edge with the name, the tabs and the tools, and the bar starts beside it", async (t) => {
    for (const viewport of [DESK, { width: 1920, height: 1080 }]) {
      const page = await openPage(t, { viewport });
      const [side, bar] = await Promise.all([".side", ".bar"].map((part) => page.locator(part).boundingBox()));
      assert.deepEqual([side.x, side.y, side.height], [0, 0, viewport.height]);
      assert.deepEqual([bar.x, bar.y, bar.x + bar.width], [side.width, 0, viewport.width]);
      const inside = await page.locator(".side :is(a, button)").allTextContents();
      assert.deepEqual(inside, ["Fallback", ...TABS, ...TOOLS, "Collapse the side bar"]);
      const [logo, name] = await Promise.all(
        [".brand img", ".brand .label"].map((part) => page.locator(part).boundingBox()),
      );
      const centre = (logo.x + name.x + name.width) / 2;
      assert.ok(Math.abs(centre - side.width / 2) < 2, `the logo and the name are centred on ${centre}`);
      assert.ok(side.width <= 256, `it takes ${side.width} px`);
    }
  });

  test("closes to icons that keep their names, and stays closed after a reload", async (t) => {
    const page = await openPage(t);
    const open = await width(page, ".side");
    await page.click("#collapse");
    await page.waitForFunction(() => document.querySelector(".side").offsetWidth === 74);
    assert.ok(open > 200);
    assert.ok((await width(page, "#panel")) > DESK.width - 74 - 60, "the page didn't get the room");
    assert.equal(
      await page.getByRole("button", { name: "Expand the side bar" }).getAttribute("title"),
      "Expand the side bar",
    );
    for (const name of [...TABS, ...TOOLS]) {
      assert.equal(await page.locator(".side").getByText(name, { exact: true }).count(), 1);
      assert.equal(await page.locator(`.side [title="${name}"]`).count(), 1, `${name} has no tooltip`);
    }

    await page.reload({ waitUntil: "commit" });
    await page.locator(".side").waitFor();
    assert.equal(await width(page, ".side"), 74, "it opened again while the page was loading");
    await page.click("#collapse");
    await page.waitForFunction((full) => document.querySelector(".side").offsetWidth === Math.round(full), open);
  });

  test("on a phone it is a row of tabs at the bottom, and the window never scrolls", async (t) => {
    const page = await openPage(t, { viewport: PHONE });
    await runDrill(page);
    const { y, height } = await page.locator(".side").boundingBox();
    assert.ok(y > PHONE.height * 0.85 && y + height <= PHONE.height, `it is at ${y}`);
    assert.equal(await page.locator("#collapse").isVisible(), false);
    assert.equal(await page.evaluate(() => scrollY + document.documentElement.scrollHeight - innerHeight), 0);
    for (const target of await page.locator(".side a:visible, .bar :is(a, button):visible").all()) {
      const box = await target.boundingBox();
      assert.ok(box.height >= 24 && box.width >= 24, "too small to tap (WCAG 2.5.8)");
    }
  });
});

describe("odd sizes", () => {
  test("zoomed in to 400%, the verdict's first line is on screen", async (t) => {
    const page = await openPage(t, { viewport: { width: 320, height: 256 } });
    await runDrill(page);
    const { y } = await page.locator("#verdict-title").boundingBox();
    const line = Number.parseFloat(await style(page, "#verdict-title", "lineHeight"));
    const panel = await page.locator("#panel").boundingBox();
    assert.ok(y >= panel.y && y + line <= panel.y + panel.height, `the headline is at ${y}`);
  });

  for (const [width, height] of [
    [1366, 900],
    [1366, 940],
    [1920, 950],
  ]) {
    test(`half-way down a ${width} x ${height} page, everything in the set-up can be reached`, async (t) => {
      const page = await openPage(t, { viewport: { width, height } });
      await page.selectOption("[name=backup]", { label: "Another supplier…" });
      await page.fill("#backup-address", `https://a-supplier-with-a-rather-long-name.${"very-".repeat(8)}long.example`);
      await page.click("#run");
      await page.click("#ask"); // The supplier with the long address never answers, so nobody else is asked.
      await page.locator("#verdict").waitFor();
      const unreachable = await page.evaluate(() => {
        const panel = document.querySelector(".panel");
        const controls = [...document.querySelectorAll(".setup :is(button, input, select)")];
        return controls
          .filter((control) => /** @type {any} */ (control).checkVisibility())
          .filter((control) => {
            panel.scrollTop = panel.scrollHeight / 2;
            control.scrollIntoView({ block: "nearest" });
            const { x, y, width, height } = control.getBoundingClientRect();
            return !control.contains(document.elementFromPoint(x + width / 2, y + height / 2));
          })
          .map((control) => control.id || control.textContent);
      });
      assert.deepEqual(unreachable, []);
    });
  }

  test("on an upright tablet, the verdict never slides over the set-up", async (t) => {
    const page = await openPage(t, { viewport: { width: 820, height: 1180 } });
    await runDrill(page);
    await page.locator("#panel").evaluate((panel) => {
      panel.scrollTop = 500;
    });
    const setup = await page.locator("#setup").boundingBox();
    const verdict = await page.locator("#verdict").boundingBox();
    assert.ok(setup.y + setup.height <= verdict.y, "they overlap");
  });
});

describe("the look", () => {
  test("nothing in the challenge panel touches what is above it", async (t) => {
    const page = await openPage(t);
    await runDrill(page);
    const gaps = await page.locator("#challenge, #challenge-form").evaluateAll((boxes) =>
      boxes.flatMap((box) => {
        const rows = [...box.children].map((row) => row.getBoundingClientRect()).filter(({ height }) => height > 1);
        const isBeside = (row, before) => row.left >= before.right;
        return rows
          .slice(1)
          .flatMap((row, index) => (isBeside(row, rows[index]) ? [] : [Math.round(row.top - rows[index].bottom)]));
      }),
    );
    assert.ok(gaps.length >= 3 && Math.min(...gaps) >= 12, `the gaps are ${gaps} px`);
  });

  test("the bar stays put, and is only slightly see-through and blurred", async (t) => {
    const page = await openPage(t);
    const before = await page.locator(".bar").boundingBox();
    await page.locator("#panel").evaluate((panel) => {
      panel.scrollTop = 300;
    });
    assert.deepEqual(await page.locator(".bar").boundingBox(), before);
    assert.match(await style(page, ".bar", "backdropFilter"), /^blur\(10px\)$/);
    const [, opacity] = (await style(page, ".bar", "backgroundColor")).match(/([\d.]+)\)$/);
    assert.ok(Number(opacity) > 0.75 && Number(opacity) < 0.95, `it is ${opacity} solid`);
  });

  for (const [theme, paper, ink] of [
    ["light", WHITE, BLACK],
    ["dark", BLACK, WHITE],
  ]) {
    test(`${theme}: a plain page, with every icon in the opposite colour`, async (t) => {
      const page = await openPage(t, { colorScheme: theme });
      assert.equal(await style(page, "body", "backgroundColor"), paper);
      const icons = await page
        .locator(":is(.side, .bar) .tm-icon")
        .evaluateAll((all) => all.map((icon) => getComputedStyle(icon).stroke));
      assert.equal(icons.length, 11);
      assert.deepEqual([...new Set(icons)], [ink]);
      assert.ok(await page.locator(".brand img").evaluate((image) => image.complete && image.naturalWidth > 0));
    });
  }
});
