// The drill's state, with no page. A made-up `ask` answers when the test says so.

import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { CLOUD_X, FACTS, FIRST_BACKUP, MAIN, SECOND_BACKUP, TELECOM_T, TELECOM_U } from "../../cases/sample-world.js";
import { answerDrill } from "../../kit/answer-drill.js";
import { Drill } from "../../sites/fallback/drill.js";

const TODAY = "2026-12-25";
let drill;
let states;
let waiting; // One entry for each question a company is still thinking about.

beforeEach(() => {
  states = [];
  waiting = [];
  let lastId = 0;
  drill = new Drill({
    ask: (host, question, approved) =>
      new Promise((resolve, reject) => waiting.push({ host, question, approved, resolve, reject })),
    setup: { failure: CLOUD_X.host, lasts_minutes: 240, accept_minutes: 60, main: MAIN, backup: FIRST_BACKUP },
    names: { [CLOUD_X.host]: CLOUD_X.name, [MAIN]: "Main", [FIRST_BACKUP]: "First", [SECOND_BACKUP]: "Second" },
    today: () => TODAY,
    newId: () => `d${++lastId}`,
    onChange: (state) => states.push(state),
  });
});

const offered = () => drill.state.card.map((company) => company.host);
const truth = ({ host, question }) => answerDrill(FACTS[host], question);
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Approves the whole card, and lets every company answer truthfully. */
async function approveAll() {
  const approving = drill.approve(offered());
  for (const entry of waiting.splice(0)) entry.resolve(truth(entry));
  await approving;
}
async function runToTheEnd() {
  drill.start();
  while (drill.state.phase !== "done") await approveAll();
  return drill.state.finished;
}

test("the ready-made drill: both suppliers, then the telecom, then the verdict", async () => {
  drill.start();
  assert.deepEqual(offered(), [MAIN, FIRST_BACKUP]);
  assert.equal(waiting.length, 0, "a company was asked before its card was approved");
  await approveAll();
  assert.deepEqual(drill.state.card, [{ host: TELECOM_T.host, name: TELECOM_T.name, neededBy: [MAIN, FIRST_BACKUP] }]);
  await approveAll();
  assert.equal(drill.state.finished.result.verdict, "dont_count");
});

describe("the same drill reads the same, whoever answers first", () => {
  /** Lets everyone on the card answer, the last one asked first. */
  async function approveBackwards(answerFor = truth) {
    const approving = drill.approve(offered());
    for (const entry of waiting.splice(0).reverse()) {
      entry.resolve(answerFor(entry));
      await settle();
    }
    await approving;
  }

  test("answers are kept in the order they were asked", async () => {
    drill.start();
    await approveBackwards();
    await approveBackwards();
    assert.deepEqual(Object.keys(drill.state.finished.answers), [MAIN, FIRST_BACKUP, TELECOM_T.host]);
  });

  test("when the suppliers name a company differently, the main supplier's name is shown", async () => {
    const renamed = (entry) => {
      const answer = structuredClone(truth(entry));
      for (const { any_of } of answer.needs) {
        for (const company of any_of) if (company.host === TELECOM_T.host) company.name = `As ${entry.host} says`;
      }
      return answer;
    };
    drill.start();
    await approveBackwards(renamed);
    assert.equal(drill.state.card[0].name, `As ${MAIN} says`);
  });
});

describe("T4.3 no verdict before everyone has answered", () => {
  test("only the last state has one, and only when the last answer is in", async () => {
    drill.start();
    const approving = drill.approve(offered());
    const [first, second] = waiting.splice(0);
    first.resolve(truth(first));
    await settle();
    assert.equal(drill.state.phase, "asking");
    assert.deepEqual(drill.state.asking, [FIRST_BACKUP]);
    second.resolve(truth(second));
    await approving;
    await approveAll();
    assert.ok(states.slice(0, -1).every((state) => state.phase !== "done" && state.finished === null));
    assert.equal(states.at(-1).phase, "done");
  });

  test("a reply from a cancelled run changes nothing in the next one", async () => {
    drill.start();
    const abandoned = drill.approve(offered());
    const late = waiting.splice(0);
    drill.cancel();
    assert.equal(drill.state.phase, "setup");
    drill.start();
    const before = drill.state;
    for (const entry of late) entry.resolve({ ...truth(entry), answer: "works" });
    await abandoned;
    assert.equal(drill.state, before);
    assert.deepEqual(drill.state.working.answers, {});
  });

  test("a click on a card that is no longer there asks nobody", async () => {
    await drill.approve([MAIN]);
    drill.start();
    const card = offered();
    const approving = drill.approve(card);
    await drill.approve(card);
    assert.equal(waiting.length, 2);
    drill.cancel();
    for (const entry of waiting) entry.resolve(truth(entry));
    await approving;
  });
});

describe("T4.2 what the visitor unticks", () => {
  test("is never asked, and is recorded as not asked", async () => {
    drill.start();
    await approveAll();
    await drill.approve([]);
    assert.equal(waiting.length, 0);
    assert.deepEqual(drill.state.finished.answers[TELECOM_T.host], { missing: "not asked" });
    assert.equal(drill.state.finished.result.verdict, "not_known");
  });
  test("a host that isn't on the card is never asked, even if approved", async () => {
    drill.start();
    const approving = drill.approve([MAIN, TELECOM_U.host]);
    assert.deepEqual(
      waiting.map((entry) => entry.host),
      [MAIN],
    );
    waiting[0].resolve(truth(waiting[0]));
    await approving;
  });
});

describe("T4.4 changing something and running again", () => {
  test("a longer failure is a new question, so everyone is asked again", async () => {
    const first = await runToTheEnd();
    drill.change({ lasts_minutes: 1440 });
    drill.start();
    assert.deepEqual(offered(), [MAIN, FIRST_BACKUP]);
    assert.notEqual(drill.state.working.question.drill, first.question.drill);
  });
  test("another accepted downtime is judged again without asking anyone twice", async () => {
    const first = await runToTheEnd();
    drill.change({ accept_minutes: 15 });
    drill.start();
    assert.equal(drill.state.phase, "done");
    assert.equal(drill.state.finished.question.drill, first.question.drill);
    assert.equal(drill.state.finished.question.accept_minutes, 15);
    assert.equal(drill.state.earlier, null, "verdicts about other limits can't be compared side by side");
  });
  test("running the same drill again asks everyone afresh", async () => {
    const first = await runToTheEnd();
    drill.start();
    assert.deepEqual(offered(), [MAIN, FIRST_BACKUP]);
    assert.notEqual(drill.state.working.question.drill, first.question.drill);
  });
  test("nothing can be changed while a card waits", () => {
    drill.start();
    drill.change({ backup: SECOND_BACKUP });
    assert.equal(drill.state.setup.backup, FIRST_BACKUP);
  });
  test("the same company twice can't be run", () => {
    drill.change({ backup: MAIN });
    assert.equal(drill.problem, "choose two different suppliers");
    drill.start();
    assert.equal(drill.state.phase, "setup");
  });
});

describe("T4.5 a second backup", () => {
  test("only new companies are asked, and both verdicts are kept", async () => {
    await runToTheEnd();
    drill.change({ backup: SECOND_BACKUP });
    drill.start();
    assert.deepEqual(offered(), [SECOND_BACKUP]);
    await approveAll();
    assert.deepEqual(offered(), [TELECOM_U.host]);
    await approveAll();
    const { finished, earlier } = drill.state;
    assert.equal(finished.result.verdict, "holds");
    assert.equal(earlier.result.verdict, "dont_count");
    assert.equal(earlier.answers[SECOND_BACKUP], undefined, "the new run changed the old verdict's answers");
  });
  test("a company the visitor unticked is offered again", async () => {
    drill.start();
    await approveAll();
    await drill.approve([]);
    drill.change({ accept_minutes: 15 });
    drill.start();
    assert.deepEqual(offered(), [TELECOM_T.host]);
  });
  test("cancelling brings the first verdict and its set-up back", async () => {
    const first = await runToTheEnd();
    drill.change({ backup: SECOND_BACKUP });
    drill.start();
    drill.cancel();
    assert.equal(drill.state.phase, "done");
    assert.equal(drill.state.finished, first);
    assert.equal(drill.state.setup.backup, FIRST_BACKUP);
  });
});

test("an error in our own code ends the run with no verdict", async (t) => {
  t.mock.method(console, "error", () => {});
  drill.start();
  const approving = drill.approve(offered());
  waiting[0].reject(new Error("The answer format didn't load"));
  await approving;
  assert.equal(drill.state.phase, "setup");
  assert.equal(drill.state.failed, "error");
  assert.equal(drill.state.finished, null);
  drill.start();
  assert.equal(drill.state.failed, false);
});

test("a supplier can't rename a company we know, or hide characters in a name", async () => {
  drill.start();
  const approving = drill.approve(offered());
  for (const entry of waiting.splice(0)) {
    const needs = [
      { for: "x", any_of: [{ host: SECOND_BACKUP, name: "Someone else" }] },
      { for: "y", any_of: [{ host: "evil.example", name: "\u202eknaB\u2066\n" }] },
      { for: "z", any_of: [{ host: "blank.example", name: "\u200e" }] },
    ];
    entry.resolve({ ...truth(entry), needs });
  }
  await approving;
  const names = Object.fromEntries(drill.state.card.map(({ host, name }) => [host, name]));
  assert.deepEqual(names, { [SECOND_BACKUP]: "Second", "evil.example": "knaB", "blank.example": "blank.example" });
});
