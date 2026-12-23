import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { runDrill } from "../../cases/run-drill.js";
import { CLOUD_X, FACTS, FIRST_BACKUP, MAIN, SECOND_BACKUP, TELECOM_T, TELECOM_U } from "../../cases/sample-world.js";
import { answerDrill } from "../../kit/answer-drill.js";
import { judge } from "../../sites/fallback/core/judge.js";

function drill(failure, lastsMinutes, backup) {
  const question = {
    drill: "d1",
    failure: failure.host,
    failure_name: failure.name,
    lasts_minutes: lastsMinutes,
    accept_minutes: 60,
    today: "2026-12-23",
  };
  const setup = { question, main: MAIN, backup };
  const ask = (host) => (FACTS[host] ? answerDrill(FACTS[host], question) : { missing: "no answer" });
  return { setup, ...runDrill(setup, ask) };
}

describe("T2.4 the sample world gives the table in section 2 of the architecture", () => {
  const table = [
    [CLOUD_X, 240, "dont_count", "holds"],
    [TELECOM_T, 240, "fails_too", "holds"],
    [TELECOM_U, 240, "holds", "fails_too"],
    [CLOUD_X, 30, "not_needed", "not_needed"],
    [TELECOM_T, 30, "holds", "holds"],
    [TELECOM_U, 30, "holds", "holds"],
  ];
  for (const [failure, lasts, first, second] of table) {
    test(`${failure.name} for ${lasts} minutes: first ${first}, second ${second}`, () => {
      assert.equal(drill(failure, lasts, FIRST_BACKUP).result.verdict, first);
      assert.equal(drill(failure, lasts, SECOND_BACKUP).result.verdict, second);
    });
  }

  test("the ready-made drill names Telecom T and its 4 h 10 min", () => {
    const { reasons, based_on } = drill(CLOUD_X, 240, FIRST_BACKUP).result;
    assert.equal(reasons.backup.reason, "contradicted");
    assert.deepEqual(reasons.backup.disagrees, [{ company: TELECOM_T.host, back_after_minutes: 250 }]);
    assert.deepEqual(based_on, [FIRST_BACKUP, TELECOM_T.host]);
  });
  test("both suppliers need Telecom T, and the result says so", () => {
    assert.deepEqual(drill(CLOUD_X, 240, FIRST_BACKUP).result.shared, [TELECOM_T.host]);
  });
  test("a backup that holds still names the cloud nobody could confirm", () => {
    const { unchecked } = drill(TELECOM_U, 240, FIRST_BACKUP).result;
    assert.deepEqual(unchecked, [{ company: TELECOM_T.host, needs: CLOUD_X.host }]);
  });
  test("a short failure still warns about a backup that doesn't add up", () => {
    const { warnings } = drill(CLOUD_X, 30, FIRST_BACKUP).result;
    assert.deepEqual(warnings, [{ code: "backup is unclear", company: FIRST_BACKUP }]);
  });
  test("unticking Telecom T hides the bad news, and the page can say so", () => {
    const { setup, answers } = drill(CLOUD_X, 240, FIRST_BACKUP);
    const without = { ...answers, [TELECOM_T.host]: { missing: "not asked" } };
    const { verdict, warnings, ask_next } = judge({ ...setup, answers: without });
    assert.equal(verdict, "not_known");
    assert.deepEqual(warnings, [{ code: "you chose not to ask", company: TELECOM_T.host }]);
    assert.deepEqual(ask_next, [{ company: TELECOM_T.host, needed_by: FIRST_BACKUP, reason: "not asked" }]);
  });
});
