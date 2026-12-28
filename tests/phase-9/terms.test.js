// What a sentence is worth as proof for a need. No model takes part: each row plays one that says "yes".

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Needs } from "../../sites/fallback/needs.js";
import { aboutNeed } from "../../sites/fallback/words.js";

const SUPPLIER = "backup.example";
const TELECOM = "telecom.example";

/** The status and the page's note of the first need, when the model reads the reply as a plain "yes". */
function readAsYes(need, reply, names = []) {
  const needs = new Needs(need, "", names);
  needs.split([need]);
  needs.asked(SUPPLIER, needs.question);
  needs.replied(SUPPLIER, reply);
  needs.report(needs.list.map((_, index) => ({ need: index + 1, status: "yes", quote: reply })));
  return needs.list[0];
}
const statusOf = (...given) => readAsYes(...given).status;

describe("T9.38 an amount is covered only in the same unit of time", () => {
  for (const [need, reply] of [
    ["we send 25 messages a second", "You can send up to 60,000 messages an hour."],
    ["we send 60,000 messages an hour", "You can send up to 100,000 messages a day."],
    ["we send 25 messages/s", "You can send up to 60,000 messages/hour."],
    ["about 900 orders a minute", "We take 1,000 orders per hour."],
    ["a peak of 40 messages per second", "The limit is 5,000 messages every 10 minutes."],
    ["40 messages per second", "We handle 9,000 messages hourly."],
    ["we send 20,000 messages an hour", "The limit is 30,000 messages an hour and 100,000 a day."],
  ]) {
    test(`"${need}" isn't covered by "${reply}"`, () => assert.equal(statusOf(need, reply), "depends"));
  }
  for (const [need, reply] of [
    ["we send 25 messages a second", "You can send up to 30 messages per second."],
    ["2,000 texts per day", "New customers can send up to 5,000 texts a day."],
    ["2,000 texts daily", "New customers can send up to 5,000 texts each day."],
    ["8,000 messages an hour", "New customers can send 10,000 messages."],
    ["8,000 messages an hour", "New customers can send 10k messages/hr."],
  ]) {
    test(`"${need}" is covered by "${reply}"`, () => assert.equal(statusOf(need, reply), "yes"));
  }
  test("the page says which two units differ, with the calculation", () => {
    const { note } = readAsYes("we send 25 messages a second", "You can send up to 60,000 messages an hour.");
    assert.match(note, /25 a second would be 90,000 an hour, if it lasted that long/);
    assert.match(note, /60,000 an hour/);
    const need = readAsYes("we send 25 messages a second", "You can send up to 60,000 messages an hour.");
    assert.equal(aboutNeed(need, () => "Oxmere").note, note, "the page, the report and a recording all use this");
    assert.equal(readAsYes("2,000 texts a day", "Send up to 5,000 texts a day.").note, undefined);
  });
  test("the two companies' amounts are added only in the same unit", () => {
    const needs = new Needs("25,000 messages an hour");
    needs.asked(SUPPLIER, needs.question);
    needs.replied(SUPPLIER, "We can send 10,000 messages a day. We can add more messages if our telecom has room.");
    needs.passOn(TELECOM, [1], "Umberfell Telecom, for text delivery");
    assert.deepEqual(needs.stillToAsk, ["25,000 messages an hour"], "10,000 a day takes nothing off an hour");
    needs.asked(TELECOM, "Can a customer add 25,000 messages an hour?");
    needs.replied(TELECOM, "Any customer can add 20,000 messages an hour.");
    needs.report([{ need: 1, status: "yes", quote: "Any customer can add 20,000 messages an hour." }]);
    assert.equal(needs.list[0].status, "depends");
  });
});

describe("T9.38 numbers are read as people write them, and unclear ones are never a yes", () => {
  for (const [need, reply, status] of [
    ["1,50,000 codes an hour", "You can send up to 200,000 codes an hour.", "yes"],
    ["1,50,000 codes an hour", "You can send up to 100,000 codes an hour.", "depends"],
    ["1.5 lakh codes an hour", "You can send up to 1 lakh codes an hour.", "depends"],
    ["1.5 lakh codes an hour", "You can send up to 2 lakh codes an hour.", "yes"],
    ["2 crore codes a month", "You can send up to 1,00,00,000 codes a month.", "depends"],
    ["25 000 codes an hour", "You can send up to 900 codes an hour.", "depends"],
    ["25 000 codes an hour", "You can send up to 30 000 codes an hour.", "yes"],
    ["25.000 codes an hour", "You can send up to 900 codes an hour.", "depends"],
    ["25,000 codes an hour", "You can send up to 30.000 codes an hour.", "depends"],
    ["25.000.000 codes a month", "You can send up to 900 codes a month.", "depends"],
    ["twenty thousand codes an hour", "You can send up to 900 codes an hour.", "depends"],
    ["800 parcels a day", "New customers ship 200 parcels a day, and others 5,000 a day.", "depends"],
    ["25,000 codes an hour", "There is no limit on templates, and you can send 900 codes an hour.", "depends"],
    ["25,000 codes an hour", "There is no limit on the codes you send.", "yes"],
  ]) {
    test(`"${need}" and "${reply}" is "${status}"`, () => assert.equal(statusOf(need, reply), status));
  }
});

describe("T9.39 a sentence with a condition or a doubt is never a yes", () => {
  const need = "8,000 codes an hour";
  const plain = "You can send 10,000 codes an hour";
  test("without one it is", () => assert.equal(statusOf(need, `${plain}.`), "yes"));
  for (const words of [
    ...["if our telecom agrees", "unless our telecom is busy", "provided you sign first", "subject to approval"],
    ...[
      "once our telecom agrees",
      "after a credit check",
      "when our telecom has room",
      "whenever our telecom has room",
    ],
    ...[
      "pending approval",
      "so long as our telecom agrees",
      "as soon as the contract is signed",
      "as long as we have room",
    ],
    ...["depending on the day", "assuming our telecom agrees", "except on Sundays", "until our telecom is full"],
  ]) {
    test(words, () => assert.equal(statusOf(need, `${plain} ${words}.`), "depends"));
  }
  for (const reply of [
    "It is up to our telecom whether you can send 10,000 codes an hour.",
    "We usually manage 10,000 codes an hour.",
    "We plan to offer 10,000 codes an hour.",
    "10,000 codes an hour are planned for next year.",
    "We might manage 10,000 codes an hour.",
  ]) {
    test(reply, () => assert.equal(statusOf(need, reply), "depends"));
  }
  test('"at once" and "once a day" are no conditions', () => {
    assert.equal(statusOf(need, "You can send 10,000 codes an hour at once."), "yes");
    assert.equal(statusOf("we need a usage report", "We send a usage report once a day."), "says so");
  });
});

describe("T9.41 other words for the same thing count, and shared units or names don't", () => {
  for (const [need, reply] of [
    ["2000 reminder sms per day", "New customers can send up to 5,000 texts a day."],
    ["8,000 OTPs an hour", "New customers can send up to 10,000 codes an hour."],
  ]) {
    test(`"${reply}" answers "${need}"`, () => assert.equal(statusOf(need, reply), "yes"));
  }
  test("a need that code can't measure gets no further than the company's word", () => {
    const reply = "All our traffic goes on the transactional route, never the promotional one.";
    assert.equal(statusOf("no promotional route", reply), "says so");
  });
  for (const [need, reply] of [
    ["4,000 payments an hour", "We deliver 10,000 newsletters an hour."],
    ["no promotional route", "We never refuse the promotional route."],
    ["no promotional route", "We offer the promotional route."],
    ["a delivery report for each message", "We never send a delivery report."],
  ]) {
    test(`"${reply}" doesn't answer "${need}"`, () => assert.equal(statusOf(need, reply), "depends"));
  }
  test("a company's own name is no word in common", () => {
    const names = ["Grimsel Codes"];
    assert.equal(statusOf("our codes must show our own name", "Grimsel Codes meets every need.", names), "depends");
    assert.equal(statusOf("8,000 codes an hour", "Grimsel Codes can send you 10,000 codes an hour.", names), "yes");
  });
});
