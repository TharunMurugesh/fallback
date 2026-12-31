// What a visitor sees when the free model has nothing left for today.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { challenge, headline, newest, openPage, runDrill, runSecondBackup } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

let browser;
before(async () => {
  browser = await launchBrowser();
});
after(() => browser?.close());

/** Sites whose free model runs out at the first call that `when` picks. The proxy then waits before it tries again. */
async function openWhen(t, when) {
  const change = (normal, input) => {
    if (when(input)) throw new Error("3036: You have used up your daily free allocation of 10,000 neurons.");
    return normal;
  };
  const sites = await startSites({ ai: scriptedModel({ change }) });
  t.after(() => sites.close());
  const page = await openPage(browser, sites.url("fallback"));
  t.after(() => page.context().close());
  return { sites, page, problem: page.locator("#challenge-problem") };
}

describe("T5.4 when the free allowance is used up", () => {
  test("before anyone is asked: the reason, no promised time, and two ways on", async (t) => {
    const { sites, page, problem } = await openWhen(t, () => true);
    await runSecondBackup(page, sites);
    await page.click("#start-challenge");
    await problem.waitFor();
    const text = await problem.textContent();
    assert.match(text, /The free AI is used up for everyone right now\./);
    assert.doesNotMatch(text, /\d:\d\d|within a day/);
    assert.match(text, /Use your own AI key/);
    assert.match(text, /Ask .+ how much a new standby customer can use on the first day/);
    assert.equal(await newest(page), null);
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");

    await problem.getByRole("link", { name: "Use your own AI key" }).click();
    await page.locator("#ns-key").waitFor();
  });

  test("in the middle: the company gets no words that aren't its own, and the challenge stops", async (t) => {
    const { sites, page } = await openWhen(t, (input) => !input.tools);
    await runSecondBackup(page, sites); // The backup's own agent.
    const { outcome } = await challenge(page, [true]);
    assert.equal(outcome.stopped, "allowance");
    const doubt = page.locator(".doubt").first();
    assert.equal(await doubt.locator(".said").count(), 0);
    assert.match(await doubt.textContent(), /No reply\./);
    assert.match(await doubt.textContent(), /The free AI is used up for everyone right now/);
    assert.match(await doubt.textContent(), /Use your own AI key/);
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word", "no reply, so no doubt");
  });

  test("a drill still works", async (t) => {
    const { page } = await openWhen(t, () => true);
    await page.locator("#run:enabled").waitFor();
    await runDrill(page);
    assert.equal(await headline(page), "Don't count on it if Cloud X fails");
  });
});
