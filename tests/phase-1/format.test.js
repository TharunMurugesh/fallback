import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { CLOUD_X, FACTS, TELECOM_T, TELECOM_U } from "../../cases/sample-world.js";
import { answerDrill } from "../../kit/answer-drill.js";
import { createReplyChecker } from "../../sites/fallback/reply.js";
import { Validator } from "../../vendor/json-schema/index.js";

const read = (path) => JSON.parse(readFileSync(new URL(`../../format/${path}`, import.meta.url), "utf8"));
const checkReply = createReplyChecker(Validator, read("fallback-answer-1.schema.json"));
const question = {
  drill: "d7",
  failure: "cloud-x.example",
  failure_name: "Cloud X",
  lasts_minutes: 240,
  accept_minutes: 60,
  today: "2026-12-23",
};
const HOST = "backup.example";

describe("T1.2 every kind of answer fits the published format", () => {
  test("there is one valid example of each of the five answers", () => {
    const examples = readdirSync(new URL("../../format/examples/", import.meta.url)).map((file) => [
      file,
      read(`examples/${file}`),
    ]);
    for (const [file, example] of examples) {
      assert.equal(`${example.answer}.json`, file);
      assert.deepEqual(checkReply(example, question, HOST), example, file);
    }
    assert.equal(examples.length, 5);
  });

  test("every sample company's answer to every failure is valid, and says all it must", () => {
    for (const [host, facts] of Object.entries(FACTS)) {
      for (const failure of [CLOUD_X, TELECOM_T, TELECOM_U]) {
        const asked = { ...question, failure: failure.host };
        const answer = checkReply(answerDrill(facts, asked), asked, host);
        assert.equal(answer.missing, undefined, `${host}, ${failure.name}: ${answer.detail}`);
        for (const field of ["applies_to", "basis", "reviewed_on", "hosting"])
          assert.ok(answer[field], `${host}: ${field}`);
      }
    }
  });

  test("a later version may add fields", () => {
    const example = { ...read("examples/works.json"), region: "South India" };
    assert.deepEqual(checkReply(example, question, HOST), example);
  });
});

describe("T1.5 a reply that breaks the format is rejected", () => {
  const works = read("examples/works.json");
  const recovers = read("examples/recovers.json");
  const without = (answer, field) => Object.fromEntries(Object.entries(answer).filter(([name]) => name !== field));
  const itself = {};
  itself.itself = itself;

  const broken = {
    "not an object": "works",
    "nothing at all": undefined,
    "a value that contains itself": itself,
    "another format": { ...works, format: "fallback-answer/2" },
    "no plan or service": without(works, "applies_to"),
    "no basis": without(works, "basis"),
    "a test with no date": { ...works, basis: { type: "test" } },
    "no review date": without(works, "reviewed_on"),
    "a review date that doesn't exist": { ...works, reviewed_on: "2026-02-31" },
    "a review date in the future": { ...works, reviewed_on: "2027-06-01" },
    "recovers with no time": without(recovers, "back_after_minutes"),
    "a time of zero": { ...recovers, back_after_minutes: 0 },
    "a note over 200 characters": { ...works, note: "x".repeat(201) },
    "seven groups": { ...works, needs: Array(7).fill(recovers.needs[0]) },
    "two companies and no switch time": { ...works, needs: [without(works.needs[0], "switch_minutes")] },
    "a needed company at a private address": {
      ...works,
      needs: [{ for: "x", any_of: [{ host: "192.168.1.1", name: "Router" }] }],
    },
    "a supplier that lists itself": { ...works, needs: [{ for: "x", any_of: [{ host: HOST, name: "Itself" }] }] },
  };
  for (const [name, reply] of Object.entries(broken)) {
    test(name, () => {
      const { missing, detail } = checkReply(reply, question, HOST);
      assert.match(missing, /^invalid/);
      assert.ok(detail, "no reason given");
    });
  }

  test("exactly 8 KB is accepted, and one byte more isn't", () => {
    const sized = (bytes) => {
      const reply = { ...works, extra: "" };
      return { ...reply, extra: "x".repeat(bytes - JSON.stringify(reply).length) };
    };
    assert.equal(checkReply(sized(8192), question, HOST).missing, undefined);
    assert.equal(checkReply(sized(8193), question, HOST).missing, "invalid");
  });
  test("the limit counts bytes, not characters", () => {
    assert.equal(checkReply({ ...works, extra: "雲".repeat(3000) }, question, HOST).missing, "invalid");
  });
  test("only the page says what is missing. A company's own word for it is dropped", () => {
    for (const missing of ["because I say so", "no answer", "constructor", { a: 1 }, 7]) {
      const answer = checkReply({ ...works, missing }, question, HOST);
      assert.deepEqual(answer, works, JSON.stringify(missing));
    }
  });
  test("an old answer is kept, so the page can show its date", () => {
    assert.equal(checkReply({ ...works, reviewed_on: "2025-01-01" }, question, HOST).reviewed_on, "2025-01-01");
  });
});
