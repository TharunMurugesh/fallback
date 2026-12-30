// A challenge also asks what a drill can't: whether the supplier can take a new customer on while the failed
// company is down (FR-76). That is the product's own question, so it is on unless the visitor turns it off.

import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { Needs } from "../../sites/fallback/needs.js";
import { challenge, headline, openPage, runSecondBackup, saved } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const ADDED = "switch us on while Cloud X is down";

describe("T9.33 the need that code adds", () => {
  const run = (note, reply, finding) => {
    const needs = new Needs(note, "Cloud X");
    needs.asked("b.example", needs.question);
    needs.replied("b.example", reply);
    needs.report([{ need: needs.list.length, ...finding }]);
    return needs.list.at(-1);
  };
  const says = (reply, status = "yes") => run("60,000 an hour", reply, { status, quote: reply }).status;

  test("comes last, and is in the question", () => {
    const needs = new Needs("60,000 an hour", "Cloud X");
    needs.split(["60,000 an hour"]);
    assert.deepEqual(
      needs.list.map(({ text }) => text),
      ["60,000 an hour", ADDED],
    );
    assert.match(needs.question, /60,000 an hour; switch us on while Cloud X is down$/);
    assert.match(
      new Needs("", "Cloud X").question,
      /using your service\? And can you switch us on while Cloud X is down\?$/,
    );
    assert.equal(new Needs("60,000 an hour").list.length, 1, "it can be turned off");
  });
  test("with no room for it, it is 'not asked' and the visitor's own needs are", () => {
    const note =
      `We need ${"a very particular kind of thing ".repeat(5)}, and 60,000 an hour, and Sunday mornings`.slice(0, 200);
    const needs = new Needs(note, "Cloud X");
    needs.asked("b.example", needs.question);
    assert.ok(needs.question.length <= 300);
    assert.equal(needs.list.at(-1).status, "not asked");
  });
  test("a yes needs a sentence that names the failed company, with no hours and no condition", () => {
    assert.equal(says("Switching a customer on doesn't touch Cloud X."), "depends", "it has a no in it");
    assert.equal(says("We can switch you on while Cloud X is down."), "yes");
    assert.equal(says("New customers are switched on at once, also when Cloud X is down."), "yes");
    assert.equal(says("Our console keeps working while Cloud X is down."), "says so", "a console isn't a customer");
    assert.equal(says("We can switch you on at any hour."), "depends");
    assert.equal(says("While Cloud X is down we do it by phone, on working days from 09:00 to 18:00."), "depends");
    assert.equal(says("While Cloud X is down we can, if our telecom agrees."), "depends");
    assert.equal(says("We can't add customers while Cloud X is down.", "no"), "no");
    assert.equal(says("We can't add customers on Sundays.", "no"), "depends");
  });
  test("when the model overlooks the sentence that names the failed company, code shows it, and never as a yes", () => {
    const byPhone = "While Cloud X is down we do it by phone, from 09:00 to 18:00.";
    const reply = `We can switch you on at any hour. ${byPhone}`;
    for (const finding of [
      { status: "nobody knows", quote: "" },
      { status: "yes", quote: "We can switch you on at any hour." },
      { status: "no", quote: "" },
    ]) {
      const { status, quote } = run("60,000 an hour", reply, finding);
      assert.deepEqual([status, quote], ["depends", byPhone], finding.status);
    }
    for (const unknown of ["I don't know what happens while Cloud X is down.", "We're not sure about Cloud X."]) {
      assert.equal(run("60,000 an hour", unknown, { status: "nobody knows", quote: "" }).status, "nobody knows");
    }
  });
  test("only the supplier can settle it, whatever the model passes on", () => {
    const needs = new Needs("60,000 an hour", "Cloud X");
    needs.asked("b.example", needs.question);
    needs.replied("b.example", "We can add more, if our telecom has room. Our console works while Cloud X is down.");
    needs.passOn("t.example", [1, 2], "telecom");
    assert.ok(needs.stillToAsk.every((item) => !item.includes("Cloud X")));
    needs.report([{ need: 2, status: "yes", quote: "Our console works while Cloud X is down." }]);
    assert.deepEqual([needs.list[1].status, needs.list[1].by], ["says so", "b.example"]);
  });
});

describe("T9.33 on the page", () => {
  let sites;
  let browser;
  let page;
  let changeReply;
  before(async () => {
    [sites, browser] = await Promise.all([
      startSites({ ai: scriptedModel({ change: (...args) => changeReply(...args) }), unitsPerVisitor: 100_000 }),
      launchBrowser(),
    ]);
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

  test("a hidden tie to the failed company is found, though the drill said that the backup holds", async () => {
    await runSecondBackup(page, sites, { alsoAsk: true });
    const { cards, outcome } = await challenge(page, [true, true]);
    assert.ok(cards[0].question.includes(ADDED));
    const added = outcome.needs.at(-1);
    assert.equal(added.status, "depends");
    assert.match(added.quote, /while Cloud X is down we do it by phone/);
    assert.match(await page.textContent(".doubt .need-list"), /sign-in runs on Cloud X/);
    assert.equal(await page.locator(".doubt .need").count(), 1, "the open question isn't a need");
    assert.match(await page.textContent(".comes-to"), /Still open: "switch us on while Cloud X is down"/);
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
    assert.match(await page.textContent("#causes"), /^Conditionally "switch us on while Cloud X is down"/);
    assert.equal(await page.locator("#verdict .shape use").getAttribute("href"), "#shape-not_known");
  });

  test("when it is all that the model passes on, the company behind isn't asked", async () => {
    let tries = 0;
    changeReply = (normal, input) => {
      const called = (tool) => input.messages.some(({ role, name }) => role === "tool" && name === tool);
      if (!called("supplier") || called("website_follow_up")) return normal;
      tries++;
      return { tools: [["website_follow_up", { company: "Umberfell Telecom", needs: [2] }]] };
    };
    await runSecondBackup(page, sites, { alsoAsk: true });
    const { cards, outcome } = await challenge(page, [true]);
    assert.equal(tries, 1);
    assert.equal(cards.length, 1);
    assert.equal(outcome.stopped, null);
    assert.deepEqual([outcome.needs.at(-1).status, outcome.replies.length], ["depends", 1]);
  });

  test("the visitor can turn it off, and that is kept with the drill", async () => {
    await runSecondBackup(page, sites, { alsoAsk: true });
    assert.equal(await page.isChecked("#also-ask"), true, "it is on by default");
    await page.uncheck("#also-ask");
    assert.equal((await saved(page)).alsoAsk, false);
    const { cards } = await challenge(page, [true, true]);
    assert.ok(!cards[0].question.includes("Cloud X"));
  });
});
