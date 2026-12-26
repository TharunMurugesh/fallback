// A visitor types a worry, the assistant suggests a drill, and only the visitor's click runs it.

import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { NAMES } from "../../scripts/hosts.js";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { LENGTHS } from "../../sites/fallback/first-drill.js";
import { readProposal, UNCHANGED } from "../../sites/fallback/proposal.js";
import { approveCards, headline, openPage, runDrill, runSecondBackup } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const CLOUD_X = NAMES["cloud-x"];
const TELECOM = NAMES["telecom-u"];

const NOTHING_SAID = { company_that_fails: UNCHANGED, main_supplier: UNCHANGED, backup_supplier: UNCHANGED };

describe("T6.7 what the assistant asked for is checked by code", () => {
  const choices = {
    failures: [
      { host: "cloud-x.example", name: "Cloud X", alsoCalled: ["cloud provider"] },
      { host: "telecom.example", name: "A Telecom" },
    ],
    suppliers: [
      { host: "one.example", name: "One" },
      { host: "two.example", name: "Two" },
    ],
    lengths: LENGTHS,
  };
  const read = (request) => readProposal({ ...NOTHING_SAID, ...request }, choices);

  test("only what was said changes, and a name on the list is found whatever its capitals", () => {
    assert.deepEqual(read({}), { change: {}, asked: {} });
    assert.deepEqual(read({ company_that_fails: " cloud x ", backup_supplier: "TWO", lasts_minutes: 1440 }), {
      change: { failure: "cloud-x.example", backup: "two.example", lasts_minutes: 1440 },
      asked: {},
    });
  });

  test("a company is also found by what it stands for", () => {
    for (const company_that_fails of ["cloud provider", "our cloud provider", "The Cloud Provider"])
      assert.deepEqual(read({ company_that_fails }).change, { failure: "cloud-x.example" }, company_that_fails);
  });

  test("the company that fails isn't taken for a supplier as well", () => {
    const name = "A Telecom";
    const { change } = read({ company_that_fails: name, main_supplier: name, backup_supplier: name });
    assert.deepEqual(change, { failure: "telecom.example" });
  });

  test("a company that isn't on the list is never swapped for the closest one", () => {
    for (const company_that_fails of ["Cloud Y", "payment provider", "telecom", "AWS", ""]) {
      const offered = ["Cloud X", "A Telecom"];
      assert.deepEqual(read({ company_that_fails }), { unknown: company_that_fails, isSupplier: false, offered });
    }
    const offered = ["One", "Two"];
    assert.deepEqual(read({ main_supplier: "Three" }), { unknown: "Three", isSupplier: true, offered });
  });

  test("a length that isn't offered becomes the next stricter one, and is remembered for the card", () => {
    const lengths = (lasts_minutes, longest_downtime_user_accepts_minutes) =>
      read({ lasts_minutes, longest_downtime_user_accepts_minutes });
    assert.deepEqual(lengths(120, 90), {
      change: { lasts_minutes: 240, accept_minutes: 60 },
      asked: { lasts_minutes: 120, accept_minutes: 90 },
    });
    // Past either end there is nothing stricter, so the card has to say it.
    assert.deepEqual(lengths(10_080, 5), {
      change: { lasts_minutes: 1440, accept_minutes: 15 },
      asked: { lasts_minutes: 10_080, accept_minutes: 5 },
    });
  });
});

describe("T6.7 a worry typed in the chat becomes a drill that waits for a click", () => {
  let browser;
  let sites;
  let page;
  let changeReply;
  const model = scriptedModel({ change: (...args) => changeReply(...args) });

  before(async () => {
    [sites, browser] = await Promise.all([startSites({ ai: model, callsPerVisitor: 100_000 }), launchBrowser()]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });
  beforeEach(async (t) => {
    changeReply = (reply) => reply;
    page = await openPage(browser, sites.url("fallback"));
    t.after?.(() => page.context().close());
  });

  const contacted = (from) =>
    [...new Set(sites.requests.slice(from).map(({ host }) => host.split(".")[0]))]
      .filter((site) => !["fallback", "proxy"].includes(site))
      .sort();

  async function say(text) {
    await page.click("#tabs a[href='#assistant-section']");
    await page.locator("#assistant-status:empty").waitFor({ state: "attached" });
    const before = await page.locator("#ns-msgs .bot").count();
    await page.fill("#ns-input", text);
    await page.click("#ns-send");
    // The button changes for as long as a turn goes on.
    await page.waitForFunction(
      (count) =>
        document.querySelectorAll("#ns-msgs .bot").length > count &&
        !document.querySelector("#ns-send").classList.contains("ns-send-steering"),
      before,
    );
  }

  /** The model asks for this drill, whatever the visitor typed. Resolves with what the page told it. */
  function asksFor(request) {
    return new Promise((resolve) => {
      changeReply = (normal, input) => {
        const { role, content } = input.messages.at(-1);
        if (role === "user") return { tools: [["website_run_drill", { ...NOTHING_SAID, ...request }]] };
        if (role !== "tool") return normal;
        const receipt = JSON.parse(content);
        resolve(receipt.result ?? receipt);
        return { text: "There is a card for you." };
      };
    });
  }

  test("the card shows how the worry was understood, and nothing happens before the click", async () => {
    const summary = await page.textContent("#summary");
    const from = sites.requests.length;
    await say("What if our cloud provider fails for 24 hours?");

    const drill = await page.textContent("#suggested-drill");
    assert.match(drill, new RegExp(`^${CLOUD_X} fails for 24 hours\\. ${NAMES["main-supplier"]} is the main supplier`));
    assert.deepEqual(await page.locator("#changes li").allTextContents(), [
      "For how long: 24 hours, instead of 4 hours",
    ]);
    assert.equal(await page.evaluate(() => document.activeElement.id), "suggestion-title");
    assert.match(await page.locator("#ns-msgs .bot").last().textContent(), /starts when you click/);
    assert.equal(await page.textContent("#summary"), summary, "the drill changed before the click");
    assert.equal(await page.getAttribute("body", "data-phase"), "setup");
    assert.deepEqual(contacted(from), []);

    await page.click("#suggestion-yes");
    await page.locator("#card").waitFor();
    assert.equal(await page.textContent("#bar-title"), "Drill");
    assert.equal(await page.evaluate(() => document.activeElement.id), "card-title");
    assert.equal(await page.textContent("#summary"), drill);
    assert.match(await page.textContent("#card-question"), /fails for 24 hours/);
    assert.equal(await page.locator("#suggestion > *").count(), 0);
    assert.deepEqual(contacted(from), [], "a company was asked before its own card was approved");
    await approveCards(page);
    assert.ok(await headline(page));
  });

  test("a failure that isn't on the list gets no card, and the assistant is told what is", async () => {
    const told = asksFor({ company_that_fails: "payment provider" });
    await say("What if our payment provider goes down?");
    const { status, tell_the_visitor: sentence } = await told;
    assert.equal(status, "not shown");
    for (const expected of ["payment provider", CLOUD_X, NAMES["telecom-t"], TELECOM, "Which one is closest?"])
      assert.ok(sentence.includes(expected), expected);
    assert.equal(await page.locator("#suggestion > *").count(), 0);
  });

  test("a length that isn't offered is changed in plain sight", async () => {
    const told = asksFor({ lasts_minutes: 120 });
    await say("What if it lasts two hours?");
    assert.match((await told).drill, /fails for 4 hours/);
    assert.equal(
      await page.textContent("#rounded"),
      "The assistant asked for 2 hours. This page offers 30 minutes, 4 hours and 24 hours, so the drill uses 4 hours.",
    );
  });

  test("the whole card is in view on a small phone, above the tabs", async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    asksFor({ lasts_minutes: 120 }); // With a note about the length, so the card is at its longest.
    await say("What if it lasts two hours?");
    const { top, bottom, barBottom, tabsTop } = await page.evaluate(() => {
      const edge = (selector) => document.querySelector(selector).getBoundingClientRect();
      const [title, button] = [edge("#suggestion-title"), edge("#suggestion-yes")];
      return { top: title.top, bottom: button.bottom, barBottom: edge(".bar").bottom, tabsTop: edge("#tabs").top };
    });
    assert.ok(top >= barBottom && bottom <= tabsTop, `${top} to ${bottom}, between ${barBottom} and ${tabsTop}`);
  });

  test("a change to a finished drill asks only the new companies, and keeps the first verdict beside it", async () => {
    await runDrill(page);
    asksFor({ backup_supplier: NAMES["backup-two"] });
    await say("Try the other backup");
    assert.deepEqual(await page.locator("#changes li").allTextContents(), [
      `Backup: ${NAMES["backup-two"]}, instead of ${NAMES["backup-one"]}`,
    ]);
    assert.match(await page.textContent("#bar-verdict"), /Don't count on this backup/); // Still the one that counts.
    const from = sites.requests.length;
    await page.click("#suggestion-yes");
    await page.locator("#card").waitFor();
    while (!(await page.locator("#earlier").count())) {
      await page.click("#ask");
      await page.waitForFunction(() => document.querySelector("#earlier, #card"));
    }
    assert.equal(await headline(page), "Backup holds");
    assert.deepEqual(contacted(from), ["backup-two", "telecom-u"]);
  });

  test("saying no changes nothing, and gives the chat back", async () => {
    await runDrill(page);
    const summary = await page.textContent("#summary");
    asksFor({ company_that_fails: TELECOM });
    await say("What if that telecom fails?");
    await page.click("#suggestion-no");
    assert.equal(await page.locator("#suggestion > *").count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.id), "ns-input");
    assert.equal(await page.textContent("#summary"), summary);
    assert.equal(await headline(page), "Don't count on this backup");
  });

  test("a change by hand drops the suggestion, which was about the drill before it", async () => {
    asksFor({ lasts_minutes: 1440 });
    await say("What if it lasts a day?");
    await page.locator("#suggestion-yes").waitFor();
    await page.click("#tabs a[href='#drill']");
    await page.selectOption("[name=failure]", { label: TELECOM });
    assert.equal(await page.locator("#suggestion > *").count(), 0);
  });

  test("a drill that can't start is refused with the reason", async () => {
    const told = asksFor({ backup_supplier: NAMES["main-supplier"] });
    await say("Use the same company twice");
    assert.match((await told).tell_the_visitor, /Choose two different companies/);
    assert.equal(await page.locator("#suggestion > *").count(), 0);
  });

  test("without the files behind the card, the assistant says so and drills still work", async () => {
    await page.route("**/suggestion-view.js", (route) => route.abort());
    await page.reload();
    const told = asksFor({ lasts_minutes: 1440 });
    await say("What if it lasts a day?");
    assert.match((await told).tell_the_visitor, /can't suggest a drill right now/);
    await page.click("#tabs a[href='#drill']");
    await runDrill(page);
    assert.equal(await headline(page), "Don't count on this backup");
  });

  test("nothing can be suggested while a card waits or a challenge runs", async () => {
    await page.click("#run");
    await page.locator("#card").waitFor();
    let told = asksFor({ lasts_minutes: 1440 });
    await say("What if it lasts a day?");
    assert.match((await told).tell_the_visitor, /still going on/);
    await page.click("#tabs a[href='#drill']");
    await page.click("#cancel");

    changeReply = (reply) => reply;
    await runSecondBackup(page, sites);
    // During a challenge the chat is off, so this is our own lead going astray.
    told = new Promise((resolve) => {
      changeReply = (normal, input) => {
        const isLead = (input.tools ?? []).some((tool) => tool.function.name === "website_run_drill");
        const result = input.messages.find(({ role, name }) => role === "tool" && name === "website_run_drill");
        if (!isLead) return normal;
        if (!result) return { tools: [["website_run_drill", { ...NOTHING_SAID, lasts_minutes: 1440 }]] };
        resolve(JSON.parse(result.content).result);
        return { text: "Done" };
      };
    });
    await page.click("#start-challenge");
    assert.match((await told).tell_the_visitor, /still going on/);
    assert.equal(await page.locator("#suggestion > *").count(), 0);
    assert.equal(await headline(page), "Backup holds");
  });
});
