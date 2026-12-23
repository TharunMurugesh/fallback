import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { readMustRequirements, readPlannedTests } from "../scripts/plan.js";

const planned = readPlannedTests();

test("every Must in the requirements is proved by at least one test in the plan", () => {
  const proved = new Set(planned.flatMap((entry) => entry.proves));
  const musts = readMustRequirements();
  assert.ok(musts.length >= 60, `only ${musts.length} Musts were found`);
  assert.deepEqual(
    musts.filter((id) => !proved.has(id)),
    [],
  );
});

test("every test in the plan has its own ID", () => {
  const ids = planned.map((entry) => entry.id);
  assert.deepEqual(
    ids.filter((id, index) => ids.indexOf(id) !== index),
    [],
  );
});

test("the automatic tests in the plan and in the test files are the same", () => {
  const folder = new URL("./", import.meta.url);
  const phases = readdirSync(folder).filter((name) => name.startsWith("phase-"));
  const inFiles = phases.flatMap((phase) =>
    readdirSync(new URL(`${phase}/`, folder)).flatMap((file) => {
      const code = readFileSync(new URL(`${phase}/${file}`, folder), "utf8");
      const ids = [...code.matchAll(/(?:test|describe|todo)\(\s*["'`](T\d\.\d+)/g)].map((match) => match[1]);
      for (const id of ids) assert.equal(`phase-${id[1]}`, phase, `${id} is in the wrong folder`);
      return ids;
    }),
  );
  const inPlan = planned.filter((entry) => entry.kind === "auto").map((entry) => entry.id);
  assert.deepEqual([...new Set(inFiles)].sort(), inPlan.sort());
});
