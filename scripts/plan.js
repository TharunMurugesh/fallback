// Reads the phases and tests out of docs/implementation-plan.md, so they are written in one place.

import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** Every test in the plan: `{ id: "T2.1", phase: 2, kind: "auto", proves: ["QR-01"] }`. */
export function readPlannedTests() {
  const rows = read("docs/implementation-plan.md").matchAll(/^\| (T(\d)\.\d+) \| (auto|manual) \| .+ \| ([^|]+) \|$/gm);
  return [...rows].map(([, id, phase, kind, proves]) => ({
    id,
    phase: Number(phase),
    kind,
    proves: proves.split(",").map((requirement) => requirement.trim()),
  }));
}

/** The IDs of every Must in the requirements. */
export function readMustRequirements() {
  return [...read("docs/requirements.md").matchAll(/^\| ((?:FR|QR|CR)-\d+) \| .+ \| Must \| [^|]+ \|$/gm)].map(
    (row) => row[1],
  );
}

/** The newest result of each manual test, by ID. */
export function readManualResults() {
  const rows = read("docs/test-results.md").matchAll(/^\| (T\d\.\d+) \| (pass|fail) \|/gm);
  return new Map([...rows].map(([, id, result]) => [id, result]));
}
