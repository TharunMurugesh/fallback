// The saved runs of the trials, played again through today's rules. No model takes part.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { compare } from "../../trials/replay.js";

describe("T9.42 no rule turns a right answer of a published run into a wrong one", () => {
  for (const [set, right] of Object.entries({ practice: 20, "on-request": 8 })) {
    test(`the ${set} runs`, () => {
      const { rightBefore, rightNow, falseYes, lost, refused } = compare(set);
      assert.deepEqual(lost, []);
      assert.deepEqual(refused, [], "a second company that was needed is still asked");
      assert.deepEqual([rightBefore, rightNow, falseYes], [right, right, 0]);
    });
  }
});
