import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { currentChecksums, recordedChecksums } from "../../scripts/vendor.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("vendor/ is exactly what was copied in", () => {
  assert.deepEqual(currentChecksums(), recordedChecksums());
});

test("every push runs the file checks and all tests", () => {
  const workflow = read(".github/workflows/test.yml");
  assert.match(workflow, /^ {2}push:$/m);
  for (const command of ["npm ci", "npm run check", "npm test"]) {
    assert.match(workflow, new RegExp(`^ {6}- run: ${command}$`, "m"));
  }
  const { scripts } = JSON.parse(read("package.json"));
  assert.equal(scripts.check, "biome check . && tsc");
  const run = scripts.test.match(/tests\/[^\s"]+/g).flatMap((pattern) => globSync(pattern, { cwd: ROOT }));
  assert.deepEqual(run.sort(), globSync("tests/**/*.test.js", { cwd: ROOT }).sort());
});

test("actions are pinned to a commit, so they can't change under us", () => {
  for (const [, version] of read(".github/workflows/test.yml").matchAll(/uses: \S+@(\S+)/g)) {
    assert.match(version, /^[0-9a-f]{40}$/);
  }
});
