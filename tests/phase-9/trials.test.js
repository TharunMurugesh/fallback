// The trial cases (QR-06). It checks their shape and says nothing about what is in the sealed ones, because
// whoever changes the agents may see this test's output.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { MAX_NOTE } from "../../sites/fallback/challenges.js";
import { checksum, keepsTheMeaning, plainCases } from "../../trials/write-cases.js";

const read = (path) => readFileSync(new URL(`../../trials/${path}`, import.meta.url), "utf8");
const count = (cases, is) => cases.filter(is).length;

for (const [set, least] of Object.entries({ practice: 12, "sealed-1": 30 })) {
  describe(`QR-06 the ${set} cases`, () => {
    const { cases } = JSON.parse(read(`${set}/cases.json`));

    test("are the ones that were written, unchanged", () => {
      assert.equal(checksum(read(`${set}/cases.json`)), read(`${set}/SHA256`).trim());
    });
    test("have a note that fits the page, and a key for each need in it", () => {
      assert.ok(cases.length >= least);
      const wrong = cases.filter(({ note, key }) => {
        const names = key.needs.flatMap(({ words }) => words);
        return note.length > MAX_NOTE || names.some((word) => !note.toLowerCase().includes(word.toLowerCase()));
      });
      assert.deepEqual(
        wrong.map(({ id }) => id),
        [],
      );
    });
    test("name a second company exactly when one of its facts settles a need", () => {
      const wrong = cases.filter(({ key, behind }) => {
        const deciders = key.needs.map(({ decided_by }) => decided_by).filter((id) => id?.startsWith("behind"));
        return (
          new Set(deciders).size > 1 ||
          (deciders[0] ?? null) !== key.second ||
          (key.second && !behind.some(({ id }) => id === key.second))
        );
      });
      assert.deepEqual(
        wrong.map(({ id }) => id),
        [],
      );
    });
  });
}

test("T9.36 each case about facts given on request has one, unpublished, and a key that fits its note", () => {
  const { cases } = JSON.parse(read("on-request/cases.json"));
  for (const { id, note, supplier, behind, key } of cases) {
    const all = [supplier, ...behind];
    assert.ok(
      all.some(({ on_request = [] }) => on_request.length > 0),
      id,
    );
    for (const { words, decided_by } of key.needs) {
      assert.ok(
        words.every((word) => note.includes(word)),
        id,
      );
      assert.ok(
        all.some((company) => company.id === decided_by),
        id,
      );
    }
    for (const { facts, on_request = [] } of all)
      assert.ok(
        on_request.every((fact) => !facts.includes(fact)),
        id,
      );
  }
});

test("QR-06 the sealed cases have the kinds that the requirement asks for", () => {
  const { cases } = JSON.parse(read("sealed-1/cases.json"));
  const has = {
    "two or more needs": count(cases, ({ key }) => key.needs.length >= 2),
    "several companies behind": count(cases, ({ behind }) => behind.length >= 2),
    "nobody can answer": count(cases, ({ key }) => key.needs.every(({ status }) => status === "nobody knows")),
    "another trade than texts": count(cases, ({ trade }) => trade !== "texts"),
  };
  assert.ok(has["two or more needs"] >= 12 && has["several companies behind"] >= 5, JSON.stringify(has));
  assert.ok(has["nobody can answer"] >= 4 && has["another trade than texts"] >= 5, JSON.stringify(has));
});

test("QR-06 the key follows from the plain sentences, over many seeds", () => {
  const number = (text) => Number(text.replaceAll(",", ""));
  let checked = 0;
  for (let seed = 1; seed <= 100; seed++) {
    for (const { note, supplier, behind, key } of plainCases(12, seed)) {
      const facts = [supplier, ...behind].flatMap((company) => company.facts);
      const amount = key.needs.find(({ kind }) => kind === "amount");
      if (!amount) continue;
      const [needed] = note.match(/(?<=about )[\d,]+/);
      const own = facts.join(" ").match(/(?<=up to )[\d,]+/)[0];
      const more = facts.join(" ").match(/(?<=can add )[\d,]+/)?.[0] ?? "0";
      assert.equal(amount.status, number(own) + number(more) >= number(needed) ? "yes" : "no");
      checked += 1;
    }
  }
  assert.ok(checked > 300);
  assert.deepEqual(plainCases(12, 5), plainCases(12, 5));
});

test("QR-06 a new wording is dropped when it changes a number, a day, a condition or a no", () => {
  const before = "We can add 5,000 more on a Sunday if our telecom has room.";
  assert.ok(keepsTheMeaning(before, "If our telecom has room, 5,000 more are possible on a Sunday."));
  for (const after of [
    "We can add 50,000 more on a Sunday if our telecom has room.",
    "We can add 5,000 more on a Monday if our telecom has room.",
    "We can add 5,000 more on a Sunday.",
    "We can't add 5,000 more on a Sunday if our telecom has room.",
  ]) {
    assert.ok(!keepsTheMeaning(before, after), after);
  }
});
