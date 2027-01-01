// What a first-time visitor sees and presses: the link behind both suppliers as a picture, one main button at each
// step, and no step that undoes itself.

import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { createRandom, createWorld, hasSite, hopefulAnswer } from "../../cases/random-world.js";
import { runDrill as runCase } from "../../cases/run-drill.js";
import { CLOUD_X, FACTS, FIRST_BACKUP, MAIN, SECOND_BACKUP, TELECOM_T } from "../../cases/sample-world.js";
import { answerDrill } from "../../kit/answer-drill.js";
import { NAMES } from "../../scripts/hosts.js";
import { chainIn } from "../../sites/fallback/chain.js";
import { explain } from "../../sites/fallback/words.js";
import { openPage, runDrill } from "../support/page.js";
import { editJson, launchBrowser, startSites } from "../support/sites.js";

const question = {
  drill: "d1",
  failure: CLOUD_X.host,
  failure_name: CLOUD_X.name,
  lasts_minutes: 240,
  accept_minutes: 60,
  today: "2026-12-25",
};
/** The ready-made drill, with what `change` does to each company's answer. */
function drillWith(backup = FIRST_BACKUP, change = (answer) => answer) {
  const setup = { question, main: MAIN, backup };
  const { answers, result } = runCase(setup, (host) => change(answerDrill(FACTS[host], question), host));
  return { ...setup, answers, result, names: { [TELECOM_T.host]: TELECOM_T.name }, readings: {} };
}

describe("T9.81 the company behind both suppliers is shown as a picture", () => {
  test("from their own answers: what fails, who goes down with it, and both suppliers", () => {
    assert.deepEqual(chainIn(drillWith()), {
      failed: CLOUD_X.host,
      between: TELECOM_T.host,
      main: MAIN,
      backup: FIRST_BACKUP,
    });
  });
  test("not for a backup that stays up", () => assert.equal(chainIn(drillWith(SECOND_BACKUP)), null));
  test("not when that company doesn't say that it needs the one that fails", () => {
    const silent = (answer, host) => (host === TELECOM_T.host ? { ...answer, needs: [] } : answer);
    assert.equal(chainIn(drillWith(FIRST_BACKUP, silent)), null);
  });
  test("not when one of them has another company to switch to", () => {
    const other = { host: "other.example", name: "Other Telecom" };
    const change = (answer, host) =>
      host === MAIN
        ? {
            ...answer,
            needs: answer.needs.map((group) => ({ ...group, any_of: [...group.any_of, other], switch_minutes: 5 })),
          }
        : answer;
    const answerOfOther = (answer, host) =>
      host === other.host
        ? {
            ...drillWith().answers[FIRST_BACKUP],
            question: { drill: "d1", failure: CLOUD_X.host, lasts_minutes: 240 },
            needs: [],
          }
        : change(answer, host);
    const setup = { question, main: MAIN, backup: FIRST_BACKUP };
    const { answers, result } = runCase(setup, (host) =>
      answerOfOther(FACTS[host] ? answerDrill(FACTS[host], question) : undefined, host),
    );
    assert.equal(chainIn({ ...setup, answers, result, names: {}, readings: {} }), null);
  });
  test("not when it is only the visitor who says so", () => {
    const drill = drillWith();
    drill.answers = { ...drill.answers, [TELECOM_T.host]: { ...drill.answers[TELECOM_T.host], from: "user" } };
    assert.equal(chainIn(drill), null);
  });
  test("in 5,000 random drills, only under a No, and only with companies that really go down", () => {
    const random = createRandom(81);
    let shown = 0;
    for (let i = 0; i < 5000; i++) {
      const world = createWorld(random, { lasts: [30, 240, 1440], accepts: [15, 60, 240] });
      const { answers, result } = runCase(world.setup, (host) =>
        hasSite(host) ? hopefulAnswer(host, world, random) : { missing: "no answer" },
      );
      const finished = { ...world.setup, answers, names: {}, readings: {}, result };
      const chain = chainIn(finished);
      if (!chain) continue;
      shown += 1;
      assert.equal(explain(finished).label, "No");
      const { answer, back_after_minutes } = answers[chain.between];
      assert.ok(
        answer === "stops" || back_after_minutes > world.setup.question.accept_minutes,
        JSON.stringify(finished),
      );
    }
    assert.ok(shown >= 10, `only ${shown}`);
  });
});

test("T9.81 the sentence under the No says that the company behind it relies on the one that fails", () => {
  const { causes, because } = explain(drillWith());
  assert.match(
    causes[0].text,
    /, but Tolverne Telecom, which it needs, relies on Cloud X and says it will be down for 4 h 10 min\.$/,
  );
  assert.match(because[0], /^(?!So ).+ answer doesn't add up\.$/);
});

describe("on the page", () => {
  let sites;
  let browser;
  before(async () => {
    [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });
  async function visit(t, viewport = { width: 1366, height: 768 }, on = sites) {
    const page = await openPage(browser, on.url("fallback"), { viewport });
    t.after(() => page.context().close());
    return page;
  }
  const isMain = (page, selector) =>
    page.locator(selector).evaluate((button) => button.matches(".tm-button:not(.tm-button-quiet)"));

  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 390, height: 844 },
    { width: 320, height: 640 },
  ]) {
    test(`T9.81 the picture fits at ${viewport.width}, and a screen reader hears it as one sentence`, async (t) => {
      const page = await visit(t, viewport);
      await runDrill(page);
      const picture = page.locator("#verdict .chain");
      assert.equal(
        await picture.getAttribute("aria-label"),
        "Cloud X fails. Tolverne Telecom needs it, and will be down for 4 h 10 min. Mottlecode and Brindletext both need Tolverne Telecom.",
      );
      const text = await picture.innerText();
      for (const part of ["Cloud X", "Tolverne Telecom", "Mottlecode", "Brindletext", "Says it keeps working"]) {
        assert.ok(text.includes(part), part);
      }
      const [inner, outer] = await picture.evaluate((element) => {
        const boxes = [...element.querySelectorAll("*")].map((part) => part.getBoundingClientRect());
        const { left, right } = element.closest("#verdict").getBoundingClientRect();
        return [
          [Math.min(...boxes.map((box) => box.left)), Math.max(...boxes.map((box) => box.right))],
          [left, right],
        ];
      });
      assert.ok(inner[0] >= outer[0] && inner[1] <= outer[1], `${inner} is outside ${outer}`);
      assert.match(await page.innerText("#needs"), /Tolverne Telecom[\s\S]*It needs Cloud X, the company that fails/);
      await runDrill(page, "#try-another");
      assert.equal(await page.locator(".chain").count(), 0, "nothing goes down behind this backup");
    });
  }

  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 390, height: 844 },
  ]) {
    test(`T9.82 a double-click on "Ask 2 companies" at ${viewport.width} doesn't cancel the drill`, async (t) => {
      const page = await visit(t, viewport);
      await page.click("#run");
      await page.locator("#card").waitFor();
      await page.dblclick("#ask", { delay: 30 });
      await page.waitForFunction(() => document.querySelector("#card input[value^=telecom], #waiting-title"));
      assert.equal(await page.locator("#waiting-title").count(), 0, "the second click cancelled the drill");
    });
  }
  test("T9.82 it can still be cancelled a moment later", async (t) => {
    const slow = await startSites({
      changes: { "backup-one": (folder) => editJson(join(folder, "agent-manifest.json"), (manifest) => manifest) },
    });
    t.after(() => slow.close());
    const page = await visit(t, undefined, slow);
    await page.route(`${slow.url("backup-one")}/agent-manifest.json`, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      await route.continue().catch(() => {});
    });
    await page.click("#run");
    await page.click("#ask");
    await page.click("#cancel");
    await page.locator("#waiting-title").waitFor();
  });

  test("T9.83 under a No, trying another backup is the main button. Under the next verdict, our agents are", async (t) => {
    const page = await visit(t);
    await runDrill(page);
    await page.locator("#start-challenge:enabled").waitFor();
    assert.equal(await isMain(page, "#try-another"), true);
    assert.equal(await isMain(page, "#start-challenge"), false);
    assert.match(await page.innerText("#challenge"), /This backup already fails this drill/);

    await runDrill(page, "#try-another");
    assert.equal(await isMain(page, "#check-needs"), true);
    assert.equal(await isMain(page, "#start-challenge"), true);
    assert.equal(await page.locator("#verdict .tm-button:not(.tm-button-quiet)").count(), 1);
    assert.doesNotMatch(await page.innerText("#challenge"), /already fails/);
    assert.equal(await page.locator(".example").first().innerText(), "We must be switched on within an hour");
    await page.click("#check-needs");
    assert.equal(new URL(page.url()).hash, "#challenge");
  });

  test("T9.84 before a drill with the visitor's own suppliers, it says what they will get", async (t) => {
    const page = await visit(t);
    assert.equal(await page.locator("#own-note").isVisible(), false);
    await page.click("#use-own");
    assert.match(await page.innerText("#own-note"), /No real company we know of answers drills yet/);
    await page.selectOption("[name=main]", sites.host("main-supplier"));
    await page.selectOption("[name=backup]", sites.host("backup-one"));
    assert.equal(await page.locator("#own-note").isVisible(), false, NAMES["backup-one"]);
  });
});
