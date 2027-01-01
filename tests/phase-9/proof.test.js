// What a company's own sentence proves, when the model reads every one of them as a "yes" (FR-96, FR-95).
// The replies marked as false were reported against the live page, or written to break the rule.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { CASES } from "../../cases/known-answers.js";
import { judge } from "../../sites/fallback/core/judge.js";
import { Needs } from "../../sites/fallback/needs.js";
import { proofOf } from "../../sites/fallback/proof.js";
import { sentencesOf } from "../../sites/fallback/terms.js";
import { aboutNeed, conclusion, explain } from "../../sites/fallback/words.js";

const HOST = "backup.example";
/** The status when a model quotes the first sentence, or the whole reply, and calls it a plain "yes". */
function readAsYes(need, reply, quote = reply) {
  const needs = new Needs(need);
  needs.split([need]);
  needs.asked(HOST, needs.question);
  needs.replied(HOST, reply);
  needs.report(needs.list.map((_, index) => ({ need: index + 1, status: "yes", quote })));
  return needs.list[0];
}
const LOAD = "send 20,000 codes an hour";
const SOON = "switch us on within an hour";
const NIGHT = "our busiest time is Saturday night";

describe("T9.64 a sentence is a yes only when code has read all of it", () => {
  for (const [need, reply, quote] of [
    ["data must stay in India", "Your data is stored in Singapore."],
    ["support in Hindi", "Our support is in English."],
    ["our own sender name", "We used to support your own sender name."],
    [LOAD, "Existing customers can send 50,000 codes an hour."],
    [
      LOAD,
      "You can send 50,000 codes an hour. New customers are limited to 500.",
      "You can send 50,000 codes an hour.",
    ],
    ["switched on within an hour", "Switching on takes several hours."],
    [LOAD, "Our record is 80,000 codes an hour."],
    [LOAD, "Partners of ours can send 60,000 codes an hour."],
    [LOAD, "You used to get 60,000 codes an hour."],
    [LOAD, "Your need is 20,000 codes an hour."],
    [LOAD, "You can send 40,000 codes an hour from next summer."],
    [LOAD, "You can send 40,000 codes an hour from 2028."],
    [LOAD, "You can send 40,000 codes an hour in three weeks."],
    [LOAD, "You can send 60,000 codes an hour from month three."],
    [LOAD, "You can send 60,000 codes an hour in week 6."],
    [LOAD, "You can send 60,000 codes an hour in a month."],
    [LOAD, "You can send 60,000 codes an hour once a month."],
    [SOON, "You are switched on within an hour from week six."],
    [SOON, "You are switched on within an hour from day 30."],
    [NIGHT, "We are open at any hour from month two."],
    [LOAD, "You can send 40,000 codes an hour on Sundays."],
    [LOAD, "You can buy 40,000 codes an hour as an extra."],
    [LOAD, "New customers are asked for 50,000 codes an hour in writing."],
    [LOAD, "Do you want to know whether you can send 50,000 codes an hour?"],
    [SOON, "We aim for 30 minutes."],
    [SOON, "You can start the form in 5 minutes."],
    [
      SOON,
      "You are switched on in 30 minutes. The contract check takes two days.",
      "You are switched on in 30 minutes.",
    ],
    [NIGHT, "We used to be open at any hour."],
    [NIGHT, "We are open at any hour. The switch desk is open Monday to Friday.", "We are open at any hour."],
    [NIGHT, "Messages are read at any time."],
  ]) {
    test(`"${reply}" isn't a yes to "${need}"`, () => assert.notEqual(readAsYes(need, reply, quote).status, "yes"));
  }
  for (const [need, reply] of [
    [LOAD, "You can send 60,000 codes an hour."],
    [LOAD, "Yes. New standby customers can send 50,000 an hour."],
    [LOAD, "New customers may send up to 45,000 codes an hour from the first day."],
    [LOAD, "We can handle 60,000 codes an hour for you."],
    [LOAD, "There is no limit for new customers."],
    [SOON, "We switch new customers on in 30 minutes."],
    [SOON, "You are live within 20 minutes."],
    [SOON, "You are switched on within an hour from the first day."],
    [NIGHT, "We switch customers on at any hour, every day."],
    [NIGHT, "Our desk is open around the clock."],
  ]) {
    test(`"${reply}" is a yes to "${need}"`, () => assert.equal(readAsYes(need, reply).status, "yes"));
  }
});

describe("T9.64 an offer that the next sentence takes back is never a yes", () => {
  const sends = "You can send 60,000 codes an hour.";
  const soon = "We can switch you on within one hour.";
  const open = "Our desk is open 24/7.";
  for (const [need, offer, after] of [
    [LOAD, sends, "In the first week the limit is lower."],
    [LOAD, sends, "New accounts start small and grow over a month."],
    [LOAD, sends, "That is the limit for existing customers."],
    [LOAD, sends, "New customers join a waiting list first."],
    [LOAD, sends, "During an outage this drops by half."],
    [LOAD, sends, "We stopped taking new customers in December."],
    [LOAD, sends, "Please note that this offer has ended."],
    [LOAD, sends, "This applies to our enterprise plan."],
    [LOAD, sends, "If our telecom has room."],
    [LOAD, sends, "But new customers can't use it yet."],
    [LOAD, sends, "We take no new customers."],
    [LOAD, sends, "That is off for now."],
    [LOAD, sends, "Only once a year."],
    [SOON, soon, "Checks on your firm take three days first."],
    [SOON, soon, "Your contract has to be signed before that."],
    [SOON, soon, "This service is paused at present."],
    [SOON, soon, "New customers join a waiting list first."],
    [SOON, soon, "Only existing customers get this."],
    [NIGHT, open, "New customers are switched on by a different team on weekdays."],
    [NIGHT, open, "The switching team works office hours."],
    [NIGHT, open, "New customers join a waiting list first."],
  ]) {
    test(`"${offer} ${after}" isn't a yes`, () => {
      assert.notEqual(readAsYes(need, `${offer} ${after}`, offer).status, "yes");
      assert.notEqual(proofOf(`${offer} ${after}`, need, `${offer} ${after}`, 0), "yes");
    });
  }
  test("a greeting and a second offer don't take anything back", () => {
    const reply = `Yes. ${sends} ${open}`;
    assert.equal(proofOf(sends, LOAD, reply, 0, [], [LOAD, NIGHT]), "yes");
    assert.equal(proofOf(open, NIGHT, reply, 0, [], [LOAD, NIGHT]), "yes");
  });
});

describe("T9.64 on 240 replies that another model wrote, before anyone had read them", () => {
  const { sets } = JSON.parse(readFileSync(new URL("../fixtures/replies.json", import.meta.url), "utf8"));
  const replies = sets.flatMap((set) => set.replies);
  /** The best that any sentence of the reply can get, or the whole of it. */
  const isYes = ({ need, reply }) =>
    [reply, ...sentencesOf(reply)].some((quote) => proofOf(quote, need, reply, 0) === "yes");
  test("none of the 120 that don't meet the need is a yes", () => {
    const wrong = replies.filter(({ meets }) => !meets);
    assert.equal(wrong.length, 120);
    assert.deepEqual(wrong.filter(isYes), []);
  });
  test("few of the 120 that do are one: sales talk adds words, or sentences, that code doesn't know", () => {
    assert.equal(replies.filter(({ meets }) => meets).filter(isYes).length, 1);
  });
});

describe("T9.64 what code can't check is shown as the company's word", () => {
  const need = readAsYes("data must stay in India", "Your data stays in Mumbai, in India.");
  const name = () => "Oxmere";
  test("the page says so, with the sentence", () => {
    assert.deepEqual(aboutNeed(need, name), {
      label: "Read it yourself",
      said: "Only if you read this as a yes, from Oxmere",
      quote: "Your data stays in Mumbai, in India.",
      note: "",
    });
  });
  test("it counts as open: no tick, a line under the headline, and something to ask", () => {
    const { drill } = CASES.find(({ verdict }) => verdict === "holds");
    const finished = { ...drill, names: {}, result: judge(drill) };
    const more = { supplier: finished.backup, isNamed: true, stopped: null };
    const about = (needs) =>
      explain(finished, {
        ...{ open: [], ruledOut: [], settled: [], questions: [], models: [] },
        needs: needs.map((one) => ({ ...one, ...more })),
      });
    const enough = readAsYes(LOAD, "You can send 60,000 codes an hour.");
    const tooLittle = readAsYes(LOAD, "You can send 600 codes an hour.");
    const words = about([enough, need]);
    assert.deepEqual([words.label, words.causes.length, words.mark], ["Conditionally", 1, "not_known"]);
    assert.ok(words.askNext.some((line) => line.includes('said about "data must stay in India"')));
    assert.equal(about([enough]).label, "Yes");
    assert.deepEqual(
      about([tooLittle, enough, need]).causes.map(({ label }) => label),
      ["Unknown", "Conditionally"],
    );
  });
  test("the conclusion never puts it among the needs that they say yes to", () => {
    const text = conclusion({ note: "a note", supplier: HOST, needs: [need], replies: [{ reply: "Yes." }] }, name);
    assert.equal(
      text,
      `On "data must stay in India" they seem to say yes, but code can't check it. Read the reply before you rely on it.`,
    );
  });
});

describe("T9.65 a headline names what good news hangs on", () => {
  const headlineOf = (part) => {
    const { drill } = CASES.find(({ name }) => name.includes(part));
    return explain({ ...drill, names: { "t.example": "Telecom T" }, result: judge(drill) }).headline;
  };
  test("only the backup states the link", () => {
    assert.equal(headlineOf("only the backup states the link"), "Stays up if Cloud X fails, on backup.example's word");
  });
  test("both sides state it", () => {
    assert.equal(headlineOf("both the backup and its telecom state the link"), "Stays up if Cloud X fails");
  });
  test("the telecom's own cloud says nothing", () => {
    assert.equal(
      headlineOf("the same when that company was asked and stayed silent"),
      "Stays up if Cloud X fails, on backup.example's word, as long as cloud-y.example stays up",
    );
  });
});
