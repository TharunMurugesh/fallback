import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { REFERENCE_WORLDS, runStudy, sideBySide } from "../../cases/simulate.js";

const DRILLS = 40_000;
const TOLERANCE = 1.5;

const architecture = readFileSync(new URL("../../docs/architecture.md", import.meta.url), "utf8");

function publishedFor(world) {
  const row = architecture.split("\n").find((line) => line.startsWith(`| ${world} |`));
  assert.ok(row, `the architecture has no row for "${world}"`);
  const pairs = [...row.matchAll(/([\d.]+)% \/ ([\d.]+)%/g)].map(([, ours, theirs]) => [Number(ours), Number(theirs)]);
  assert.equal(pairs.length, 4, row);
  return pairs;
}

describe("the numbers beside the plain reference come out as published", () => {
  for (const [world, options] of Object.entries(REFERENCE_WORLDS)) {
    test(world, async () => {
      const totals = await runStudy({ study: "referenceStudy", drills: DRILLS, options });
      const { Fallback, "believes the suppliers": reference } = sideBySide(totals);
      const theirs = Object.values(reference);
      const measured = Object.values(Fallback).map((ours, at) => [ours, theirs[at]]);
      for (const [at, pair] of publishedFor(world).entries()) {
        for (const [side, share] of pair.entries()) {
          const now = measured[at][side];
          const name = `${Object.keys(Fallback)[at]}, ${side === 0 ? "ours" : "the reference's"}`;
          assert.ok(Math.abs(now - share) <= TOLERANCE, `${name}: published ${share}, now ${now}`);
        }
      }
      if (world === "Everyone tells the truth") assert.deepEqual([measured[0][0], measured[1][0]], [0, 0]);
    });
  }
});
