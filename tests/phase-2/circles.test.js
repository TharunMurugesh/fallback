import assert from "node:assert/strict";
import { test } from "node:test";
import { judge } from "../../sites/fallback/core/judge.js";

const question = {
  drill: "d",
  failure: "cloud-x.example",
  failure_name: "Cloud X",
  lasts_minutes: 240,
  accept_minutes: 60,
  today: "2026-12-23",
};
const says = (answer, ...groups) => ({
  format: "fallback-answer/1",
  question: { drill: "d", failure: "cloud-x.example", lasts_minutes: 240 },
  answer,
  reviewed_on: "2026-11-01",
  needs: groups.map((names) => ({
    for: "x",
    any_of: names.map((name) => ({ host: `${name}.example`, name })),
    switch_minutes: 0,
  })),
});

test("T2.6 a silent company can't help the backup and its telecom vouch for each other", () => {
  const answers = {
    "main.example": { missing: "no answer" },
    "backup.example": says("works", ["telecom", "main"]),
    "telecom.example": says("works", ["backup"]),
  };
  const { verdict } = judge({ question, main: "main.example", backup: "backup.example", answers });
  assert.equal(verdict, "not_known");
});
