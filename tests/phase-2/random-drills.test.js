import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { runStudy } from "../../cases/simulate.js";

/** Counts whose name says something went wrong. */
const faults = (totals) =>
  Object.fromEntries(Object.entries(totals).filter(([name]) => /wrong|changed|improved|circle/.test(name)));

test("T2.7 over 100,000 drills with true answers: no wrong verdict, and asking less never helps", async () => {
  const totals = await runStudy({ study: "truthStudy", drills: 100_000 });
  assert.ok(totals.drills >= 100_000);
  for (const verdict of ["holds", "not_needed", "fails_too", "dont_count", "not_known"]) {
    assert.ok(totals[`verdict ${verdict}`] > 1000, `too few "${verdict}" to prove anything`);
  }
  assert.deepEqual(faults(totals), {});
});

test("T2.6 with circles and false answers, no holds rests on a circle", async () => {
  const totals = await runStudy({ study: "circleStudy", drills: 50_000 });
  assert.ok(totals["verdict holds"] > 500, "too few holds to prove anything");
  assert.deepEqual(faults(totals), {});
});

test("T2.8 when the companies in a condition stay up, the condition is right", async () => {
  const totals = await runStudy({ study: "conditionStudy", drills: 40_000, options: { silentShare: 0.5 } });
  assert.ok(totals["condition met"] > 5000, "too few conditions to prove anything");
  assert.equal(totals["with a condition"], totals["not known"]);
  assert.deepEqual(faults(totals), {});
});

describe("T2.12 the table of useful drills in section 3.2 of the requirements still holds", () => {
  const requirements = readFileSync(new URL("../../docs/requirements.md", import.meta.url), "utf8");
  const rows = {
    Nobody: { silentSuppliers: true, silentShare: 1 },
    "Both suppliers, but no company behind them": { silentSuppliers: false, silentShare: 1 },
    "Both suppliers, and half the companies behind them": { silentSuppliers: false, silentShare: 0.5 },
  };
  for (const [label, who] of Object.entries(rows)) {
    test(label, async () => {
      const line = requirements.split("\n").find((text) => text.startsWith(`| ${label} |`));
      const published = line.match(/\d+(?=%)/g).map(Number);
      for (const [index, knownShare] of [0, 0.5, 1].entries()) {
        const totals = await runStudy({ study: "silenceStudy", drills: 6_000, options: { ...who, knownShare } });
        const measured = (100 * (totals.useful ?? 0)) / totals.drills;
        assert.ok(
          Math.abs(measured - published[index]) <= 3,
          `${measured.toFixed(1)}% now, ${published[index]}% published`,
        );
        assert.deepEqual(faults(totals), {});
      }
    });
  }
});
