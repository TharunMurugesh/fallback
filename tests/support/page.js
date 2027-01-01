import assert from "node:assert/strict";

/** @param {(page: import("playwright").Page) => Promise<any>} [prepare] */
export async function openPage(browser, url, options = {}, prepare = undefined) {
  const context = await browser.newContext(options);
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  await prepare?.(page);
  await page.goto(url);
  await page.locator("#run:enabled").waitFor({ state: "attached" });
  return page;
}

export async function runDrill(page, start = "#run") {
  await page.click(start);
  await page.locator("#card").waitFor();
  await approveCards(page);
}

export const openSources = (page) =>
  page.locator("#evidence .source").evaluateAll((all) => {
    for (const details of all) details.open = true;
  });

export async function approveCards(page) {
  while (!(await page.locator("#verdict").count())) {
    await page.click("#ask");
    await page.waitForFunction(() => document.querySelector("#verdict, #card"));
  }
}

export async function assertCardInView(page, title, button) {
  const { top, bottom, from, to } = await page.evaluate(
    ([title, button]) => {
      const edge = (selector) => document.querySelector(selector).getBoundingClientRect();
      return {
        top: edge(title).top,
        bottom: edge(button).bottom,
        from: edge(".bar").bottom,
        to: edge("#panel").bottom,
      };
    },
    [title, button],
  );
  assert.ok(top >= from && bottom <= to, `${title} to ${button} is at ${top} to ${bottom}, of ${from} to ${to}`);
}

/** @param {{ alsoAsk?: boolean }} [options] */
export async function runSecondBackup(page, { host }, { alsoAsk = false } = {}) {
  await page.locator("#run:enabled").waitFor();
  if (!(await page.locator("#fields").isVisible())) await page.click("#change");
  await page.selectOption("[name=backup]", host("backup-two"));
  await runDrill(page);
  await page.locator("#start-challenge:enabled").waitFor();
  await page.setChecked("#also-ask", alsoAsk);
}

export async function challenge(page, decisions, { onCard = () => {} } = {}) {
  await page.click("#start-challenge");
  const cards = [];
  for (const approve of decisions) {
    await page.locator("#challenge-card").waitFor();
    const [host, question] = [await page.textContent("#challenge-card .host"), await page.textContent("#ask-question")];
    const card = await page.locator("#challenge-card").elementHandle();
    cards.push({ host, question, title: await page.textContent("#ask-title") });
    onCard({ host, question });
    await page.click(approve ? "#ask-yes" : "#ask-no");
    await card.waitForElementState("hidden");
  }
  await page.locator("#challenge-form").waitFor();
  return { cards, outcome: await newest(page) };
}

export async function approveEveryCard(page) {
  await page.click("#start-challenge");
  for (;;) {
    await page.locator("#ask-yes, #challenge-form").first().waitFor();
    if (await page.locator("#challenge-form").isVisible()) return;
    const card = await page.locator("#challenge-card").elementHandle();
    await page.click("#ask-yes");
    await card.waitForElementState("hidden");
  }
}

export async function fileAt(page, url) {
  const tab = await page.context().newPage();
  try {
    return await (await tab.goto(url)).text();
  } finally {
    await tab.close();
  }
}

export const saved = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("fallback-drill")));

export const newest = async (page) => (await saved(page))?.entries[0] ?? null;

export async function labelOn(page) {
  const label = page.locator("#verdict .answer strong");
  return (await label.count()) === 0 ? null : label.textContent();
}

export async function headline(page) {
  const lines = await page.locator("#verdict-title, #verdict-title + p.tm-title").allTextContents();
  return lines.join(". ");
}
