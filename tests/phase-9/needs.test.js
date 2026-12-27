// Step C of phase 9: code keeps the list of needs and sets every status. No model takes part here, so
// these tests play a model that forgets, shortens and misquotes.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { MAX_QUESTION, Needs } from "../../sites/fallback/needs.js";

const NOTE = "We send 25,000 codes an hour, mostly on Saturday night";
const AMOUNT = "25,000 codes an hour";
const TIME = "mostly on Saturday night";
const BACKUP = "backup.example";
const TELECOM = "telecom.example";
const BACKUP_SAYS =
  "New standby customers can send up to 10,000 codes an hour. We can add more if our telecom has room. We switch customers on at any hour.";
const TELECOM_SAYS = "Any customer can add 20,000 texts an hour at once. Our desk is closed at weekends.";

const texts = (needs) => needs.list.map(({ text }) => text);
const statuses = (needs) => needs.list.map(({ status }) => status);

/** A challenge up to the backup's reply. */
function afterFirstReply({ note = NOTE, parts = [AMOUNT, TIME], reply = BACKUP_SAYS } = {}) {
  const needs = new Needs(note);
  needs.split(parts);
  needs.asked(BACKUP, needs.question);
  if (reply !== null) needs.replied(BACKUP, reply);
  return needs;
}

/** The same, up to the telecom's reply. */
function afterBothReplies({ passedOn = [1, 2], question, reply = TELECOM_SAYS, ...first } = {}) {
  const needs = afterFirstReply(first);
  needs.passOn(TELECOM, passedOn);
  needs.asked(TELECOM, question ?? "Can a customer add 15,000 texts an hour at once, on a Saturday night?");
  if (reply !== null) needs.replied(TELECOM, reply);
  return needs;
}

describe("the note is split and nothing gets lost", () => {
  const split = (note, parts) => {
    const needs = new Needs(note);
    needs.split(parts);
    return texts(needs);
  };

  test("the model's parts are kept when they are the user's own words", () => {
    assert.deepEqual(split(NOTE, [AMOUNT, TIME]), [AMOUNT, TIME]);
    assert.deepEqual(split(NOTE, ["25,000 CODES  an hour", TIME]), [AMOUNT, TIME], "in the note's own spelling");
  });
  test("a day or an amount that the model leaves out becomes a need of its own", () => {
    assert.deepEqual(split(NOTE, [AMOUNT]), [AMOUNT, TIME]);
    assert.deepEqual(split(NOTE, [TIME]), [TIME, "We send 25,000 codes an hour"]);
    assert.deepEqual(split("Start at 02:00 and send 5000 texts", ["send 5000 texts"]), [
      "send 5000 texts",
      "Start at 02:00",
    ]);
  });
  test("a part that isn't in the note doesn't count, so what it stood for is added", () => {
    assert.deepEqual(split(NOTE, ["52,000 codes an hour", TIME]), [TIME, "We send 25,000 codes an hour"]);
  });
  test("one part with an amount and a day in it is two needs", () => {
    assert.deepEqual(split(NOTE, [NOTE]), ["We send 25,000 codes an hour", TIME]);
    const together = "We send 25,000 codes every Saturday night";
    assert.deepEqual(split(together, [together]), [together, "Saturday night"]);
  });
  test("the same words twice are one need", () => {
    assert.deepEqual(split(NOTE, [AMOUNT, AMOUNT, TIME]), [AMOUNT, TIME]);
  });
  test("a clause that is in no need is given back, so the page can say so", () => {
    const needs = new Needs("We are a small bank. Our texts must carry our own sender name");
    needs.split(["our own sender name"]);
    assert.deepEqual(texts(needs), ["our own sender name"]);
    assert.deepEqual(needs.leftOut, ["We are a small bank"]);
  });
  test("a model that never splits the note still leaves every need", () => {
    assert.deepEqual(texts(new Needs(NOTE)), ["We send 25,000 codes an hour", TIME]);
    assert.deepEqual(texts(new Needs("Our own sender name")), ["Our own sender name"]);
  });
  test("with no note there is one need, and the question asks about it", () => {
    const needs = new Needs("");
    needs.split(["100,000 codes an hour"]);
    assert.equal(needs.list.length, 1);
    assert.match(needs.question, /What most often stops a new standby customer/);
  });
});

describe("the first question", () => {
  test("holds every need in the user's words, and fits", () => {
    const { question } = new Needs(NOTE);
    assert.ok(question.includes("25,000 codes an hour") && question.includes(TIME) && question.length <= MAX_QUESTION);
  });
  test("a need that doesn't fit, or that the model takes out, is not asked", () => {
    const needs = new Needs(NOTE);
    needs.split([AMOUNT, TIME]);
    needs.asked(BACKUP, "For a new standby customer: can you do 25,000 codes an hour?");
    needs.replied(BACKUP, BACKUP_SAYS);
    needs.report([{ need: 2, status: "yes", quote: "We switch customers on at any hour." }]);
    assert.equal(needs.list[1].status, "not asked");

    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const parts = days.flatMap((day) => [`${day} morning`, `${day} night`, `${day} afternoon`]);
    const many = new Needs(parts.join(", "));
    many.split(parts);
    many.asked(BACKUP, many.question);
    assert.ok(many.question.length <= MAX_QUESTION);
    assert.ok(statuses(many).includes("not asked") && statuses(many).includes("no reply"));
  });
});

describe("T9.15 'Yes' and 'no' need the company's own words", () => {
  const first = (finding, reply = BACKUP_SAYS) => {
    const needs = afterFirstReply({ reply });
    needs.report([finding]);
    return needs.list[finding.need - 1];
  };

  test("a quotation from the reply settles a need, and the page shows the whole sentence", () => {
    assert.deepEqual(first({ need: 2, status: "yes", quote: "at any hour" }), {
      ...{ text: TIME, status: "yes", by: BACKUP, quote: "We switch customers on at any hour." },
    });
    assert.equal(first({ need: 1, status: "no", quote: "up to 10,000 codes an hour" }).status, "no");
  });
  test("curly quotation marks, capitals and line breaks don't matter", () => {
    const found = first({ need: 2, status: "no", quote: "“we can’t switch\nat night”" }, "We can't switch at night.");
    assert.deepEqual([found.status, found.quote], ["no", "We can't switch at night."]);
  });
  test("without one, or with invented words, it depends", () => {
    for (const quote of ["", "Yes, always.", "We switch customers on at any time", undefined]) {
      for (const status of ["yes", "no"]) assert.equal(first({ need: 2, status, quote }).status, "depends", quote);
    }
    assert.equal(first({ need: 2, status: "yes", quote: "at" }).status, "depends", "too short to mean anything");
  });
  test("a condition can't be cut off, also when it is in the next sentence", () => {
    assert.equal(first({ need: 1, status: "yes", quote: "We can add more" }).status, "depends");
    const later = "We can do that at night. This depends on our telecom.";
    assert.equal(first({ need: 2, status: "yes", quote: "We can do that at night." }, later).status, "depends");
  });
  test("a sentence that says no can't be a yes", () => {
    const said = "Our desk is closed on Saturdays.";
    assert.equal(first({ need: 2, status: "yes", quote: said }, said).status, "depends");
  });
  test("a yes to an amount fails when the sentence names a smaller one", () => {
    assert.equal(first({ need: 1, status: "yes", quote: "up to 10,000 codes an hour" }).status, "depends");
    const enough = "You can send up to 30,000 codes an hour.";
    assert.equal(first({ need: 1, status: "yes", quote: enough }, enough).status, "yes");
  });
  test("a true sentence about something else proves nothing", () => {
    const said = "In business since 2009. A named contact for every customer. An update every 30 minutes in an outage.";
    const quotes = said.split(/(?<=\.) /);
    for (const quote of quotes) {
      for (const need of [1, 2]) assert.equal(first({ need, status: "yes", quote }, said).status, "depends", quote);
    }
    const name = afterFirstReply({ note: "Our own sender name", parts: ["Our own sender name"], reply: said });
    name.report([{ need: 1, status: "yes", quote: quotes[1] }]);
    assert.deepEqual(statuses(name), ["depends"]);
    const other = "You can send up to 30,000 codes an hour.";
    assert.equal(first({ need: 2, status: "yes", quote: other }, other).status, "depends", "an amount isn't a day");
  });
  test("opening hours are compared with the day and time, with or without 'only'", () => {
    const isYes = (need, said) => {
      const needs = afterFirstReply({ note: need, parts: [need], reply: said });
      needs.report([{ need: 1, status: "yes", quote: said }]);
      return needs.list[0].status === "yes";
    };
    const office = "Our desk is open from 08:00 to 18:00, Monday to Friday only.";
    assert.ok(isYes("on a Friday afternoon", office));
    assert.ok(isYes("on Fridays at 5 pm", "We are open Monday through Friday, 8 am to 6 pm."));
    assert.ok(isYes("on Sunday night", "The desk is staffed 20:00 to 06:00, Friday to Monday."), "past midnight");
    for (const need of [
      "on a Saturday morning",
      "on a Friday night",
      "at weekends",
      "Tuesday at 19:30",
      "at midnight",
    ]) {
      assert.ok(!isYes(need, office), need);
      assert.ok(!isYes(need, office.replace(" only", "")), `${need}, without "only"`);
    }
    assert.ok(
      !isYes("on a Friday", "If our telecom agrees, we are open Monday to Friday."),
      "a condition still counts",
    );
  });
  test("half of a day and time isn't enough for a yes", () => {
    const isYes = (said) => first({ need: 2, status: "yes", quote: said }, said).status === "yes";
    assert.ok(!isYes("Our support desk answers within 15 minutes, day and night."));
    assert.ok(!isYes("We can switch you on every Saturday morning."));
    assert.ok(isYes("We can switch you on during a Saturday night."));
    assert.ok(isYes("Our desk is open 24/7."));
  });
  test("no limit is enough for any amount", () => {
    const said = "There is no limit on codes.";
    assert.equal(first({ need: 1, status: "yes", quote: said }, said).status, "yes");
  });
  test("a limit on time isn't an amount to reach", () => {
    const needs = afterFirstReply({
      ...{
        note: "Codes must arrive within 5 minutes",
        parts: ["within 5 minutes"],
        reply: "Codes arrive in 2 minutes.",
      },
    });
    needs.report([{ need: 1, status: "yes", quote: "Codes arrive in 2 minutes." }]);
    assert.deepEqual(statuses(needs), ["yes"]);
  });
  test("an unknown need or status changes nothing", () => {
    const needs = afterFirstReply();
    needs.report([{ need: 9, status: "yes", quote: "at any hour" }, { need: 1, status: "fine", quote: "" }, null]);
    needs.report("nonsense");
    assert.deepEqual(statuses(needs), ["not worked out", "not worked out"]);
  });
});

test("code works out how much the company behind would have to add", () => {
  const needs = afterFirstReply();
  assert.deepEqual(needs.stillToAsk, []);
  needs.passOn(TELECOM, [1, 2, 7]);
  assert.deepEqual(needs.stillToAsk, ["15,000 more codes an hour", TIME]);
  const vague = afterFirstReply({ reply: "We can add more if our telecom has room." });
  vague.passOn(TELECOM, [1]);
  assert.deepEqual(vague.stillToAsk, [AMOUNT], "with no amount to take away, the whole need");
});

describe("T9.15 a need that was passed on is settled only by the company behind", () => {
  test("its own words count, and the supplier's don't", () => {
    const needs = afterBothReplies();
    needs.report([
      { need: 1, status: "yes", quote: "Any customer can add 20,000 texts an hour at once" },
      { need: 2, status: "yes", quote: "We switch customers on at any hour." },
    ]);
    assert.deepEqual(statuses(needs), ["yes", "depends"]);
    assert.deepEqual(
      needs.list.map(({ by }) => by),
      [TELECOM, TELECOM],
    );
    needs.report([{ need: 2, status: "no", quote: "closed at weekends" }]);
    assert.equal(needs.list[1].status, "no");
  });
  test("the two amounts together must reach what the user needs", () => {
    const needs = afterBothReplies({ reply: "Any customer can add 5,000 texts an hour at once." });
    needs.report([{ need: 1, status: "yes", quote: "can add 5,000 texts an hour" }]);
    assert.equal(needs.list[0].status, "depends");
  });
  test("a day that the second question leaves out isn't settled by its answer", () => {
    const needs = afterBothReplies({ question: "Can a customer add 15,000 texts an hour at once?" });
    needs.report([{ need: 2, status: "no", quote: "Our desk is closed at weekends." }]);
    assert.equal(needs.list[1].status, "depends");
  });
  test("when that company isn't asked, it depends on it. When it is silent, there is no reply", () => {
    const needs = afterFirstReply();
    needs.passOn(TELECOM, [1]);
    needs.report([{ need: 1, status: "yes", quote: "We can add more if our telecom has room." }]);
    assert.deepEqual([needs.list[0].status, needs.list[0].by], ["depends", TELECOM]);
    assert.deepEqual(statuses(afterBothReplies({ passedOn: [1], reply: null })), ["no reply", "not worked out"]);
  });
});

test("whatever step comes last, every need has a true status", () => {
  const split = new Needs(NOTE);
  assert.deepEqual(statuses(split), ["not asked", "not asked"]);
  assert.deepEqual(statuses(afterFirstReply({ reply: null })), ["no reply", "no reply"]);
  assert.deepEqual(statuses(afterFirstReply()), ["not worked out", "not worked out"]);
  assert.deepEqual(statuses(afterBothReplies()), ["not worked out", "not worked out"]);
  const needs = afterFirstReply();
  needs.report([{ need: 1, status: "nobody knows", quote: "" }]);
  assert.deepEqual(statuses(needs), ["nobody knows", "not worked out"]);
});
