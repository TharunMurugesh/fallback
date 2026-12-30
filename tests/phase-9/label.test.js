// The label answers "Will this backup work for you?". Every case that was agreed has a test here, with the cause it
// shows. Fixed rules make it, and nothing that an agent finds can raise it (FR-99).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { doubtsAbout } from "../../sites/fallback/challenges.js";
import { judge } from "../../sites/fallback/core/judge.js";
import { LABELS, labelOf, worstOf } from "../../sites/fallback/label.js";
import { stepsOf } from "../../sites/fallback/recording.js";
import { reportText } from "../../sites/fallback/report.js";
import { explain, labelLines } from "../../sites/fallback/words.js";

const [MAIN, BACKUP, TELECOM, CLOUD_Y] = ["main.example", "backup.example", "t.example", "cloud-y.example"];
const NAMES = {
  "cloud-x.example": "Cloud X",
  "fake.example": "Umberfell",
  [MAIN]: "Mottlecode",
  [BACKUP]: "Quillping",
  [TELECOM]: "Umberfell",
  [CLOUD_Y]: "Cloud Y",
};
const TODAY = "2026-12-30";

const needing = (...hosts) =>
  hosts.map((host) => ({ for: "x", any_of: [{ host, name: NAMES[host] }], switch_minutes: 0 }));
const answer = (says, needs, more = {}) => ({
  format: "fallback-answer/1",
  question: { drill: "d1", failure: "cloud-x.example", lasts_minutes: 240 },
  answer: says,
  reviewed_on: "2026-11-01",
  hosting: "own",
  ...(needs && { needs }),
  ...more,
});
const works = (...hosts) => answer("works", hosts.length > 0 ? needing(...hosts) : undefined);

/** A drill that ends in "holds", unless `answers` says otherwise. */
function drill(answers = {}, more = {}) {
  const input = {
    question: {
      ...{ drill: "d1", failure: "cloud-x.example", failure_name: "Cloud X" },
      ...{ lasts_minutes: 240, accept_minutes: 120, today: TODAY },
    },
    ...{ main: MAIN, backup: BACKUP },
    answers: {
      [MAIN]: answer("stops", needing("cloud-x.example")),
      ...{ [BACKUP]: works(TELECOM), [TELECOM]: works() },
      ...answers,
    },
    ...more,
  };
  return { ...input, names: NAMES, number: 1, result: judge(input) };
}

const need = (text, status, quote = "", more = {}) => ({ text, status, by: BACKUP, quote, ...more });
let lastId = 0;
/** One finished challenge of the backup. */
const challenge = (needs, more = {}) => ({
  ...{ id: `c${++lastId}`, number: 1, supplier: BACKUP, note: "a note", handover: "", leftOut: [], notAsked: [] },
  replies: [{ host: BACKUP, question: "Can you?", asked_at: "2026-12-30T10:00:00.000Z", reply: "Yes." }],
  ...{ needs, stopped: null, error: null, model: "@cf/google/gemma", modelCalls: 5, date: TODAY, status: "open" },
  ...more,
});
const after = (finished, ...entries) => explain(finished, doubtsAbout(entries, 1));
const found = (...needs) => after(drill(), challenge(needs));

const LOAD = "60,000 codes an hour";
const NIGHT = "Saturday night";
const SENDER = "our own sender name";
const AUDIT = "an audit report";

/** What happened, the label, and the start of the cause that must be shown. The numbers are those of the build plan. */
const ROWS = {
  "1 the backup goes down too": [
    () => explain(drill({ [BACKUP]: answer("stops", needing("cloud-x.example")) })),
    "No",
    "Quillping says it stops if Cloud X fails.",
  ],
  "2 it comes back too late": [
    () => explain(drill({ [BACKUP]: answer("recovers", needing(TELECOM), { back_after_minutes: 360 }) })),
    "No",
    "Quillping says it is back after 6 h. You accept 2 hours.",
  ],
  "3 a company it needs says the opposite": [
    () => explain(drill({ [TELECOM]: answer("stops") })),
    "No",
    "Quillping says it keeps working, but Umberfell, which it needs, says it stops.",
  ],
  "4 it refuses a need": [
    () => found(need(LOAD, "no", "Our maximum is 10,000 codes an hour.")),
    "No",
    `"${LOAD}": Quillping says no. "Our maximum is 10,000 codes an hour."`,
  ],
  "5 its hours don't cover the need": [
    () => found(need(NIGHT, "no", "Our desk is closed at weekends.")),
    "No",
    `"${NIGHT}": Quillping says no. "Our desk is closed at weekends."`,
  ],
  "6 the wait is too long": [
    () => found(need("switched on within an hour", "no", "A new customer waits about two hours.")),
    "No",
    `"switched on within an hour": Quillping says no. "A new customer waits about two hours."`,
  ],
  "7 the visitor ruled it out": [
    () => after(drill(), challenge([need("its sign-in", "depends")], { status: "ruled out" })),
    "No",
    `You ruled out Quillping over "its sign-in".`,
  ],
  "8 no answer": [() => explain(drill({ [BACKUP]: { missing: "no answer" } })), "Unknown", "Quillping didn't answer."],
  "9 the site doesn't support drills": [
    () => explain(drill({ [BACKUP]: { missing: "no format" } })),
    "Unknown",
    "Quillping's site doesn't answer drills yet.",
  ],
  "10 it doesn't know": [
    () => explain(drill({ [BACKUP]: answer("unknown") })),
    "Unknown",
    "Quillping says it doesn't know.",
  ],
  "11 it won't say": [() => explain(drill({ [BACKUP]: answer("declined") })), "Unknown", "Quillping won't say."],
  "12 its answer can't be used": [
    () => explain(drill({ [BACKUP]: { ...works(TELECOM), reviewed_on: "2027-02-30" } })),
    "Unknown",
    "Quillping gave a review date that isn't valid.",
  ],
  "13 its answer is old": [
    () => explain(drill({ [BACKUP]: { ...works(TELECOM), reviewed_on: "2025-01-01" } })),
    "Unknown",
    "Quillping last reviewed its answer over a year ago.",
  ],
  "14 the visitor didn't ask it": [
    () => explain(drill({ [BACKUP]: { missing: "not asked" } })),
    "Unknown",
    "You chose not to ask Quillping.",
  ],
  "15 it doesn't name who it needs": [
    () => explain(drill({ [BACKUP]: works() })),
    "Unknown",
    "Quillping doesn't say which companies it needs.",
  ],
  "16 its list is incomplete": [
    () => explain(drill({ [BACKUP]: { ...works(TELECOM), needs_left_out: true } })),
    "Unknown",
    "Quillping says it needs more companies than it lists.",
  ],
  "17 a company it needs isn't confirmed": [
    () => explain(drill({ [TELECOM]: { missing: "no answer" } })),
    "Unknown",
    "Umberfell, which Quillping needs, didn't answer.",
  ],
  "18 that company's identity is in doubt": [
    () =>
      explain(
        drill({ [BACKUP]: works("fake.example"), "fake.example": works() }, { knownNames: { [TELECOM]: "Umberfell" } }),
      ),
    "Unknown",
    "Two sites use the name Umberfell, which Quillping needs.",
  ],
  "19 its timing doesn't add up": [
    () => explain(drill({ [TELECOM]: answer("recovers", undefined, { back_after_minutes: 30 }) })),
    "Unknown",
    "Quillping says it keeps working, but that doesn't add up: Umberfell, which it needs, says it will be down for 30 min.",
  ],
  "20 no reply about a need": [
    () => found(need(SENDER, "no reply")),
    "Unknown",
    `"${SENDER}": Quillping didn't reply.`,
  ],
  "21 the company doesn't know": [
    () => found(need(AUDIT, "nobody knows")),
    "Unknown",
    `"${AUDIT}": Quillping doesn't know.`,
  ],
  "22 the reply doesn't settle it": [
    () => found(need(LOAD, "depends", "We can send 200,000 codes a day.", { note: "The units differ." })),
    "Unknown",
    `"${LOAD}": What Quillping said doesn't settle it. "We can send 200,000 codes a day." The units differ.`,
  ],
  "23 it sounds like yes, and code can't check it": [
    () => found(need("data must stay in India", "says so", "Your data stays in Mumbai, in India.")),
    "Conditionally",
    `"data must stay in India": Only if you read this as a yes, from Quillping. "Your data stays in Mumbai, in India."`,
  ],
  "24 nobody was asked": [
    () => found(need(SENDER, "not asked", "", { by: null })),
    "Unknown",
    `"${SENDER}": Nobody was asked about this.`,
  ],
  "25 the agents stopped early": [
    () => after(drill(), challenge([need(SENDER, "not worked out")], { stopped: "allowance" })),
    "Unknown",
    "Not finished: today's free AI is used up.",
  ],
  "26 it needs notice": [
    () => found(need(LOAD, "depends", "More codes than that need five working days' notice.")),
    "Conditionally",
    `"${LOAD}": Only on a condition, says Quillping. "More codes than that need five working days' notice."`,
  ],
  "27 only at certain hours": [
    () =>
      found(need("switch us on while Cloud X is down", "depends", "We switch you on, on working days 09:00 to 18:00.")),
    "Conditionally",
    `"switch us on while Cloud X is down": Only on a condition, says Quillping. "We switch you on, on working days`,
  ],
  "28 another company must agree or have room": [
    () => found(need(LOAD, "depends", "We can send more codes if our telecom has room.")),
    "Conditionally",
    `"${LOAD}": Only on a condition, says Quillping. "We can send more codes if our telecom has room."`,
  ],
  "29 a company further back is silent": [
    () =>
      after(
        drill({ [TELECOM]: works(CLOUD_Y), [CLOUD_Y]: { missing: "no answer" } }),
        challenge([need(LOAD, "yes", "You can send 60,000 codes an hour.")]),
      ),
    "Conditionally",
    "Only if Cloud Y stays up. It didn't answer.",
  ],
  "30 it rests on what the visitor typed in": [
    () =>
      after(
        drill({ [BACKUP]: { ...works(TELECOM), from: "user" } }),
        challenge([need(LOAD, "yes", "You can send 60,000 codes an hour.")]),
      ),
    "Conditionally",
    "Only if what you entered about Quillping is right.",
  ],
};

describe("T9.68 every agreed case has its label and its cause", () => {
  for (const [name, [run, label, cause]] of Object.entries(ROWS)) {
    test(name, () => {
      const words = run();
      assert.equal(words.label, label);
      const shown = words.causes.find(({ text }) => text.startsWith(cause));
      assert.ok(shown, `${cause}\nis not in\n${words.causes.map(({ text }) => text).join("\n")}`);
      assert.equal(shown.label, label);
    });
  }
  test("31 it stays up and says yes to every need", () => {
    const words = found(need(LOAD, "yes", "You can send 60,000 codes an hour."));
    assert.deepEqual([words.label, words.causes], ["Yes", []]);
    assert.equal(words.forYou, "By Quillping's own word. Nothing was tested.");
    assert.equal(words.mark, "holds");
  });
  test("32 it stays up, and nobody has checked the needs", () => {
    const words = explain(drill());
    assert.deepEqual([words.label, words.forYou], [null, "Your needs aren't checked yet."]);
    assert.equal(words.title, "Stays up if Cloud X fails, on Quillping's word");
    assert.equal(words.canCheck, true);
  });
  test("33 the main supplier stays up", () => {
    const working = drill({ [MAIN]: works(TELECOM) });
    const words = after(working, challenge([need(LOAD, "no", "Never.")], { supplier: MAIN }));
    assert.deepEqual([words.label, words.causes], [null, []]);
    assert.match(words.title, /^Backup not needed/);
    assert.equal(words.others.length, 1, "what was found is still shown");
    assert.equal(words.mark, "not_known", "so there is no tick");
  });
  test("34 a drill that isn't set up properly has no label, because it has no result", () => {
    assert.throws(() => drill({}, { backup: MAIN }), /choose two different suppliers/);
  });
});

test("T9.68 every way a challenge can stop early has its cause, and blames no company", () => {
  for (const stopped of ["allowance", "too few calls", "time", "calls", "model", "unreachable", "user", "error"]) {
    const { label, causes } = after(drill(), challenge([need(SENDER, "not worked out")], { stopped }));
    assert.equal(label, "Unknown");
    const { text } = causes.find((one) => one.text.startsWith("Not finished: "));
    assert.doesNotMatch(text, /Quillping|undefined/, stopped);
  }
});

describe("T9.68 the worst label wins, and every cause is listed", () => {
  const all = [
    need("only on working days", "depends", "We do that only if you ask on working days."),
    need(AUDIT, "nobody knows"),
    need(LOAD, "no", "Our maximum is 10,000 codes an hour."),
  ];
  test("a No, an Unknown and a Conditionally: all three, in that order", () => {
    const words = found(...all);
    assert.equal(words.label, "No");
    assert.deepEqual(
      words.causes.map(({ label }) => label),
      ["No", "Unknown", "Conditionally"],
    );
  });
  test("causes from the drill and from a challenge stand together", () => {
    const words = after(drill({ [TELECOM]: { missing: "no answer" } }), challenge(all));
    assert.deepEqual(
      words.causes.map(({ label }) => label),
      ["No", "Unknown", "Unknown", "Conditionally"],
    );
  });
  test("a label never stands without a cause, or without whose word it is", () => {
    for (const [run] of Object.values(ROWS)) assert.ok(run().causes.length > 0);
    assert.notEqual(found(need(LOAD, "yes", "x")).forYou, "");
  });
});

describe("T9.68 nothing that is found can raise the label", () => {
  const FINDINGS = [
    need("a", "yes", "Yes."),
    need("a", "says so", "Yes, surely."),
    need("a", "no", "No."),
    need("a", "depends", ""),
    need("a", "depends", "We can do a thing if our telecom agrees."),
    ...["nobody knows", "not asked", "no reply", "not worked out"].map((status) => need("a", status)),
  ];
  const rank = (label) => LABELS.indexOf(label);
  const DRILLS = {
    holds: drill(),
    "goes down": drill({ [BACKUP]: answer("stops", needing("cloud-x.example")) }),
    contradicted: drill({ [TELECOM]: answer("stops") }),
    "not known": drill({ [BACKUP]: { missing: "no answer" } }),
    "on a silent company": drill({ [TELECOM]: works(CLOUD_Y), [CLOUD_Y]: { missing: "no answer" } }),
  };
  test("whatever the drill said, and whatever was found, in any order", () => {
    for (const [name, finished] of Object.entries(DRILLS)) {
      const before = explain(finished);
      const ceiling = worstOf(before.causes.map(({ label }) => label));
      for (const one of FINDINGS) {
        for (const two of FINDINGS) {
          const words = after(finished, challenge([one, { ...two, text: "b" }]));
          assert.ok(rank(words.label) <= rank(ceiling), `${name}: ${one.status}, ${two.status}`);
          assert.equal(words.title, before.title, "whether it stays up is the drill's alone");
          assert.equal(words.verdict, before.verdict);
        }
      }
    }
  });
  test("asking about the same need again can't take back a worse answer", () => {
    const [refused, met] = [need(LOAD, "no", "Never."), need(LOAD, "yes", "You can send 60,000 codes an hour.")];
    assert.equal(after(drill(), challenge([met]), challenge([refused])).label, "No", "the newest entry comes first");
    assert.equal(after(drill(), challenge([refused]), challenge([met])).label, "No");
  });
  test("but it can finish what the first try didn't", () => {
    const cutShort = challenge([need(LOAD, "not worked out")], { stopped: "time" });
    assert.equal(after(drill(), cutShort).label, "Unknown");
    const words = after(drill(), challenge([need(LOAD, "yes", "You can send 60,000 codes an hour.")]), cutShort);
    assert.deepEqual([words.label, words.causes], ["Yes", []]);
  });
  test("a challenge of the main supplier says nothing about the backup", () => {
    const words = after(drill(), challenge([need(LOAD, "yes", "x")], { supplier: MAIN }));
    assert.equal(words.label, null);
  });
  test("without a need of the visitor's own, there is bad news but never good news", () => {
    const added = "switch us on while Cloud X is down";
    const noNote = (status, quote) => after(drill(), challenge([need(added, status, quote)], { note: "" }));
    assert.equal(noNote("yes", "We switch you on while Cloud X is down.").label, null);
    assert.equal(noNote("no", "No.").label, "No");
    const onCondition = noNote("depends", "While Cloud X is down we do it by phone, on working days.");
    assert.deepEqual([onCondition.label, onCondition.causes.length], [null, 1], "the cause is shown all the same");
    assert.equal(onCondition.mark, "not_known");
  });
  test("what the visitor settled is no longer held against the backup, and isn't called a yes", () => {
    const words = after(drill(), challenge([need(LOAD, "no", "Never.")], { status: "settled" }));
    assert.deepEqual([words.label, words.causes, words.forYou], [null, [], "You settled what our agents found."]);
    assert.equal(words.canCheck, false, "there is nothing left to offer");
  });
});

describe("T9.68 only a condition in the company's own words is called one", () => {
  const says = (text, quote, more) => labelOf(need(text, "depends", quote, more));
  test("these are conditions", () => {
    for (const [text, quote] of [
      [LOAD, "We can add more within the hour, if our telecom has room to send codes."],
      [LOAD, "More codes than that are not possible unless our telecom agrees."],
      [SENDER, "Your sender name is ready once our telecom has approved it."],
      [SENDER, "A sender name must be approved by our telecom."],
      [NIGHT, "We can switch your traffic on at any hour, if our telecom's desk is open."],
      [AUDIT, "The audit report needs two weeks' notice."],
    ]) {
      assert.equal(says(text, quote), "Conditionally", quote);
    }
  });
  test("these settle nothing, so they are unknown", () => {
    for (const [text, quote] of [
      [LOAD, ""],
      [LOAD, "We send codes for many companies."],
      [LOAD, "You can send 10,000 codes an hour if you sign up."], // Met, it still isn't enough.
      [LOAD, "We could usually send more codes if our telecom has room."],
      [LOAD, "I don't know if we can send that many codes."],
      [LOAD, "Is that many codes only a peak, or all day, if I may ask?"],
      [LOAD, "We can't send that many codes, even if you pay."],
      [LOAD, "We send codes only for our existing customers."],
      [AUDIT, "Invoices are due after 30 days."],
      [NIGHT, "Our desk is open Monday to Friday, 09:00 to 18:00."],
    ]) {
      assert.equal(says(text, quote), "Unknown", quote);
    }
  });
  test("two amounts that may be one stay unknown, whatever the sentence says (FR-98)", () => {
    const quote = "We can send more codes if our telecom has room.";
    assert.equal(says(LOAD, quote), "Conditionally");
    assert.equal(says(LOAD, quote, { note: "Nobody said that their 10,000 is separate." }), "Unknown");
  });
});

test("T9.68 the page, the report and the recording show the same label and causes", () => {
  const finished = {
    ...drill(),
    asked: {},
    readings: {},
  };
  finished.result = { ...finished.result, next_failures: [] };
  const entry = challenge([need(LOAD, "no", "Our maximum is 10,000."), need(AUDIT, "nobody knows")]);
  const doubts = doubtsAbout([entry], 1);
  const lines = labelLines(explain(finished, doubts));
  assert.equal(lines[0], "Will this backup work for you? No.");
  const report = reportText(finished, { doubts, entries: [entry], madeOn: "2026-12-30T10:00:00.000Z" });
  const steps = stepsOf(entry, (host) => NAMES[host], lines);
  for (const line of lines) {
    assert.ok(report.includes(line), line);
    assert.ok(steps.at(-1).text.includes(line), line);
  }
});

test("T9.68 the recorded challenge has a label too, and it is the worst of what was found", () => {
  const { drill: recorded, challenge: entry } = JSON.parse(
    readFileSync(new URL("../../recordings/challenge.json", import.meta.url), "utf8"),
  );
  const words = explain({ ...recorded, result: judge(recorded) }, doubtsAbout([entry], entry.number));
  assert.equal(words.label, worstOf(entry.needs.map(labelOf)));
  assert.equal(words.label, "No");
});
