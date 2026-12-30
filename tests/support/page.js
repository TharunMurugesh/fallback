// What a visitor does on the page, for the browser tests of the challenge and for scripts/live.js.

import assert from "node:assert/strict";

/**
 * A new visitor, with nothing saved.
 * @param {(page: import("playwright").Page) => Promise<any>} [prepare] Runs before the page opens.
 */
export async function openPage(browser, url, options = {}, prepare = undefined) {
  const context = await browser.newContext(options);
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  await prepare?.(page);
  await page.goto(url);
  await page.locator("#run:enabled").waitFor({ state: "attached" });
  return page;
}

/** Approves every card until there is a verdict. */
export async function runDrill(page, start = "#run") {
  await page.click(start);
  await page.locator("#card").waitFor();
  await approveCards(page);
}

/** Shows where each answer came from and when, which is folded until somebody wants it. */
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

/** A card can be answered without scrolling: its title and its button are between the bar and the edge of the page. */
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

/**
 * The ready-made drill with the second backup, whose verdict is "Backup holds".
 * @param {{ alsoAsk?: boolean }} [options] Whether a challenge also asks about the failed company, as it does for
 *   a visitor who leaves the box ticked. Most tests count the needs in a note, so for them it is off.
 */
export async function runSecondBackup(page, { host }, { alsoAsk = false } = {}) {
  await page.locator("#run:enabled").waitFor(); // Its tab can still be opening.
  if (!(await page.locator("#fields").isVisible())) await page.click("#change");
  await page.selectOption("[name=backup]", host("backup-two"));
  await runDrill(page);
  await page.locator("#start-challenge:enabled").waitFor();
  await page.setChecked("#also-ask", alsoAsk);
}

/** Answers each card in turn, then waits for the challenge to end. */
export async function challenge(page, decisions, { onCard = () => {} } = {}) {
  await page.click("#start-challenge");
  const cards = [];
  for (const approve of decisions) {
    await page.locator("#challenge-card").waitFor();
    const [host, question] = [await page.textContent("#challenge-card .host"), await page.textContent("#ask-question")];
    // The next card can come at once, so this waits for the one it answers to go.
    const card = await page.locator("#challenge-card").elementHandle();
    cards.push({ host, question, title: await page.textContent("#ask-title") });
    onCard({ host, question });
    await page.click(approve ? "#ask-yes" : "#ask-no");
    await card.waitForElementState("hidden");
  }
  await page.locator("#challenge-form").waitFor();
  return { cards, outcome: await newest(page) };
}

/** Starts a challenge and says yes to whatever it asks. For a real model, which decides how many cards there are. */
export async function approveEveryCard(page) {
  await page.click("#start-challenge");
  for (;;) {
    await page.locator("#ask-yes, #challenge-form").first().waitFor();
    // The form is hidden for as long as a challenge runs. A time limit on the card would end this early on a slow computer.
    if (await page.locator("#challenge-form").isVisible()) return;
    const card = await page.locator("#challenge-card").elementHandle();
    await page.click("#ask-yes");
    await card.waitForElementState("hidden");
  }
}

/**
 * A file of one of the sites, as the browser gets it. The browser knows where "backup-two.localhost" is. Anything
 * else would ask the operating system, which may say an address that the test server doesn't listen on.
 */
export async function fileAt(page, url) {
  const tab = await page.context().newPage();
  try {
    return await (await tab.goto(url)).text();
  } finally {
    await tab.close();
  }
}

/** What the page keeps in this tab, as it would bring it back after a sign-in. */
export const saved = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("fallback-drill")));

/** The newest challenge that the page keeps, or null. */
export const newest = async (page) => (await saved(page))?.entries[0] ?? null;

/** What the page answers to "Will this backup work for you?", or null while it has no label. */
export async function labelOn(page) {
  const label = page.locator("#verdict .answer strong");
  return (await label.count()) === 0 ? null : label.textContent();
}

/** Whether the backup stays up, with the line under it, which a visitor reads as one headline. */
export async function headline(page) {
  const lines = await page.locator("#verdict-title, #verdict-title + p.tm-title").allTextContents();
  return lines.join(". ");
}
