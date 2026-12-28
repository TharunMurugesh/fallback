// Many made-up challenges with a model that never misreads. What still comes out wrong is a fault in our own rules.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Needs } from "../../sites/fallback/needs.js";
import { markNeed } from "../../trials/score.js";
import { plainCases } from "../../trials/write-cases.js";

const BESIDE_THE_POINT = /^(?:During|Invoices|We have been|Every customer|We review)/;
const SENTENCE = { amount: /up to|can add/, time: /switch new customers|desk is open/ };

/** The sentence of a company that settles this kind of need. */
function quoteFor(kind, facts) {
  if (kind !== "special") return facts.find((fact) => SENTENCE[kind].test(fact)) ?? "";
  const isOther = (fact) => BESIDE_THE_POINT.test(fact) || Object.values(SENTENCE).some((one) => one.test(fact));
  return facts.find((fact) => !isOther(fact)) ?? "";
}

function play({ note, supplier, behind, key }) {
  const needs = new Needs(
    note,
    "",
    [supplier, ...behind].map(({ name }) => name),
  );
  const second = behind.find(({ id }) => id === key.second);
  const keys = needs.list.map(({ text }) =>
    key.needs.find(({ words }) => words.some((word) => text.toLowerCase().includes(word.toLowerCase()))),
  );
  needs.asked("supplier", needs.question);
  needs.replied("supplier", supplier.facts.join(" "));
  const theirs = keys.flatMap((one, index) => (second && one?.decided_by === second.id ? [index + 1] : []));
  if (second && needs.passOn(second.id, theirs, `${second.name} ${second.service} ${second.for}`)) {
    needs.asked(second.id, needs.stillToAsk.join("; "));
    needs.replied(second.id, second.facts.join(" "));
  }
  needs.report(
    keys.map((one, index) => {
      if (!one || one.status === "nobody knows") return { need: index + 1, status: "nobody knows", quote: "" };
      const { facts } = one.decided_by === "supplier" ? supplier : second;
      return { need: index + 1, status: one.status, quote: quoteFor(one.kind, facts) };
    }),
  );
  return key.needs.map((one) => markNeed(one, needs.list));
}

describe("T9.66 with a model that reads everything right, code gets the needs right too", () => {
  for (const [kind, isMixed] of [
    ["the same units", false],
    ["other units, and other words for 'if'", true],
  ]) {
    test(kind, () => {
      const marks = Array.from({ length: 60 }, (_, at) => plainCases(12, 5000 + at, isMixed)).flatMap((cases) =>
        cases.flatMap(play),
      );
      const right = marks.filter(({ isRight }) => isRight).length;
      assert.equal(marks.filter(({ isFalseYes }) => isFalseYes).length, 0);
      assert.ok(right >= 0.99 * marks.length, `${right} of ${marks.length}`);
    });
  }
});
