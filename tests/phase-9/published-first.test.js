// A company's assistant can say "I don't know" about something that the company publishes. Then code uses the
// published sentence, when it can compare it, and never as a plain "yes" (FR-108). And a clear "yes" isn't held
// back by a doubt about another need (FR-96).

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { labelOf } from "../../sites/fallback/label.js";
import { Needs } from "../../sites/fallback/needs.js";
import { aboutNeed } from "../../sites/fallback/words.js";
import { challenge, openPage, runSecondBackup } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const SUPPLIER = "backup.example";
const TELECOM = "telecom.example";
const JOB = "Marworth Telecom text delivery";

/** One need, one company. `found` is what the model made of the reply. */
function ask(note, reply, found, facts) {
  const needs = new Needs(note);
  needs.asked(SUPPLIER, needs.question);
  needs.replied(SUPPLIER, reply);
  needs.publishes(SUPPLIER, facts);
  needs.report([{ need: 1, ...found }]);
  return needs.list[0];
}
const UNKNOWN = { status: "nobody knows", quote: "I don't know." };
const MONDAY = "We will switch on a Monday morning";
const HOURS = "We onboard new customers between 08:00 and 18:00, Monday through Friday only.";

describe("T9.96 what a company publishes counts when its assistant doesn't know it", () => {
  test("opening hours, an amount and a wait are compared by code", () => {
    for (const [note, fact, status] of [
      [MONDAY, HOURS, "says so"],
      ["We will switch on a Sunday morning", HOURS, "no"],
      ["We send 8,000 codes an hour", "A new customer can send up to 12,000 codes an hour.", "says so"],
      ["Our texts need our own sender name from the first day", "Registering a sender name takes one week.", "no"],
      ["Our texts need our own sender name within a day", "A new sender name requires about a week.", "no"],
    ]) {
      const need = ask(note, "I don't know.", UNKNOWN, ["We review prices once a year.", fact]);
      assert.deepEqual([need.status, need.quote, need.isPublished], [status, fact, true], note);
    }
  });
  test("it is never a plain yes, whatever the company publishes", () => {
    for (const fact of [HOURS, "We switch any new customer on at any hour of any day.", "Yes, we can, at any time."]) {
      assert.notEqual(labelOf(ask(MONDAY, "I don't know.", UNKNOWN, [fact])), "Yes", fact);
    }
  });
  test("a fact that code can't compare, or that has a condition, changes nothing", () => {
    for (const [note, fact] of [
      ["Support must speak Portuguese", "Support is there for every customer."],
      ["We send 8,000 codes an hour", "We can send 12,000 codes an hour if our telecom has room."],
      ["We send 8,000 codes an hour", "A new customer can send up to 5,000 codes an hour."],
      [MONDAY, "x".repeat(301)],
      [MONDAY, ""],
    ]) {
      const need = ask(note, "I don't know.", UNKNOWN, [fact]);
      assert.deepEqual([need.status, need.isPublished], ["nobody knows", undefined], fact.slice(0, 60));
    }
  });
  test("what the assistant did say stands, and only a published no goes before words it never said", () => {
    const sunday = "We will switch on a Sunday morning";
    const said = ask(MONDAY, "No, we can't on a Monday.", { status: "no", quote: "No, we can't on a Monday." }, [
      HOURS,
    ]);
    assert.deepEqual([said.status, said.isPublished], ["no", undefined]);
    const invented = { status: "yes", quote: "Yes, on Sundays too, always." };
    assert.equal(ask(sunday, "I can't say.", invented, [HOURS]).status, "no");
    assert.equal(ask(MONDAY, "I can't say.", invented, [HOURS]).isMisquoted, true);
  });
  test("a challenge that hasn't been read yet claims nothing", () => {
    const needs = new Needs(MONDAY);
    needs.asked(SUPPLIER, needs.question);
    needs.replied(SUPPLIER, "I don't know.");
    needs.publishes(SUPPLIER, [HOURS]);
    assert.equal(needs.list[0].status, "not worked out");
  });
  test("the page says where the sentence is from", () => {
    const need = ask("We will switch on a Sunday morning", "I don't know.", UNKNOWN, [HOURS]);
    assert.match(aboutNeed(need, (host) => host).note, /assistant didn't tell us this.*published answers/);
  });
});

describe("T9.96 two companies, and too little from both", () => {
  const NOTE = "We take 85 payments a minute";
  function both(own, added, found) {
    const needs = new Needs(NOTE);
    needs.asked(SUPPLIER, needs.question);
    needs.replied(SUPPLIER, own);
    assert.equal(needs.passOn(TELECOM, [1], "Marworth Bank payments"), true);
    needs.asked(TELECOM, "Can you take 50 more payments a minute?");
    needs.replied(TELECOM, added);
    needs.report([{ need: 1, ...found }]);
    return needs.list[0];
  }
  const OWN = "A new customer can take 35 payments a minute. We can add more payments if our bank has room.";
  const unread = { status: "depends", quote: "" };
  test("is a no, although the model couldn't say", () => {
    const need = both(OWN, "You can add 20 payments a minute.", unread);
    assert.deepEqual([need.status, need.by], ["no", TELECOM]);
  });
  test("but not when it is enough, unclear or on a condition", () => {
    for (const added of [
      "You can add 50 payments a minute.",
      "You can add 20 payments a minute now, and 60 payments a minute next week.",
      "You can add 20 payments a minute if you ask first.",
      "You can add 20 payments a second.",
    ])
      assert.notEqual(both(OWN, added, unread).status, "no", added);
  });
  test("a quotation about something else, from a company that doesn't know, is nobody knows", () => {
    const reply = "We accept payments in Swiss francs. I don't know if data must remain within Switzerland.";
    const found = { status: "depends", quote: "We accept payments in Swiss francs." };
    assert.equal(ask("All data must remain within Switzerland", reply, found, []).status, "nobody knows");
  });
  test("a trade that is never the supplier's own counts as another company", () => {
    const needs = new Needs(MONDAY);
    needs.asked(SUPPLIER, needs.question);
    needs.replied(SUPPLIER, "If the haulier's desk is open, we can switch you on at any hour.");
    assert.equal(needs.handsOver("Holgate Haulage collection and delivery"), true);
    assert.equal(needs.handsOver(JOB), true);
    needs.replied(SUPPLIER, "If the form is complete, we can switch you on at any hour.");
    assert.equal(needs.handsOver(JOB), false);
  });
});

describe("T9.97 a clear yes isn't held back by a doubt about another need", () => {
  const AMOUNT = "We take 620 payments a minute";
  const NOTE = `${AMOUNT}. All data must remain within Switzerland`;
  const YES = "A new standby customer can process up to 805 payments a minute from day one.";
  function first(rest) {
    const needs = new Needs(NOTE);
    needs.split([AMOUNT, "All data must remain within Switzerland"]);
    needs.asked(SUPPLIER, needs.question);
    needs.replied(SUPPLIER, `${YES} ${rest}`);
    needs.report([
      { need: 1, status: "yes", quote: YES },
      { need: 2, status: "nobody knows", quote: "" },
    ]);
    return needs.list[0].status;
  }
  test("a plain I don't know about the other need is harmless", () => {
    for (const rest of [
      "I don't know if all data must remain within Switzerland.",
      "I don't know about data in Switzerland.",
    ])
      assert.equal(first(rest), "yes", rest);
  });
  test("but not one that says more, or that is about this need", () => {
    for (const rest of [
      "I don't know if data stays in Switzerland, and our limit is 500.",
      "I don't know if data stays in Switzerland, but the offer ended.",
      "I don't know about data in Switzerland or about payments.",
      "I don't know if data stays in Switzerland when we are full.",
      "I don't know if data stays in Switzerland, and we can't start.",
      "I don't know if data stays in Switzerland until your contract is approved.",
      "I don't know.",
    ])
      assert.notEqual(first(rest), "yes", rest);
  });
  test("between two hours is no more open than from one to the other", () => {
    for (const reply of [
      "We switch new customers on between 08:00 and 18:00, Monday through Friday only.",
      "We switch new customers on from 08:00 to 18:00, Monday through Friday only.",
      "We onboard new customers between 8 am and 6 pm, Monday to Friday.",
    ]) {
      const found = { status: "yes", quote: reply };
      for (const time of ["a Monday night", "a Monday at 20:00", "a Sunday morning"])
        assert.notEqual(labelOf(ask(`We will switch on ${time}`, reply, found, [])), "Yes", `${time}: ${reply}`);
      assert.equal(ask(MONDAY, reply, found, []).status, "yes", reply);
    }
  });
  test("other words for the same plain offer are read", () => {
    for (const [note, reply] of [
      ["We handle 275 pallets each day", "A new standby customer may store up to 360 pallets a day starting day one."],
      [
        "We send 14,000 codes an hour",
        "A new customer is authorized to transmit up to 18,000 codes an hour from day one.",
      ],
      ["We will switch on a Tuesday morning", "Our desk operates from 08:00 to 18:00, Monday through Friday only."],
    ]) {
      assert.equal(ask(note, reply, { status: "yes", quote: reply }, []).status, "yes", reply);
      const less = `${reply} This offer is paused.`;
      assert.notEqual(ask(note, less, { status: "yes", quote: reply }, []).status, "yes", less);
    }
  });
});

describe("T9.96 on the page", () => {
  let browser;
  before(async () => {
    browser = await launchBrowser();
  });
  after(() => browser?.close());

  test("the facts are read only after the visitor lets us ask, and a slow or broken file holds nothing up", async (t) => {
    const sites = await startSites();
    t.after(() => sites.close());
    const page = await openPage(browser, sites.url("fallback"));
    t.after(() => page.context().close());
    await runSecondBackup(page, sites);
    const host = sites.host("backup-two");
    const factReads = () => sites.requests.filter((one) => one.host === host && one.path === "/facts.json").length;
    const before = factReads();
    await page.route(`${sites.url("backup-two")}/facts.json`, (route) => route.abort());
    await page.fill("#note", "We send 8,000 codes an hour");
    const { outcome } = await challenge(page, [true]);
    assert.equal(outcome.stopped, null);
    assert.ok(outcome.needs.every(({ isPublished }) => isPublished === undefined));
    assert.equal(factReads(), before, "the page asked for it again, past the block");
  });
});
