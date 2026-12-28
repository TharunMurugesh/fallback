// The saved runs of the trials, played again through today's rules. No model takes part.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { compare } from "../../trials/replay.js";

describe("T9.42 no rule turns a right answer of a published run into a wrong one", () => {
  for (const [set, runs, right] of /** @type {const} */ ([
    ["practice", "agents-27-december", 20],
    ["practice", "agents", 16],
    ["on-request", "agents", 8],
  ])) {
    test(`the ${set} runs in ${runs}.json`, () => {
      const { rightBefore, rightNow, falseYes, lost, refused } = compare(set, runs);
      assert.deepEqual(lost, []);
      assert.deepEqual(refused, [], "a second company that was needed is still asked");
      assert.deepEqual([rightBefore, rightNow, falseYes], [right, right, 0]);
    });
  }
});
