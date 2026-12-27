// Says whether a phase is finished: every automatic test exists and passes, and every manual test
// has a passing result on record.
//   npm run gate -- 2

import { existsSync, readdirSync } from "node:fs";
import { run } from "node:test";
import { fileURLToPath } from "node:url";
import { readManualResults, readPlannedTests } from "./plan.js";

const phase = Number(process.argv[2]);
const planned = readPlannedTests().filter((entry) => entry.phase === phase);
if (planned.length === 0) {
  console.error("Say which phase to check, from 0 to 9. For example: npm run gate -- 2");
  process.exit(2);
}

const automatic = await runPhaseTests(phase);
const manual = readManualResults();
let open = 0;
for (const { id, kind } of planned) {
  const state = kind === "auto" ? (automatic.get(id) ?? "not written") : (manual.get(id) ?? "not done");
  if (state !== "pass") open++;
  console.log(`${state === "pass" ? "ok  " : "OPEN"} ${id} ${kind}: ${state}`);
}
console.log(
  open === 0 ? `\nPhase ${phase} is finished.` : `\nPhase ${phase} isn't finished: ${open} of ${planned.length} open.`,
);
process.exitCode = open === 0 ? 0 : 1;

/** The worst state of the tests that share an ID: a failure, then a to-do or skip, then a pass. */
async function runPhaseTests(number) {
  const folder = fileURLToPath(new URL(`../tests/phase-${number}/`, import.meta.url));
  const files = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".test.js")) : [];
  const states = new Map();
  if (files.length === 0) return states;

  const severity = ["pass", "not written", "fail"];
  const record = (name, state) => {
    const id = name.match(/^T\d\.\d+/)?.[0];
    if (id && severity.indexOf(state) >= severity.indexOf(states.get(id) ?? "pass")) states.set(id, state);
  };
  const events = run({ files: files.map((name) => folder + name), concurrency: true });
  events.on("test:pass", ({ name, todo, skip }) => {
    record(name, todo !== undefined || skip !== undefined ? "not written" : "pass");
  });
  events.on("test:fail", ({ name }) => record(name, "fail"));
  for await (const _ of events);
  return states;
}
