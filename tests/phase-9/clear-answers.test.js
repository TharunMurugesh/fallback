// Step J of phase 9: faults that made a right answer look unclear, or a wrong one look certain. No model takes part
// here, so these tests play what a model said.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { labelOf, worstOf } from "../../sites/fallback/label.js";
import { Needs } from "../../sites/fallback/needs.js";
import { tooLongAWait } from "../../sites/fallback/terms.js";

const BACKUP = "backup.example";
const TELECOM = "telecom.example";
const SOON = "We must be switched on within an hour";
const LOAD = "we send 25,000 codes an hour";

/** What the page makes of a model's reading. `said` has a status and a quotation for each need. */
function read({ needs: parts, replies: [first, second], said, passedOn = [], failure = "" }) {
  const needs = new Needs(parts.join(", and "), failure);
  needs.split(parts);
  needs.asked(BACKUP, needs.question);
  needs.replied(BACKUP, first);
  if (second) {
    needs.passOn(TELECOM, passedOn);
    needs.asked(TELECOM, needs.stillToAsk.join("; "));
    needs.replied(TELECOM, second);
  }
  needs.report(
    said.map(([status, quote], index) => ({ need: index + 1, status, quote })).filter(({ status }) => status),
  );
  return needs.list;
}

describe("T9.85 an outage is no condition, because every drill is about one", () => {
  const WAITS = "a new one waits about two hours";
  for (const sentence of [
    `If an outage hits many firms at once, we switch customers on in turn, so ${WAITS}.`,
    `When an outage hits many firms at once, ${WAITS}.`,
    "A new standby customer waits about two hours if we switch on customers in turn during an outage.",
    `If Cloud X is down, ${WAITS}.`,
    "The longest wait for a new customer is about two hours when an outage hits many firms at once.",
  ]) {
    test(sentence, () => assert.equal(tooLongAWait(sentence, SOON, "Cloud X"), sentence));
  }
  for (const sentence of [
    `If our telecom has an outage, ${WAITS}.`,
    `If there is no outage, ${WAITS}.`,
    `If you have no contract, ${WAITS}.`,
    `If the outage lasts over a day, ${WAITS}.`,
    `Unless an outage hits many firms, ${WAITS}.`,
  ]) {
    test(`still a condition: ${sentence}`, () => assert.equal(tooLongAWait(sentence, SOON, "Cloud X"), null));
  }
  test("the live reply that we got wrong is a no, whoever the model says decides it", () => {
    const first =
      "New standby customers can be switched on at any hour, if our telecom's desk is open to change the route. If an outage hits many firms at once, we switch customers on in turn, so a new one waits about two hours. I don't know if we can guarantee switching you on within an hour.";
    const second = "I don't know how quickly we can switch you on. Our desk is closed at night.";
    const said = [["depends", "New standby customers can be switched on at any hour"]];
    const [need] = read({ needs: [SOON], replies: [first, second], said, passedOn: [1] });
    assert.deepEqual([need.status, need.by], ["no", BACKUP]);
    assert.match(need.quote, /waits about two hours/);
  });
});

describe("T9.86 a model's no doesn't stand on a sentence that offers enough", () => {
  const one = (need, reply, quote = reply) => read({ needs: [need], replies: [reply], said: [["no", quote]] })[0];
  test("code can compare it, so the visitor reads it for themselves", () => {
    assert.equal(one(LOAD, "You can send 30,000 codes an hour.").status, "says so");
    assert.equal(one(SOON, "We can switch you on in 20 minutes.").status, "says so");
  });
  test("with words in the reply that code can't read, nothing is certain", () => {
    const need = one(
      LOAD,
      "You can send 30,000 codes an hour. Our partners love it.",
      "You can send 30,000 codes an hour.",
    );
    assert.equal(need.status, "depends");
    assert.equal(labelOf(need), "Unknown");
  });
  test("the live case: 10,000 set aside, and 15,000 more at the telecom", () => {
    const replies = [
      "New standby customers can send up to 10,000 codes an hour. We can add more, if our telecom has room. The 10,000 codes an hour are already set aside for us at our telecom.",
      "Since a login code is one text, you can add 15,000 more codes an hour at once.",
    ];
    const [need] = read({ needs: [LOAD], replies, said: [["no", replies[1]]], passedOn: [1] });
    assert.notEqual(need.status, "no");
  });
  test("it is never a yes, and a no that the sentence does say still stands", () => {
    assert.equal(one(LOAD, "You can send 10,000 codes an hour.").status, "no");
    assert.equal(one(LOAD, "You can't send 30,000 codes an hour.").status, "no");
    assert.equal(one(LOAD, "You can send 30,000 codes an hour if our telecom agrees.").status, "no");
    assert.equal(one(SOON, "We can switch you on in three hours.").status, "no");
    const week = "Registering a new sender name takes about a week.";
    assert.equal(one("our own sender name from the first day", week).status, "no", "the need has nothing to compare");
  });
});

describe("T9.87 a sentence that decides another need doesn't spoil this one", () => {
  const OFFER = "A new standby customer may send up to 54,000 codes an hour from day one.";
  const DESK = "New customers can be switched on at any hour if our telecom's desk is open.";
  const NIGHT = "we switch on a Saturday night";
  test("the amount is a yes, and the other need keeps its condition", () => {
    const said = [
      ["yes", OFFER],
      ["depends", DESK],
    ];
    const needs = read({ needs: [LOAD, NIGHT], replies: [`${OFFER} ${DESK}`], said });
    assert.deepEqual(
      needs.map(({ status }) => status),
      ["yes", "depends"],
    );
  });
  test("nobody named it for another need, so it still counts against this one", () => {
    const needs = read({ needs: [LOAD], replies: [`${OFFER} ${DESK}`], said: [["yes", OFFER]] });
    assert.equal(needs[0].status, "says so");
  });
  test("a sentence about this need, or one that points back at it, still counts", () => {
    for (const taken of [
      "New customers can send 500 codes an hour on a Saturday night.",
      "This holds if our telecom's desk is open.",
      "However, our telecom's desk has to be open.",
    ]) {
      const said = [
        ["yes", OFFER],
        ["depends", taken],
      ];
      const needs = read({ needs: [LOAD, NIGHT], replies: [`${OFFER} ${taken}`], said });
      assert.notEqual(needs[0].status, "yes", taken);
    }
  });
  test("'from day one' is now, and a later month isn't", () => {
    const one = (reply) => read({ needs: [LOAD], replies: [reply], said: [["yes", reply]] })[0].status;
    assert.equal(one("You can send 54,000 codes an hour from day one."), "yes");
    assert.equal(one("You can send 54,000 codes an hour from day one of month three."), "says so");
    assert.equal(one("You can send 54,000 codes an hour from month three."), "says so");
  });
  test("repeating the days that the hours cover takes nothing back, and can't make a wrong one right", () => {
    const one = (need, reply, quote = reply) =>
      read({ needs: [need], replies: [reply], said: [["yes", quote]] })[0].status;
    const hours = "Our desk is open from 08:00 to 18:00, Monday to Friday only.";
    assert.equal(one("on a Friday morning", `${hours} This includes Friday morning.`), "yes");
    assert.equal(one("on a Friday morning", `${hours} Therefore, our hours do cover Friday morning.`, hours), "yes");
    assert.equal(one("on a Saturday night", "We switch new customers on at any time, any day."), "yes");
    assert.notEqual(one("on a Saturday night", `${hours} This includes Saturday night.`), "yes");
    assert.notEqual(one("on a Saturday night", "This includes Saturday night."), "yes");
    assert.notEqual(one("on a Friday morning", `${hours} This does not cover Friday morning.`), "yes");
  });
  test("the answer for the visitor as a whole gets no better by it, in every mix", () => {
    const sentences = [
      OFFER,
      DESK,
      "We don't know about that.",
      "You can send 9,000 codes an hour.",
      "We switch customers on at any hour.",
      "Our partners love it.",
    ];
    const statuses = ["yes", "no", "depends", "nobody knows"];
    let whole = 0;
    for (const first of sentences) {
      for (const second of sentences) {
        for (const quotes of [
          [first, second],
          [second, first],
          [first, first],
          [second, second],
        ]) {
          for (const one of statuses) {
            for (const other of statuses) {
              const said = [
                [one, quotes[0]],
                [other, quotes[1]],
              ];
              const needs = read({ needs: [LOAD, NIGHT], replies: [`${first} ${second}`], said });
              if (worstOf(needs.map(labelOf)) !== "Yes") continue;
              whole += 1;
              assert.deepEqual([one, other], ["yes", "yes"], JSON.stringify({ first, second, said }));
              assert.deepEqual(new Set([first, second]), new Set([OFFER, "We switch customers on at any hour."]));
            }
          }
        }
      }
    }
    assert.equal(whole, 2, "the offer and the hours, in either order");
  });
});

describe("T9.88 a need that the model forgot is read by code, and never as a yes", () => {
  const PHONE = "If Cloud X is down, we switch you on by phone, but only on working days from 09:00 to 18:00.";
  const LONGEST = "The longest wait for a new customer is about two hours when an outage hits many firms at once.";
  const reply = `You can be switched on at any hour. ${PHONE} ${LONGEST}`;
  test("the live Groq run: the sentence that names the failed company is shown", () => {
    const needs = read({ needs: [SOON], replies: [reply], said: [["depends", LONGEST]], failure: "Cloud X" });
    assert.deepEqual(needs[1], {
      text: "switch us on while Cloud X is down",
      status: "depends",
      by: BACKUP,
      quote: PHONE,
    });
  });
  test("a wait that is too long is a no without any model", () => {
    const needs = read({ needs: [SOON, LOAD], replies: [reply], said: [[""], ["nobody knows", ""]] });
    assert.equal(needs[0].status, "no");
  });
  test("an offer that is enough is only the company's sentence, and no yes", () => {
    const offer = "You can send 30,000 codes an hour.";
    const needs = read({ needs: [LOAD, SOON], replies: [offer], said: [[""], ["nobody knows", ""]] });
    assert.deepEqual([needs[0].status, needs[0].quote], ["depends", offer]);
  });
  test("when nothing in the reply is about it, or the model reported nothing at all, it says so", () => {
    const needs = read({
      needs: ["support in Tamil", LOAD],
      replies: ["You can send 30,000 codes an hour."],
      said: [[""], ["yes", "You can send 30,000 codes an hour."]],
    });
    assert.equal(needs[0].status, "not worked out");
    const none = read({ needs: [LOAD], replies: ["You can send 30,000 codes an hour."], said: [] });
    assert.equal(none[0].status, "not worked out");
  });
});
