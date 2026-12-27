// T9.7: our error rates beside those of a plain reference, which believes the two suppliers and asks nobody
// else. The numbers that the architecture publishes must come out again, so nobody can change one alone.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { REFERENCE_WORLDS, runStudy, sideBySide } from "../../cases/simulate.js";

const DRILLS = 40_000; // Half of the published run. A share then moves by about half a point by chance.
const TOLERANCE = 1.5;

const architecture = readFileSync(new URL("../../docs/architecture.md", import.meta.url), "utf8");

/** The published row: ours, then the reference's, for each of the four shares. */
function publishedFor(world) {
  const row = architecture.split("\n").find((line) => line.startsWith(`| ${world} |`));
  assert.ok(row, `the architecture has no row for "${world}"`);
  const pairs = [...row.matchAll(/([\d.]+)% \/ ([\d.]+)%/g)].map(([, ours, theirs]) => [Number(ours), Number(theirs)]);
  assert.equal(pairs.length, 4, row);
  return pairs;
}

describe("T9.7 the numbers beside the plain reference come out as published", () => {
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
      // With true answers a wrong verdict is a fault in the rules, so there is no tolerance for one.
      if (world === "Everyone tells the truth") assert.deepEqual([measured[0][0], measured[1][0]], [0, 0]);
    });
  }
});
