// The tables in trials/README.md say what the saved runs say (QR-08).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { DESIGNS, readCases, readRuns, score } from "../../trials/score.js";

const read = (path) => readFileSync(new URL(`../../trials/${path}`, import.meta.url), "utf8");

/** @param {string} heading The words that its section starts with. @returns {string[][]} The first table's rows. */
function tableUnder(heading) {
  const section = read("README.md")
    .split(/^## /m)
    .find((one) => one.startsWith(heading));
  assert.ok(section, heading);
  const lines = section.split("\n");
  const start = lines.findIndex((line) => line.startsWith("|"));
  const end = lines.findIndex((line, at) => at > start && !line.startsWith("|"));
  return lines.slice(start + 2, end).map((line) =>
    line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim()),
  );
}

/** @param {string} set @param {string} design */
function rowOf(set, design) {
  const sums = score(readCases(set), readRuns(set, design));
  return [
    `${sums.right} of ${sums.needs}`,
    `${sums.falseYes}`,
    `${sums.finished} of ${sums.runs}`,
    `${Math.round(sums.medianSeconds)}`,
    `${Math.round(sums.units)}`,
  ];
}

test("T9.21 the published scores come out again from the published runs", () => {
  for (const [set, heading] of [
    ["sealed-1", "Sealed results"],
    ["on-request", "Facts given only on request"],
  ]) {
    const published = tableUnder(heading).map(([, ...cells]) => cells);
    const again = Object.keys(DESIGNS).map((design) => rowOf(set, design));
    assert.deepEqual(published, again, set);
  }
  const standIn = tableUnder("The stand-in model").map(([, ...cells]) => cells);
  assert.deepEqual(
    standIn,
    ["agents-second", "reader-second"].map((design) => rowOf("practice", design)),
  );
  const second = tableUnder("Second sealed set").map(([, ...cells]) => cells);
  assert.deepEqual(
    second,
    Object.keys(DESIGNS).map((design) => rowOf("sealed-2", `${design}-computer`).slice(0, 4)),
  );
  const mixed = tableUnder("Practice with mixed units").map(([, ...cells]) => cells);
  assert.deepEqual(mixed, [rowOf("practice-mixed", "agents-computer").slice(0, 4)]);
  const practice = tableUnder("Practice results").map(([, ...cells]) => cells);
  const designs = ["agents", "agents-27-december", "reader", "straight"];
  assert.deepEqual(
    practice,
    designs.map((design) => rowOf("practice", design)),
  );
});

test("T9.73 the table of backup providers comes out again from the published runs", () => {
  const folder = "providers-2026-12-30/";
  const files = readdirSync(new URL(`../../trials/${folder}`, import.meta.url));
  const runs = files
    .filter((file) => !file.startsWith("capacity-fix"))
    .flatMap((file) => [...read(folder + file).matchAll(/^\{\r?\n[\s\S]*?^\}/gm)].map(([one]) => JSON.parse(one)));
  assert.equal(runs.length, 28);
  const again = ["vaaya", "qwen", "oss", "google", "openrouter"].map((provider) => {
    const all = runs.filter(({ prov }) => prov === provider);
    const done = all.filter(({ stopped, problem }) => !stopped && !problem);
    const share = (/** @type {any[]} */ some) => (done.length ? `${some.length} of ${done.length}` : "–");
    const seconds = done.map(({ sec }) => Math.round(sec)).sort((a, b) => a - b);
    return [
      `${done.length} of ${all.length}`,
      share(done.filter(({ needs }) => needs.some(([, status]) => status === "not worked out"))),
      share(done.filter(({ replies }) => replies.some(([host]) => host.startsWith("telecom")))),
      [...new Set([seconds[0], seconds.at(-1)])].join(" to ") || "–",
      `${all.reduce((sum, { busy }) => sum + busy, 0)}`,
    ];
  });
  assert.deepEqual(
    tableUnder("Backup providers").map(([, , ...cells]) => cells),
    again,
  );
  assert.ok(!runs.some(({ needs = [] }) => needs.some(([, status]) => status === "says so")), "a run gave a yes");
});

test("T9.21 the sealed cases still match the checksum from the day they were committed", () => {
  const sum = createHash("sha256").update(read("sealed-1/cases.json").replaceAll("\r\n", "\n")).digest("hex");
  assert.equal(sum, read("sealed-1/SHA256").trim().split(/\s/)[0]);
});
