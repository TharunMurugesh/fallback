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
  "New standby customers can send up to 10,000 codes an hour. That is already set aside for us at our telecom. We can add more if our telecom has room. We switch customers on at any hour.";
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
function afterBothReplies({ passedOn = [1, 2], question, reply = TELECOM_SAYS, supplierSays, ...first } = {}) {
  const needs = afterFirstReply({ ...first, reply: supplierSays });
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
  test("a night team isn't a time", () => {
    const needs = afterFirstReply({
      note: "Our night team speaks Portuguese, so support must too",
      reply: "Our desk is open from 08:00 to 18:00, Monday to Friday.",
    });
    needs.split(["Our night team speaks Portuguese"]);
    needs.report([{ need: 1, status: "nobody knows", quote: "" }]);
    assert.deepEqual(statuses(needs), ["nobody knows"]);
    assert.doesNotMatch(new Needs("Our night team speaks Portuguese").question, /At which hours/);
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
  test("T9.66 a part that must be so is asked, whatever the model left out", () => {
    const cases = [
      [
        "We handle approximately 275 pallets each day. Our night team speaks only Portuguese, so support must do the same.",
        ["approximately 275 pallets each day"],
        ["approximately 275 pallets each day", "Our night team speaks only Portuguese, so support must do the same"],
      ],
      [
        "Our night team only speaks Portuguese, so support has to as well.",
        ["support has to as well"],
        ["Our night team only speaks Portuguese, so support has to as well"],
      ],
      [
        "We send 9,000 codes an hour. All our data has to stay in Switzerland. We can't go live without an audit report.",
        ["9,000 codes an hour"],
        ["9,000 codes an hour", "All our data has to stay in Switzerland", "We can't go live without an audit report"],
      ],
      [
        "Before we rely on anyone, we must see their latest audit report.",
        ["see their latest audit report"],
        ["see their latest audit report"],
      ],
      [
        "We store 275 pallets a day. Some of our goods are frozen and have to stay frozen.",
        ["275 pallets a day"],
        ["275 pallets a day", "Some of our goods are frozen and have to stay frozen"],
      ],
    ];
    for (const [note, parts, wanted] of cases) assert.deepEqual(split(note, parts), wanted, note);
  });
  test("T9.78 a need doesn't start with the word that joined it to the one before", () => {
    const note = "We must be switched on within an hour, and we send 25,000 codes an hour";
    const wanted = ["We must be switched on within an hour", "we send 25,000 codes an hour"];
    assert.deepEqual(split(note, [wanted[0], "and we send 25,000 codes an hour"]), wanted);
    assert.deepEqual(split(note, [...wanted, "and we send 25,000 codes an hour"]), wanted, "one need, asked twice");
    assert.deepEqual(split("But only on Sundays", ["But only on Sundays"]), ["only on Sundays"]);
    for (const kept of ["Android phones only", "so many codes that a telecom would notice"]) {
      assert.deepEqual(split(kept, [kept]), [kept]);
    }
  });
  test("T9.66 who the visitor is, and 'if we switch', are never asked. The page shows them", () => {
    const cases = [
      ["We are Secret Bank Ltd, and it must stay in India. We send 9,000 codes an hour", ["We are Secret Bank Ltd"]],
      ["If we have to switch, it will be on a Sunday morning", ["If we have to switch"]],
      ["We send 9,000 codes an hour. Thanks for your help", ["Thanks for your help"]],
    ];
    for (const [note, wanted] of cases) {
      const needs = new Needs(note);
      needs.split(["9,000 codes an hour", "on a Sunday morning"]);
      assert.deepEqual(needs.leftOut, wanted, note);
      assert.ok(!wanted.some((part) => needs.question.includes(part)), needs.question);
    }
  });
  test("T9.66 without a usable list from the model, code doesn't make a need of who the visitor is", () => {
    assert.deepEqual(split("Hi, I'm Priya from Secret Bank. We must have support in Tamil.", []), [
      "We must have support in Tamil",
    ]);
    assert.deepEqual(split("We are Secret Bank Ltd", []), ["We are Secret Bank Ltd"]);
  });
  test("a word that 'and' joins to a need stays with it, and a need of its own doesn't", () => {
    const note = "We need texts in hindi and tamil, and voice calls and reports by email";
    const needs = new Needs(note);
    needs.split(["texts in hindi", "voice calls"]);
    assert.deepEqual(
      needs.list.map(({ text }) => text),
      ["texts in hindi and tamil", "voice calls", "reports by email"],
    );
    assert.deepEqual(needs.leftOut, []);
    needs.split(["texts in hindi", "tamil"]);
    assert.deepEqual(
      needs.list.map(({ text }) => text),
      ["texts in hindi", "tamil", "voice calls", "reports by email"],
    );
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

describe("a question that a model copied", () => {
  const isAsked = (question, note = TIME) => {
    const needs = new Needs(note);
    needs.asked(BACKUP, question);
    return needs.list[0].status !== "not asked";
  };
  test("can differ in a small word", () => {
    const note = "If we ever switch, it will be on a Saturday morning";
    assert.ok(isAsked("Can you do this? If we ever switch, it will be a Saturday morning", note));
  });
  test("can't lose or change a day, an amount or a word that matters", () => {
    const note = "Our own sender name on 25,000 codes";
    assert.ok(isAsked("Can we use our own sender name, on all 25,000 codes?", note));
    assert.ok(!isAsked("Can we use our own sender name, on all 20,000 codes?", note));
    assert.ok(!isAsked("Can we use our own name, on all 25,000 codes?", note));
    assert.ok(!isAsked("Is it mostly on Saturday?"));
  });
});

test("a day or time is also asked about in plain words, and an amount alone isn't", () => {
  assert.match(new Needs(NOTE).question, /At which hours can you switch a new customer on\?$/);
  assert.doesNotMatch(new Needs("25,000 codes an hour").question, /At which hours/);
});

describe("T9.15 code compares opening hours itself", () => {
  const DESK = "Our desk is open from 08:00 to 18:00, Monday to Friday only.";
  const said = (note, reply, status, quote) => {
    const needs = afterFirstReply({ note, parts: [note], reply });
    needs.report([{ need: 1, status, quote }]);
    return needs.list[0];
  };
  test("hours that rule the time out make it a no, whatever the model doubted", () => {
    const reply = `I don't know. My facts only state this: ${DESK}`;
    for (const status of ["nobody knows", "depends"]) {
      for (const time of ["on a Sunday morning", "on a Thursday night", "at weekends", "on Friday at 7 pm"]) {
        assert.equal(said(time, reply, status, "I don't know.").status, "no", `${status}, ${time}`);
      }
    }
    assert.match(said("on a Sunday morning", reply, "nobody knows", "").quote, /08:00 to 18:00, Monday to Friday/);
  });
  test("hours that cover it prove a yes, but only one that a model gave", () => {
    const reply = `${DESK} Since Thursday falls within these hours, we can support you.`;
    const quote = "Since Thursday falls within these hours, we can support you.";
    assert.deepEqual(
      [said("on a Thursday morning", reply, "yes", quote)].map(({ status, quote }) => [status, quote]),
      [["says so", DESK]],
      "code can't tell what the other sentence about Thursday means",
    );
    assert.equal(said("on a Thursday morning", DESK, "yes", DESK).status, "yes");
    assert.equal(
      said("on a Thursday morning", `${DESK} We can support you.`, "yes", "We can support you.").status,
      "says so",
      "the other sentence proves nothing by itself",
    );
    assert.equal(said("on a Thursday morning", reply, "nobody knows", "").status, "nobody knows");
    assert.equal(said("on a Thursday morning", reply, "yes", "Of course we can.").status, "depends", "invented");
    const condition = `${DESK} We can support you on a Thursday if we have staff.`;
    assert.equal(said("on a Thursday morning", condition, "yes", "We can support you on a Thursday").status, "depends");
  });
  test("hours that aren't clear decide nothing", () => {
    const unclear = [
      "Invoices are sent from 08:00 to 18:00, Monday to Friday.",
      `${DESK} We can switch you on at any hour.`,
      `${DESK} Our night desk is staffed 20:00 to 06:00, Friday to Monday.`,
      "If our telecom agrees, our desk is open Monday to Friday.",
      "Our desk is open on most days.",
    ];
    for (const reply of unclear) {
      assert.equal(said("on a Sunday morning", reply, "nobody knows", "").status, "nobody knows", reply);
    }
    assert.equal(said("at midnight", "Our desk is open Monday to Friday.", "depends", "").status, "depends");
  });
});

describe("T9.36 code compares a waiting time with the time the user has", () => {
  const SOON = "We must be switched on within an hour";
  const QUEUE =
    "When an outage hits many firms at once, we switch customers on in turn, so a new one waits about two hours.";
  const said = (reply, status = "nobody knows", note = SOON) => {
    const needs = afterFirstReply({ note, parts: [note], reply });
    needs.report([{ need: 1, status, quote: reply }]);
    return needs.list[0];
  };
  test("a longer wait is a no, whatever the model made of it", () => {
    for (const status of ["yes", "depends", "nobody knows"]) {
      const { status: found, quote, by } = said(`We are open to all. ${QUEUE}`, status);
      assert.deepEqual([found, quote, by], ["no", QUEUE, BACKUP], status);
    }
    assert.equal(said("Going live takes 90 minutes.", "yes", "We need to be live in 60 minutes").status, "no");
    assert.equal(said("Moving your traffic takes half an hour.", "yes", "Move us within 20 minutes").status, "no");
  });
  test("the supplier's own no stands when another sentence depends on the company behind", () => {
    const reply = `We can switch you on at any hour, if our telecom's desk is open. ${QUEUE}`;
    const needs = afterFirstReply({ note: SOON, parts: [SOON], reply });
    needs.passOn(TELECOM, [1], "Umberfell Telecom Business texts text delivery");
    assert.deepEqual(needs.stillToAsk, [], "there is nothing left to ask the telecom");
    needs.report([{ need: 1, status: "depends", quote: "if our telecom's desk is open" }]);
    assert.deepEqual([needs.list[0].status, needs.list[0].by], ["no", BACKUP]);
  });
  test("a time limit that the model cuts off gets its clause back, or nobody could tell what it is about", () => {
    const needs = new Needs("We must be switched on within an hour, and we send about 8,000 codes an hour.");
    needs.split(["within an hour", "8,000 codes an hour"]);
    assert.deepEqual(texts(needs), [SOON, "8,000 codes an hour"]);
    needs.split(["switched on within an hour"]);
    assert.equal(texts(needs)[0], "switched on within an hour", "it says what it is about");
  });
  test("a wait that is short enough can be a yes, and one that may be too long can't", () => {
    assert.equal(said("Switching you on takes about 30 minutes.", "yes").status, "yes");
    assert.equal(said("We switch you on within two hours.", "yes").status, "depends");
    assert.equal(said("Switching you on takes up to 2 hours.", "yes").status, "depends");
  });
  test("a time about something else, or one with a condition, rules nothing out", () => {
    for (const reply of [
      "Registering a new sender name takes about a week.",
      "During an outage we post updates every 30 minutes for two days.",
      "If you sign today, switching you on takes two hours.",
    ]) {
      assert.equal(said(reply).status, "nobody knows", reply);
    }
    assert.equal(
      said("You wait two hours to be switched on.", "nobody knows", "25,000 codes an hour").status,
      "nobody knows",
    );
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
      ...{ text: TIME, status: "says so", by: BACKUP, quote: "We switch customers on at any hour." },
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
  test("T9.76 then it is marked as our mistake, and not as a company that nobody asked", () => {
    for (const status of ["yes", "no", "depends"]) {
      assert.equal(first({ need: 2, status, quote: "Yes, always." }).isMisquoted, true, status);
    }
    assert.equal(first({ need: 2, status: "nobody knows", quote: "" }).isMisquoted, undefined);
    assert.equal(first({ need: 1, status: "yes", quote: "We can add more" }).isMisquoted, undefined, "really said");
    const notAskedTheTime = afterBothReplies({ passedOn: [2], question: "Can a customer add 15,000 texts?" });
    notAskedTheTime.report([{ need: 2, status: "yes", quote: "Yes, always." }]);
    const [, time] = notAskedTheTime.list;
    assert.deepEqual([time.status, time.by, time.isMisquoted], ["depends", TELECOM, undefined]);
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
    const isFor = (said) => first({ need: 1, status: "yes", quote: said }, said).status;
    assert.equal(isFor("There is no limit on codes for new customers."), "yes");
    assert.equal(isFor("There is no limit on codes."), "says so", "it doesn't say for whom");
  });
  test("a limit on time isn't an amount to reach", () => {
    const needs = afterFirstReply({
      ...{
        note: "Codes must arrive within 5 minutes",
        parts: ["within 5 minutes"],
        reply: "Your codes are there in 2 minutes.",
      },
    });
    needs.report([{ need: 1, status: "yes", quote: "Your codes are there in 2 minutes." }]);
    assert.deepEqual(statuses(needs), ["yes"]);
  });
  test("an unknown need or status changes nothing", () => {
    const needs = afterFirstReply();
    needs.report([{ need: 9, status: "yes", quote: "at any hour" }, { need: 1, status: "fine", quote: "" }, null]);
    needs.report("nonsense");
    assert.deepEqual(statuses(needs), ["not worked out", "not worked out"]);
  });
});

describe("a dependency that the model missed", () => {
  const reply =
    "We can switch you on at any hour if our telecom's desk is open. You can use your own name if we agree.";
  const passedOn = (job) => {
    const note = "Our own sender name, on a Saturday night";
    const needs = afterFirstReply({ note, parts: ["Our own sender name", "on a Saturday night"], reply });
    needs.passOn(TELECOM, [], job);
    return needs.stillToAsk;
  };
  test("is passed on when the reply's condition names that company's job", () => {
    assert.deepEqual(passedOn("Umber Telecom, for text delivery"), [
      "your opening hours, and whether they cover Saturday night",
    ]);
  });
  test("isn't when it is about another company", () => {
    assert.deepEqual(passedOn("Marley Hosting, for servers"), []);
  });
});

test("T9.66 'once' and 'as long as' hand a need over like 'if' does, and only the need that they are about", () => {
  const job = "Umber Networks, business phone lines, for phone lines";
  for (const word of ["if", "once", "as long as", "provided"]) {
    const needs = afterFirstReply({
      note: "We get 7 calls a minute. We switch on a Friday afternoon",
      parts: ["7 calls a minute", "on a Friday afternoon"],
      reply: `We can switch you on at any hour ${word} our phone network's desk is open. You can get up to 120 calls an hour.`,
    });
    needs.passOn(TELECOM, [], job);
    assert.deepEqual(needs.stillToAsk, ["your opening hours, and whether they cover Friday afternoon"], word);
  }
});

test("T9.39 an offer in another unit that is enough by the sum is never a 'no'", () => {
  const statusFor = (reply) => {
    const needs = afterFirstReply({ note: "We store 300 pallets a day", parts: ["300 pallets a day"], reply });
    needs.report([{ need: 1, status: "no", quote: reply }]);
    return needs.list[0];
  };
  const enough = statusFor("You can store up to 17 pallets an hour from the first day.");
  assert.equal(enough.status, "depends");
  assert.match(enough.note, /300 a day is about 12\.5 an hour on average/);
  assert.equal(statusFor("You can store up to 5 pallets an hour from the first day.").status, "no");
  assert.equal(statusFor("We can't store more than 17 pallets an hour, and none for new customers.").status, "no");
});

test("code works out how much the company behind would have to add", () => {
  const needs = afterFirstReply();
  assert.deepEqual(needs.stillToAsk, []);
  needs.passOn(TELECOM, [1, 2, 7]);
  assert.deepEqual(needs.stillToAsk, [
    "15,000 more codes an hour",
    "your opening hours, and whether they cover Saturday night",
  ]);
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
    assert.deepEqual(statuses(needs), ["says so", "depends"]);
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
  test("when that company isn't asked, it depends on it. When it is silent, the supplier's words stand", () => {
    const needs = afterFirstReply();
    needs.passOn(TELECOM, [1]);
    needs.report([{ need: 1, status: "yes", quote: "We can add more if our telecom has room." }]);
    assert.deepEqual([needs.list[0].status, needs.list[0].by], ["depends", TELECOM]);
    const silent = afterBothReplies({ passedOn: [1], reply: null });
    assert.deepEqual(statuses(silent), ["depends", "not worked out"]);
    assert.deepEqual(
      [silent.list[0].by, silent.list[0].quote],
      [BACKUP, "New standby customers can send up to 10,000 codes an hour."],
    );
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
  // The model left the second one out, so code shows the sentence about it (T9.88).
  assert.deepEqual(statuses(needs), ["nobody knows", "depends"]);
  assert.equal(needs.list[1].quote, "We switch customers on at any hour.");
});

describe("T9.40 a second company is asked only when the supplier's reply leaves it something", () => {
  const JOB = "Umberfell Telecom Business texts text delivery";
  const isAsked = (reply, job = JOB, note = "Our customers' data has to stay in India") =>
    afterFirstReply({ note, parts: [note], reply }).passOn(TELECOM, [1], job);

  for (const reply of [
    "We can add more if our telecom has room.",
    "Message templates are approved by our telecom, not by us.",
    "Which card types we can take is up to our bank.",
    "We can arrange a pickup whenever our courier's depot is open.",
    "Our telecom decides that.",
    "That depends on the telecom network.",
  ]) {
    test(`it is after "${reply}"`, () => assert.equal(isAsked(reply), true));
  }
  for (const reply of [
    "All customer data is stored in Frankfurt, Germany.",
    "I don't know.",
    "I don't know whether our telecom can.",
    "You can follow every message through our dashboard.",
    "A new customer is live within 90 minutes, provided the contract is already signed.",
    "Setting you up depends on our own team.",
  ]) {
    test(`it isn't after "${reply}"`, () => assert.equal(isAsked(reply), false));
  }
  test("when it isn't, the supplier's own answer stands", () => {
    const note = "Our customers' data has to stay in India";
    const reply = "All customer data is stored in Frankfurt, Germany.";
    const needs = afterFirstReply({ note, parts: [note], reply });
    assert.equal(needs.passOn(TELECOM, [1], JOB), false);
    needs.report([{ need: 1, status: "no", quote: reply }]);
    assert.deepEqual([needs.list[0].status, needs.list[0].by], ["no", BACKUP]);
  });
  test("an amount that the supplier covers by itself isn't passed on with the rest", () => {
    const note = "We take about 3,000 card payments an hour, and most customers pay with RuPay cards";
    const reply =
      "New customers can take up to 5,000 payments an hour. Which card types we can take is up to our bank.";
    const needs = afterFirstReply({ note, parts: note.split(", and "), reply });
    needs.passOn("bank.example", [1, 2], "Stanmarsh Bank, for processing cards");
    assert.deepEqual(needs.stillToAsk, ["most customers pay with RuPay cards"]);
  });
  test("a company behind that doesn't know never replaces what the supplier said", () => {
    const needs = afterBothReplies({ passedOn: [1], reply: "I don't know." });
    needs.report([{ need: 1, status: "nobody knows", quote: "I don't know." }]);
    assert.deepEqual([needs.list[0].status, needs.list[0].by], ["depends", BACKUP]);
    assert.match(needs.list[0].quote, /up to 10,000 codes an hour/);
  });
  // A live reply of 31 December. The page quoted its first sentence, about codes, for both needs.
  test("when neither company knows, the page says so, and quotes nothing that is about something else", () => {
    const parts = ["Our data must stay in India", "we need support in Tamil"];
    const needs = afterBothReplies({
      note: parts.join(" and "),
      parts,
      question: "Can you ensure our data stays in India and provide support in Tamil?",
      reply: "I don't know.",
      supplierSays:
        "New standby customers can send up to 10,000 codes an hour, and we can add more within the hour if our telecom has room. I don't know if your data can stay in India or if we provide support in Tamil.",
    });
    needs.report([1, 2].map((need) => ({ need, status: "nobody knows", quote: "I don't know." })));
    assert.deepEqual(statuses(needs), ["nobody knows", "nobody knows"]);
    for (const { quote } of needs.list) assert.doesNotMatch(quote, /codes/);
  });
});

test("an amount that a supplier only says it doesn't know about is no offer", () => {
  const needs = afterFirstReply({
    note: "60,000 codes an hour",
    parts: ["60,000 codes an hour"],
    reply:
      "New standby customers can send up to 10,000 codes an hour. I don't know if we can send 60,000 codes an hour. We can add more if our telecom has room.",
  });
  needs.passOn(TELECOM, [1]);
  assert.deepEqual(needs.stillToAsk, ["50,000 more codes an hour"]);
});

describe("when we can be switched on while the failed company is down", () => {
  const statusOf = (reply) => {
    const needs = new Needs("", "Cloud X");
    needs.asked(BACKUP, needs.question);
    needs.replied(BACKUP, reply);
    needs.report(needs.list.map((_, index) => ({ need: index + 1, status: "yes", quote: reply })));
    return needs.list.at(-1).status;
  };
  // Broken on purpose, this check was missed by every test on 31 December.
  test("only at certain hours is no plain yes", () => {
    assert.equal(statusOf("We switch you on while Cloud X is down, Monday to Friday from 09:00 to 18:00."), "depends");
  });
  test("in 90 days isn't a yes either", () => {
    assert.notEqual(statusOf("We switch you on while Cloud X is down in 90 days."), "yes");
    assert.notEqual(statusOf("We switch you on while Cloud X is down from week six."), "yes");
  });
  test("at any hour is", () => {
    assert.equal(statusOf("We switch you on at any hour, also while Cloud X is down."), "yes");
    assert.equal(statusOf("We switch you on within an hour, every day, also while Cloud X is down."), "yes");
  });
});
