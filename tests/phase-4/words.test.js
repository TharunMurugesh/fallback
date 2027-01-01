// Every result has a full set of plain sentences. Wording lives in one file, so it is tested in one.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CASES } from "../../cases/known-answers.js";
import { createRandom, createWorld, hasSite, hopefulAnswer } from "../../cases/random-world.js";
import { runDrill } from "../../cases/run-drill.js";
import { CLOUD_X, FACTS, FIRST_BACKUP, MAIN, SECOND_BACKUP, TELECOM_T } from "../../cases/sample-world.js";
import { answerDrill } from "../../kit/answer-drill.js";
import { NAMES } from "../../scripts/hosts.js";
import { judge } from "../../sites/fallback/core/judge.js";
import { answerInShort, duration, explain, inWords, list } from "../../sites/fallback/words.js";

const UNLESS = "(, as long as .+ stays? up)?";
const HEADLINES = {
  holds: new RegExp(`^Stays up if .+ fails(, on .+'s word)?${UNLESS}$`),
  not_needed: new RegExp(`^Backup not needed(, on .+'s word)?${UNLESS}$`),
  fails_too: /^Goes down too if .+ fails$/,
  dont_count: /^(Don't count on it|Goes down|Comes back too late) if .+ fails$/,
  not_known: /^Not known(\. (It stays up|The backup isn't needed) if .+ stays? up)?$/,
};

/** The same, when the verdict rests on something the user entered. It never plainly "stays up" (FR-58). */
const HEADLINES_ON_A_READING = {
  holds: new RegExp(`^On your own reading, it would stay up if .+ fails${UNLESS}$`),
  not_needed: new RegExp(`^On your own reading, the backup wouldn't be needed${UNLESS}$`),
  fails_too: /^On your own reading, it would go down too if .+ fails$/,
  dont_count: /^On your own reading, (don't count on it|it would go down|it would come back too late) if .+ fails$/,
  not_known:
    /^On your own reading, still not known(\. (It would stay up|The backup wouldn't be needed) if .+ stays? up)?$/,
};

/** Without anything from a challenge, the label can only come from the drill. */
const LABELS = { holds: null, not_needed: null, fails_too: "No", dont_count: "No", not_known: "Unknown" };

/** What must be true of the words for any result at all. */
function checkWords(finished, about) {
  const words = explain(finished);
  const causes = words.causes.map(({ text }) => text);
  const everything = [words.setting, words.headline, ...causes, ...words.because, ...words.notes, ...words.askNext];
  for (const sentence of everything) {
    assert.doesNotMatch(sentence, /undefined|null|NaN|\[object|\.\.| {2}|\s$/, `${about}: ${sentence}`);
  }
  const headlines = finished.result.readings_used.length > 0 ? HEADLINES_ON_A_READING : HEADLINES;
  assert.match(words.headline, headlines[finished.result.verdict], about);
  const { one_sided, if_up, readings_used } = finished.result;
  const isGood = words.verdict === "holds" || words.verdict === "not_needed";
  assert.equal(words.headline.includes("'s word"), isGood && one_sided.length > 0 && readings_used.length === 0, about);
  assert.equal(isGood && /, as long as /.test(words.headline), isGood && if_up.length > 0, about);
  if (isGood && if_up.length > 0) assert.equal(words.mark, "not_known", `${about}: no tick on a condition`);
  assert.equal(words.label, LABELS[words.verdict], about);
  if (words.label) assert.equal(words.causes[0]?.label, words.label, `${about}: a label without its cause`);
  assert.ok(words.setting.includes(finished.question.failure_name), about);
  assert.ok(causes.length + words.because.length > 0, `${about}: no reason given`);
  assert.equal(words.notes.length >= finished.result.warnings.length + finished.result.unchecked.length, true, about);
  if (words.verdict === "not_known") assert.ok(words.askNext.length > 0, `${about}: nothing to ask next`);
  if (words.verdict === "holds") {
    assert.ok(
      words.notes.some((note) => /doesn't cover how much load/.test(note)),
      about,
    ); // FR-22
  }
  if (["holds", "not_needed"].includes(words.verdict)) {
    const basis = words.notes.find((note) => note.startsWith("This rests on "));
    // FR-27. The failed company is named too, but it never said anything.
    const { failure, failure_name } = finished.question;
    for (const host of finished.result.based_on) {
      const expected = host === failure ? `on ${failure_name} being back after` : (finished.names[host] ?? host);
      assert.ok(basis.includes(expected), `${about}: ${basis}`);
    }
  }
  for (const [host, answer] of Object.entries(finished.answers)) {
    assert.ok(answerInShort(answer, finished.question, host).text, about);
  }
  return words;
}

describe("T4.6 every known answer has its words", () => {
  for (const { name, drill } of CASES) {
    test(name, () => checkWords({ ...drill, names: {}, result: judge(drill) }, name));
  }
});

test("T4.6 so do 20,000 random drills, with silent, unsure and out-of-date companies", () => {
  const random = createRandom(4);
  const verdicts = new Set();
  const reasons = new Set();
  for (let i = 0; i < 20_000; i++) {
    const world = createWorld(random, { lasts: [30, 240, 1440], accepts: [15, 60, 240] });
    const { answers, result } = runDrill(world.setup, (host) => {
      if (!hasSite(host) || random.chance(0.08))
        return { missing: random.pick(["no answer", "no format", "not asked"]) };
      const answer = hopefulAnswer(host, world, random);
      if (random.chance(0.05)) return { ...answer, answer: random.pick(["unknown", "declined"]) };
      return random.chance(0.05) ? { ...answer, reviewed_on: "2020-01-01" } : answer;
    });
    checkWords({ ...world.setup, answers, names: {}, result }, `random drill ${i}`);
    verdicts.add(result.verdict);
    for (const side of [result.reasons.main, result.reasons.backup]) reasons.add(side.reason);
  }
  assert.equal(verdicts.size, 5);
  assert.ok(reasons.size >= 9, `only ${[...reasons]}`);
});

describe("T4.6 the demo's own sentences", () => {
  const names = {
    [MAIN]: NAMES["main-supplier"],
    [FIRST_BACKUP]: NAMES["backup-one"],
    [SECOND_BACKUP]: NAMES["backup-two"],
  };
  const run = (backup, change = {}) => {
    const question = {
      drill: "d1",
      failure: CLOUD_X.host,
      failure_name: CLOUD_X.name,
      lasts_minutes: 240,
      accept_minutes: 60,
      today: "2026-12-25",
      ...change,
    };
    const setup = { question, main: MAIN, backup };
    const { answers, result } = runDrill(setup, (host) => answerDrill(FACTS[host], question));
    return { ...setup, answers, result, names: { ...names, [TELECOM_T.host]: TELECOM_T.name } };
  };

  test("the first backup: names who disagrees, with its time as it gave it (FR-24)", () => {
    const words = checkWords(run(FIRST_BACKUP), "first backup");
    assert.equal(words.setting, "If Cloud X fails for 4 hours");
    assert.equal(words.headline, "Don't count on it if Cloud X fails");
    const [{ label, text }] = words.causes;
    assert.equal(label, "No");
    assert.match(
      text,
      new RegExp(
        `but ${TELECOM_T.name}, which it needs, relies on Cloud X and says it will be down for 4 h 10 min\\.$`,
      ),
    );
    assert.ok(words.notes.includes(`Both suppliers need ${TELECOM_T.name}.`));
  });
  test("a short failure doesn't need the backup, and warns that it wouldn't have helped", () => {
    const words = checkWords(run(FIRST_BACKUP, { lasts_minutes: 30 }), "short failure");
    assert.equal(words.headline, "Backup not needed, on Mottlecode's word");
    assert.match(words.notes[0], /^Don't rely on this backup yet/);
  });
});

test("T4.6 a code with no sentence is an error, not an empty line", () => {
  const [{ drill }] = CASES;
  const result = { ...judge(drill), warnings: [{ code: "a new one", company: drill.backup }] };
  assert.throws(() => explain({ ...drill, names: {}, result }), /No sentence for "a new one"/);
  assert.throws(() => answerInShort({ missing: "constructor" }, drill.question, drill.main), /No sentence/);
});

test("times and lists read as people write them", () => {
  assert.deepEqual([duration(250), duration(60), duration(5), duration(0)], ["4 h 10 min", "1 h", "5 min", "0 min"]);
  assert.deepEqual(
    [inWords(60), inWords(240), inWords(1), inWords(90)],
    ["1 hour", "4 hours", "1 minute", "90 minutes"],
  );
  assert.deepEqual(
    [list([]), list(["A"]), list(["A", "B"]), list(["A", "B", "C"])],
    ["", "A", "A and B", "A, B and C"],
  );
});
