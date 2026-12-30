// What the visitor already knows about a company that gave no usable answer (FR-58).

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { CLOUD_X, FACTS, FIRST_BACKUP, MAIN, SECOND_BACKUP, TELECOM_U } from "../../cases/sample-world.js";
import { answerDrill } from "../../kit/answer-drill.js";
import { challengeFacts, whoToChallenge } from "../../sites/fallback/challenge-facts.js";
import { knownAnswers } from "../../sites/fallback/core/reading.js";
import { Drill } from "../../sites/fallback/drill.js";
import { load, save } from "../../sites/fallback/saved.js";
import { explain } from "../../sites/fallback/words.js";
import { headline, openPage, runDrill } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const TODAY = "2026-12-25";
const works = { answer: "works", needs: [TELECOM_U], source: "contract", reviewed_on: "2026-12-01" };

describe("T6.4 a reading in the drill's own state", () => {
  /** Companies answer truthfully, except the ones in `silent`. The log says who was asked. */
  function start(silent, setup = {}) {
    const asked = [];
    let lastId = 0;
    const drill = new Drill({
      ask: async (host, question) => {
        asked.push(host);
        return silent.has(host) ? { missing: "no answer" } : answerDrill(FACTS[host], question);
      },
      setup: {
        failure: CLOUD_X.host,
        lasts_minutes: 240,
        accept_minutes: 60,
        main: MAIN,
        backup: SECOND_BACKUP,
        ...setup,
      },
      names: { [CLOUD_X.host]: CLOUD_X.name, [MAIN]: "Main", [FIRST_BACKUP]: "First", [SECOND_BACKUP]: "Second" },
      today: () => TODAY,
      newId: () => `d${++lastId}`,
    });
    const finish = async () => {
      while (drill.state.phase !== "done") await drill.approve(drill.state.card.map(({ host }) => host));
      return drill.state.finished;
    };
    const run = () => {
      drill.start();
      return finish();
    };
    return { drill, asked, finish, run };
  }

  test("fills the gap, asks the companies on it after a card, and marks the result", async () => {
    const { drill, asked, finish, run } = start(new Set([SECOND_BACKUP]));
    const before = await run();
    assert.equal(before.result.verdict, "not_known");
    assert.deepEqual(asked, [MAIN, SECOND_BACKUP]);

    drill.enterReading(SECOND_BACKUP, works);
    assert.equal(drill.state.phase, "card");
    assert.deepEqual(drill.state.card, [
      { host: TELECOM_U.host, name: TELECOM_U.name, neededBy: [MAIN, SECOND_BACKUP] },
    ]);
    const after = await finish();
    assert.equal(after.question.drill, before.question.drill, "it is still the same drill");
    assert.notEqual(after.number, before.number, "a doubt about the old verdict would move to the new one");
    assert.deepEqual([after.result.verdict, after.result.readings_used], ["holds", [SECOND_BACKUP]]);
    assert.deepEqual(asked, [MAIN, SECOND_BACKUP, TELECOM_U.host], "the silent company was asked again");
    assert.deepEqual(
      after.answers[SECOND_BACKUP],
      { missing: "no answer" },
      "the reading replaced what really happened",
    );

    const words = explain(after);
    assert.equal(words.headline, "On your own reading, it would stay up if Cloud X fails");
    assert.ok(words.because[0].startsWith("Second keeps working by your reading"));
    assert.ok(
      words.notes.some((note) =>
        note.includes("on what you entered about Second. The list of companies came from you"),
      ),
    );
    assert.ok(words.askNext.includes("Ask Second to confirm what you entered."));
  });

  test("the same question asked again keeps the reading, and a real answer beats it", async () => {
    const silent = new Set([SECOND_BACKUP]);
    const { drill, asked, finish, run } = start(silent);
    await run();
    drill.enterReading(SECOND_BACKUP, { ...works, answer: "stops" });
    await finish();
    assert.equal(explain(drill.state.finished).headline, "On your own reading, it would go down too if Cloud X fails");

    asked.length = 0;
    await run();
    assert.ok(asked.includes(SECOND_BACKUP), "a company with a reading was never asked for itself");
    assert.deepEqual(drill.state.finished.result.readings_used, [SECOND_BACKUP]);

    silent.clear();
    await run();
    assert.equal(explain(drill.state.finished).headline, "Stays up if Cloud X fails, on Second's word");
    assert.deepEqual(drill.state.finished.result.readings_used, []);
  });

  test("another failure or length keeps the list, its source and its date, and drops the outcome", async () => {
    const { drill, finish, run } = start(new Set([SECOND_BACKUP]));
    await run();
    drill.enterReading(SECOND_BACKUP, works);
    await finish();
    drill.change({ lasts_minutes: 1440 });
    await run();
    assert.equal(drill.state.finished.result.verdict, "not_known");
    const { answer: _, ...list } = works;
    assert.deepEqual(drill.state.finished.readings, { [SECOND_BACKUP]: list });
    assert.deepEqual(knownAnswers(drill.state.finished)[SECOND_BACKUP], { missing: "no answer" });
  });

  test("it is refused for a company that answered, that nobody asked about, or that fails", async () => {
    const { drill, run } = start(new Set());
    const { number } = await run();
    for (const host of [SECOND_BACKUP, "stranger.example", CLOUD_X.host]) drill.enterReading(host, works);
    assert.equal(drill.state.finished.number, number);
    assert.equal(drill.state.phase, "done");
  });

  test("removing it brings the gap back, and the verdict beside it stays for comparison", async () => {
    const { drill, finish, run } = start(new Set([SECOND_BACKUP]), { backup: FIRST_BACKUP });
    await run();
    drill.change({ backup: SECOND_BACKUP });
    await run();
    drill.enterReading(SECOND_BACKUP, works);
    await finish();
    assert.equal(drill.state.earlier.backup, FIRST_BACKUP);
    drill.removeReading(SECOND_BACKUP);
    assert.equal(drill.state.finished.result.verdict, "not_known");
    assert.equal(drill.state.earlier.backup, FIRST_BACKUP);
  });

  test("one that is over a year old, or lists itself, counts for nothing", async () => {
    const { finished } = await (async () => {
      const { drill, run } = start(new Set([SECOND_BACKUP]));
      await run();
      return drill.state;
    })();
    for (const bad of [
      { ...works, reviewed_on: "2025-01-01" },
      { ...works, reviewed_on: "2027-06-01" },
      { ...works, needs: [{ host: SECOND_BACKUP, name: "Itself" }] },
      { ...works, answer: "recovers" },
    ]) {
      const drill = { ...finished, readings: { [SECOND_BACKUP]: bad } };
      assert.deepEqual(knownAnswers(drill)[SECOND_BACKUP], { missing: "no answer" });
    }
  });

  test("a challenge never tells another company's agent about it", async () => {
    // Everything the challenger reads can end up in a question to a supplier.
    const { drill, finish, run } = start(new Set([MAIN]));
    await run();
    drill.enterReading(MAIN, { ...works, answer: "stops", needs: [{ host: "secret.example", name: "Secret Ltd" }] });
    await finish();
    const finished = {
      ...drill.state.finished,
      networks: { [SECOND_BACKUP]: { name: "a" }, [MAIN]: { name: "b" } },
      userNote: "",
    };
    const companies = whoToChallenge(finished);
    assert.equal(companies.supplier.host, SECOND_BACKUP);
    assert.equal(whoToChallenge(finished, MAIN).supplier.host, SECOND_BACKUP, "a silent company was challenged");
    const running = JSON.stringify(challengeFacts(finished, companies, true));
    assert.doesNotMatch(running, /Secret|secret|reading|stops/);
    const idle = challengeFacts(finished, null, false);
    assert.equal(idle.main_supplier.on_the_users_own_reading, "stops");
  });

  test("it is kept in the tab, checked when it comes back, and refused when it was changed", async () => {
    const { drill, finish, run } = start(new Set([SECOND_BACKUP]));
    await run();
    drill.enterReading(SECOND_BACKUP, works);
    const finished = await finish();
    let kept = null;
    const storage = {
      getItem: () => kept,
      setItem: (_, text) => {
        kept = text;
      },
    };
    save(storage, { finished, earlier: null, known: {}, note: "", alsoAsk: true, entries: [] });
    const recheck = async (answer) => answer;
    assert.deepEqual((await load(storage, recheck)).finished.readings, { [SECOND_BACKUP]: works });

    const good = JSON.parse(kept);
    for (const change of [
      (reading) => ({ ...reading, answer: "holds" }),
      (reading) => ({ ...reading, needs: [{ host: "10.0.0.1", name: "x" }] }),
      (reading) => ({ ...reading, source: "a friend" }),
      () => null,
    ]) {
      const changed = structuredClone(good);
      changed.finished.readings[SECOND_BACKUP] = change(works);
      kept = JSON.stringify(changed);
      assert.equal(await load(storage, recheck), null);
    }
  });
});

describe("T6.4 the form on the page", { concurrency: 3 }, () => {
  let sites;
  let browser;
  before(async () => {
    [sites, browser] = await Promise.all([
      startSites({ handlers: { ordinary: (_, response) => response.writeHead(200).end("A shop") } }),
      launchBrowser(),
    ]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });

  /** A finished drill whose backup is a site that doesn't answer drills. */
  async function withAGap(t, options = { viewport: { width: 1366, height: 900 } }) {
    const page = await openPage(browser, sites.url("fallback"), options);
    t.after(() => page.context().close());
    const bodies = [];
    page.on("request", (request) => bodies.push(`${request.url()} ${request.postData() ?? ""}`));
    if (!(await page.isVisible("#fields"))) await page.click("#change");
    await page.selectOption("[name=backup]", { label: "Another supplier…" });
    await page.fill("#backup-address", sites.url("ordinary"));
    await runDrill(page);
    return { page, bodies };
  }

  test("a visitor fills the gap, and nothing they type leaves the browser", async (t) => {
    const { page, bodies } = await withAGap(t);
    assert.equal(await headline(page), "Not known");
    await page.click("#fill-gap");
    await page.check("#reading [value=works]");
    await page.click("#add-company");
    await page.locator(".own-companies input").first().fill("Hush Telecom");
    await page.locator(".own-companies input").last().fill("hush.example");
    await page.selectOption("#reading-source", "call");
    await page.fill("#reading-date", await page.getAttribute("#reading-date", "max"));
    const from = bodies.length;
    await page.click("#save-reading");

    // The company on it is asked only after its own card, and the visitor says no.
    await page.locator("#card").waitFor();
    assert.match(await page.innerText("#card"), /Hush Telecom[\s\S]*hush\.example/);
    await page.locator("#card input").uncheck();
    await page.click("#ask");
    await page.locator("#verdict").waitFor();
    assert.match(await headline(page), /^On your own reading, still not known/);

    // Its card's answer is a gap too, so that one can be filled as well.
    await page.click("#fill-gap");
    await page.check("#reading [value=works]");
    await page.fill("#reading-date", await page.getAttribute("#reading-date", "max"));
    await page.click("#save-reading");
    await page.locator("#verdict-title", { hasText: "would stay up" }).waitFor();
    assert.equal(await headline(page), "On your own reading, it would stay up if Cloud X fails");
    assert.equal(await page.evaluate(() => document.activeElement.id), "verdict-title");
    assert.match(
      await page.innerText("#evidence"),
      /This site doesn't answer drills yet[\s\S]*You entered\s+Keeps working/,
    );

    const toOthers = bodies.slice(from).filter((body) => !body.startsWith(sites.url("fallback")));
    assert.deepEqual(toOthers, [], "a site was contacted");
    for (const body of bodies) assert.doesNotMatch(body, /hush/i);

    await page.reload();
    await page.locator("#verdict").waitFor();
    assert.equal(await headline(page), "On your own reading, it would stay up if Cloud X fails");
    await page.click("#start-again");
    assert.equal(await page.evaluate(() => sessionStorage.getItem("fallback-drill")), null);
  });

  test("each mistake is named and gets the focus, and the form can be changed or emptied later", async (t) => {
    const { page } = await withAGap(t);
    await page.click("#fill-gap");
    const send = async () => {
      await page.click("#save-reading");
      return [await page.textContent("#reading-error"), await page.evaluate(() => document.activeElement.id)];
    };
    assert.match((await send())[0], /^Say what happens to/);
    await page.check("#reading [value=recovers]");
    assert.equal(await page.textContent("#reading-error"), "", "the message stays after the mistake is gone");
    assert.deepEqual(await send(), ["Type how long it takes until it is back, as a number.", "reading-time"]);
    await page.fill("#reading-time", "1.5");
    await page.selectOption("#reading-unit", "hours");
    await page.click("#add-company");
    await page.locator(".own-companies input").first().fill("Us");
    await page.locator(".own-companies input").last().fill(sites.host("ordinary"));
    assert.match((await send())[0], /can't need itself/);
    await page.locator(".own-companies button").click();
    await page.locator("#reading .choice", { hasText: "Cloud X" }).click();
    assert.deepEqual(await send(), ["Choose the date of the contract, call or page.", "reading-date"]);
    await page.fill("#reading-date", "2024-01-01");
    assert.match((await send())[0], /over a year ago/);
    await page.fill("#reading-date", await page.getAttribute("#reading-date", "max"));
    await page.click("#save-reading");
    await page.locator("#verdict-title", { hasText: "On your own reading" }).waitFor();
    assert.match(await page.innerText("#evidence"), /You entered\s+Back after 1 h 30 min/);

    await page.locator("#evidence button", { hasText: "Change what you entered" }).click();
    assert.equal(await page.isChecked("#reading [value=recovers]"), true);
    assert.equal(await page.inputValue("#reading-time"), "90");
    await page.click("#remove-reading");
    await page.locator("#verdict-title", { hasText: /^Not known$/ }).waitFor();
  });

  test("on a small phone its title and buttons stay in view, and nothing scrolls sideways", async (t) => {
    const { page } = await withAGap(t, { viewport: { width: 320, height: 640 } });
    const extra = () =>
      page.evaluate(() =>
        [document.querySelector("#panel"), document.querySelector("dialog")]
          .filter(Boolean)
          .map((box) => box.scrollWidth - box.clientWidth),
      );
    assert.deepEqual(await extra(), [0]);
    await page.click("#fill-gap");
    await page.check("#reading [value=recovers]");
    await page.click("#add-company");
    assert.deepEqual(await extra(), [0, 0]);
    for (const id of ["#reading-title", "#save-reading"]) {
      const { y, height } = await page.locator(id).boundingBox();
      assert.ok(y >= 0 && y + height <= 640, `${id} is at ${y}`);
    }
  });
});
