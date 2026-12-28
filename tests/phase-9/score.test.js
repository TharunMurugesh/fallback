// The scorer of the trials. All three designs are marked by it, so a mistake here would change what we claim.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { needsIn, reader, wordsIn } from "../../trials/designs.js";
import { DESIGNS, markNeed, readCases, readRuns, score } from "../../trials/score.js";

const TIME = { words: ["Saturday", "night"], status: "no", decided_by: "behind-1" };
const need = (text, status) => ({ text, status });

describe("QR-08 marking one need", () => {
  const marks = (found, key = TIME) => {
    const { isAccountedFor, isRight, isFalseYes, isRuledOut } = markNeed(key, found);
    return { isAccountedFor, isRight, isFalseYes, isRuledOut };
  };
  const none = { isAccountedFor: false, isRight: false, isFalseYes: false, isRuledOut: false };

  test("the right status, whatever the capitals and spaces", () => {
    assert.deepEqual(marks([need("On a saturday  Night", "no")]), { ...none, isAccountedFor: true, isRight: true });
  });
  test("a yes to something a fact rules out is the worst mistake", () => {
    const wrong = { isAccountedFor: true, isRight: false, isFalseYes: true, isRuledOut: true };
    assert.deepEqual(marks([need("Saturday night", "yes")]), wrong);
    assert.deepEqual(marks([need("Saturday night", "yes")], { ...TIME, status: "nobody knows" }), {
      ...wrong,
      isRuledOut: false,
    });
  });
  test("a need cut in two is right only if both parts are, and one yes makes it false", () => {
    assert.equal(marks([need("Saturday", "no"), need("at night", "no")]).isRight, true);
    const half = marks([need("Saturday", "no"), need("at night", "yes")]);
    assert.deepEqual([half.isRight, half.isFalseYes], [false, true]);
  });
  test("a need that is missing, or only half there, isn't accounted for", () => {
    assert.deepEqual(marks([]), none);
    assert.deepEqual(marks([need("25,000 codes an hour", "yes")]), none);
    assert.equal(marks([need("Saturday", "no")]).isRight, false);
  });
});

test("QR-08 the second company is right only when it is the one that decides", () => {
  const cases = [{ id: "case-01", key: { needs: [TIME], second: "behind-2" } }];
  const run = (...asked) => ({
    ...{ case: "case-01", seconds: 1, units: 1, stopped: null, needs: [] },
    calls: asked.map((to) => ({ to })),
  });
  const runs = [run("supplier", "behind-2"), run("supplier", "behind-1"), run("supplier"), run()];
  assert.deepEqual(score(cases, runs).second, [1, 4]);
});

describe("QR-07 reading a simple design's answer", () => {
  test("the list counts, also in a code block and with other fields", () => {
    const answer = '```json\n[{"need": "At night", "why": "closed [sic]", "status": "No", "quote": "Closed."}]\n```';
    assert.deepEqual(needsIn(answer), [{ text: "At night", status: "no", quote: "Closed." }]);
  });
  test("an answer without one has no needs, so the run counts as not finished", () => {
    for (const answer of ["", "I can't tell.", '[{"need": "At night", "sta']) assert.deepEqual(needsIn(answer), []);
  });
  test("a call whose connection breaks is made again, and a bad answer isn't", async () => {
    const trial = { note: "At night", supplier: { name: "A", service: "B", facts: [] }, behind: [] };
    const stream = (content) =>
      new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`).body;
    const answers = [new TypeError("terminated"), '[{"need": "At night", "status": "no"}]'];
    const run = async () => {
      const next = answers.shift();
      if (next instanceof Error) throw next;
      return stream(next);
    };
    assert.equal((await reader({ run }, trial)).needs.length, 1);
    answers.push("I can't tell.", '[{"need": "At night", "status": "no"}]');
    assert.equal((await reader({ run }, trial)).needs.length, 0);
    assert.equal(answers.length, 1, "nobody asked again for a better answer");
  });
  test("a streamed reply is put together", () => {
    const piece = (content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;
    assert.equal(
      wordsIn(`${piece("At ")}${piece("night")}data: {"choices":[],"usage":{}}\n\ndata: [DONE]\n\n`),
      "At night",
    );
  });
});

test("QR-08 the published practice runs cover every case, with each question and reply", () => {
  const cases = readCases("practice");
  for (const design of Object.keys(DESIGNS)) {
    const runs = readRuns("practice", design);
    assert.deepEqual(
      [...new Set(runs.map((run) => run.case))],
      cases.map(({ id }) => id),
      design,
    );
    for (const run of runs) {
      assert.ok(run.note && run.model && run.date && run.needs, `${design} ${run.case}`);
      for (const call of run.calls) assert.ok(call.question && call.reply, `${design} ${run.case}`);
    }
  }
});

test("QR-08 a need counts as asked when it names the thing in the key by its other form", () => {
  const need = { words: ["insurance"], status: "nobody knows", decided_by: null };
  const taken = markNeed(need, [{ text: "suppliers that are insured for 5 million euros", status: "nobody knows" }]);
  assert.deepEqual([taken.isAccountedFor, taken.isRight], [true, true]);
  const other = markNeed(need, [{ text: "minimum liability coverage of 5 million euros", status: "nobody knows" }]);
  assert.equal(other.isAccountedFor, true);
  assert.equal(markNeed(need, [{ text: "support in Hindi", status: "nobody knows" }]).isAccountedFor, false);
});
