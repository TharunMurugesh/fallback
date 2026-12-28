import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { CASES } from "../../cases/known-answers.js";
import { judge } from "../../sites/fallback/core/judge.js";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

describe("T2.1 the known-answer set gives the known answers", () => {
  for (const known of CASES) {
    test(`${known.area}: ${known.name} -> ${known.verdict}`, () => {
      const result = judge(known.drill);
      assert.equal(result.verdict, known.verdict, JSON.stringify(result.reasons));
      if (known.warns)
        assert.deepEqual(
          result.warnings.map((warning) => warning.code),
          known.warns,
        );
      if ("condition" in known) assert.deepEqual(result.condition, known.condition);
      if (known.readings) assert.deepEqual(result.readings_used, known.readings);
      if (known.unchecked) assert.deepEqual(result.unchecked, known.unchecked);
      if (known.ifUp) assert.deepEqual(result.if_up, known.ifUp);
      if (known.oneSided) assert.deepEqual(result.one_sided, known.oneSided);
      if (known.basedOn) assert.deepEqual(result.based_on, known.basedOn);
    });
  }
});

test("T2.2 the set has at least 50 cases, with no name used twice", () => {
  assert.ok(CASES.length >= 50, `only ${CASES.length} cases`);
  assert.equal(new Set(CASES.map(({ area, name }) => `${area}: ${name}`)).size, CASES.length);
});

test("T2.2 the set covers every verdict row and rule in section 8 of the requirements", () => {
  // BR-9 and BR-12 belong to optional features. BR-10 and BR-16 have tests of their own as well.
  // A rule marked "Planned" needs a case as soon as the mark is taken away.
  const requirements = read("docs/requirements.md");
  const planned = [...requirements.matchAll(/^- \*\*(BR-\d+)\.\*\* \(Planned/gm)].map((match) => match[1]);
  const notBuilt = ["BR-9", "BR-12", ...planned];
  const testedElsewhere = ["BR-10", "BR-19"]; // BR-19 is about the failures to check next (T9.8).
  const rules = [...requirements.matchAll(/^- \*\*(BR-\d+)\.\*\*/gm)].map((match) => match[1]);
  const rows = [1, 2, 3, 4, 5, 6].map((row) => `Row ${row}`);
  assert.ok(rules.length >= 16, "the rules weren't found in the requirements");

  const covered = new Set([...CASES.flatMap((known) => known.rules), ...notBuilt, ...testedElsewhere]);
  assert.deepEqual(
    [...rows, ...rules].filter((rule) => !covered.has(rule)),
    [],
  );
});

test("T2.2 the set covers every area in section 16 of the architecture that is built", () => {
  const section = read("docs/architecture.md").split("## 16. Cases the tests must include")[1];
  const areas = [...section.matchAll(/^\| \**([A-Z][^|*]+?)\** \|/gm)].map((match) => match[1]);
  const testedElsewhere = ["Area", "Two backups", "Coming back", "Next failures", "Needs of a challenge"];
  const notBuilt = areas.filter((area) => /^(What-ifs|Plans)|\(planned, step/.test(area));
  assert.ok(areas.length >= 15, "the areas weren't found in the architecture");

  const covered = new Set([...CASES.map((known) => known.area), ...testedElsewhere, ...notBuilt]);
  assert.deepEqual(
    areas.filter((area) => !covered.has(area)),
    [],
  );
});
