import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { answerDrill } from "../../kit/answer-drill.js";
import { companyId, mixesAlphabets, namesAlike } from "../../sites/fallback/core/host.js";
import { judge, setupProblem } from "../../sites/fallback/core/judge.js";
import { nextToAsk } from "../../sites/fallback/core/plan.js";

const question = {
  drill: "d1",
  failure: "cloud-x.example",
  failure_name: "Cloud X",
  lasts_minutes: 240,
  accept_minutes: 60,
  today: "2026-12-23",
};
const setup = { question, main: "main.example", backup: "backup.example" };

describe("T2.3 a drill can't start with a missing or invalid set-up", () => {
  const broken = {
    "no failure": { question: { ...question, failure: "" } },
    "a length of zero": { question: { ...question, lasts_minutes: 0 } },
    "blank accepted downtime": { question: { ...question, accept_minutes: NaN } },
    "missing accepted downtime": { question: { ...question, accept_minutes: undefined } },
    "accepted downtime as text": { question: { ...question, accept_minutes: "60" } },
    "no date": { question: { ...question, today: undefined } },
    "the same supplier twice": { backup: "main.example" },
    "a supplier that isn't a host": { backup: "backup" },
  };
  for (const [name, change] of Object.entries(broken)) {
    test(name, () => {
      const input = { ...setup, ...change };
      assert.equal(typeof setupProblem(input), "string");
      assert.throws(() => judge({ ...input, answers: {} }), TypeError);
    });
  }
  test("a complete set-up has no problem, even when no downtime is accepted", () => {
    assert.equal(setupProblem(setup), null);
    assert.equal(setupProblem({ ...setup, question: { ...question, accept_minutes: 0 } }), null);
  });
});

describe("T2.5 who to ask next", () => {
  const needing = (answer, ...groups) => ({
    format: "fallback-answer/1",
    question: { drill: "d1", failure: "cloud-x.example", lasts_minutes: 240 },
    answer,
    reviewed_on: "2026-11-01",
    needs: groups.map((names) => ({
      for: "x",
      any_of: names.map((name) => ({ host: `${name}.example`, name })),
      switch_minutes: 5,
    })),
  });
  const next = (answers) => nextToAsk({ ...setup, answers });
  const mainStops = { "main.example": needing("stops", ["cloud-x"]) };

  test("both suppliers come first", () => {
    assert.deepEqual(next({}), ["main.example", "backup.example"]);
    assert.deepEqual(next(mainStops), ["backup.example"]);
  });
  test("then the companies a supplier needs, if it says it will be up in time", () => {
    assert.deepEqual(next({ ...mainStops, "backup.example": needing("works", ["t"]) }), ["t.example"]);
    assert.deepEqual(next({ ...mainStops, "backup.example": needing("stops", ["t"]) }), []);
  });
  test("nobody is asked twice, and never the failed company", () => {
    const backup = needing("works", ["t"], ["cloud-x"], ["main"]);
    const answers = { ...mainStops, "backup.example": backup, "t.example": { missing: "no answer" } };
    assert.deepEqual(next(answers), []);
  });
  test("a company named like the failed one isn't asked", () => {
    const backup = needing("works", ["t"]);
    backup.needs[0].any_of[0].name = "CLOUD X, Inc.";
    assert.deepEqual(next({ ...mainStops, "backup.example": backup }), []);
  });
  test("at most six, covering every group before any gets a second", () => {
    const backup = needing("works", ["a", "b", "c", "d"], ["e", "f"], ["g"]);
    const asked = next({ ...mainStops, "backup.example": backup });
    assert.deepEqual(
      asked,
      ["a", "e", "g", "b", "f", "c"].map((name) => `${name}.example`),
    );
    const all = Object.fromEntries(asked.map((host) => [host, { missing: "no answer" }]));
    assert.deepEqual(next({ ...mainStops, "backup.example": backup, ...all }), []);
  });
});

describe("T2.9 company IDs and names", () => {
  const cases = [
    ["Telecom-T.Example", "telecom-t.example"],
    ["telecom-t.example.", "telecom-t.example"],
    ["münchen.example", "xn--mnchen-3ya.example"],
    ["router", null],
    ["printer.local", null],
    ["shop.localhost", null],
    ["192.168.1.1", null],
    ["0x7f.1", null],
    ["[::1]", null],
    ["a.example/path", null],
    ["a.example:8080", null],
    ["user:secret@a.example", null],
    ["", null],
    [undefined, null],
    [{}, null],
  ];
  for (const [given, expected] of cases) {
    test(`${JSON.stringify(given)} -> ${expected}`, () => assert.equal(companyId(given), expected));
  }
  test("names are alike whatever the case, punctuation, word order or ending", () => {
    assert.ok(namesAlike("Cloud X", "X CLOUD, Ltd."));
    assert.ok(namesAlike("Ｃｌｏｕｄ X", "cloud x"));
    assert.ok(!namesAlike("Cloud X", "Cloud Y"));
  });
  test("names in other scripts are compared, not dropped", () => {
    assert.ok(!namesAlike("雲エックス", "電話ティー"));
    assert.ok(!namesAlike("தொலை அ", "தொலை ஆ"));
    assert.ok(!namesAlike("Связь А", "Связь Б"));
  });
  test("names are compared by how they look (BR-2)", () => {
    for (const fake of ["Cloud \u0425", "\u0421loud X", "Cl0ud X Inc.", "Clo\u00fbd X", "C\u200bloud X", "CIoud X"]) {
      assert.ok(namesAlike("Cloud X, Inc.", fake), fake);
    }
  });
  test("two alphabets in one word are found, and honest names in two scripts are left alone", () => {
    for (const name of ["T\u0435lecom V", "\u0391cme", "Cloud-P\u0430y"]) assert.ok(mixesAlphabets(name), name);
    for (const name of ["Яндекс Cloud", "NTTドコモ", "Société 3", "Телеком", "एयरटेल Business", ""]) {
      assert.ok(!mixesAlphabets(name), name);
    }
  });
});

test("T2.10 the core imports only itself and uses no clock, network, page or chance", () => {
  const folder = new URL("../../sites/fallback/core/", import.meta.url);
  const forbidden =
    /\b(fetch|document|window|localStorage|sessionStorage|XMLHttpRequest|setTimeout|process|require)\b|Date\.now|new Date\(\)|Math\.random|import\(/;
  const files = readdirSync(folder);
  const expected = [
    "answer.js",
    "host.js",
    "judge.js",
    "local-hosts.js",
    "next-failures.js",
    "plan.js",
    "reading.js",
    "register.js",
    "witness.js",
  ];
  assert.deepEqual(files.sort(), expected);
  for (const file of files) {
    const code = readFileSync(new URL(file, folder), "utf8").replace(/^\s*(\/\/|\/?\*).*$/gm, "");
    for (const [, path] of code.matchAll(/from "([^"]+)"/g)) assert.match(path, /^\.\/[\w-]+\.js$/, file);
    assert.doesNotMatch(code, forbidden, file);
  }
});

describe("T2.11 the kit turns facts into answers", () => {
  const facts = {
    service: "Codes",
    plan: "Enterprise",
    hosting: "own",
    basis: { type: "statement" },
    reviewed_on: "2026-11-01",
    needs: [{ for: "texts", any_of: [{ host: "t.example", name: "Telecom T" }] }],
    answers: {
      "works.example": { answer: "works" },
      "restart.example": { answer: "recovers", restart_minutes: 10 },
      "fixed.example": { answer: "recovers", back_after_minutes: 25 },
      "secret.example": { answer: "declined" },
      "broken.example": { answer: "recovers" },
    },
  };
  const ask = (failure, lasts_minutes = 240) => answerDrill(facts, { drill: "d1", failure, lasts_minutes });

  test("nothing on file is unknown, never works", () => {
    assert.equal(ask("other.example").answer, "unknown");
    assert.equal(ask("constructor").answer, "unknown");
  });
  test("a restart time counts from the end of the failure", () => {
    assert.equal(ask("restart.example", 30).back_after_minutes, 40);
    assert.equal(ask("restart.example", 240).back_after_minutes, 250);
    assert.equal(ask("fixed.example", 240).back_after_minutes, 25);
  });
  test("won't say gives away nothing else", () => {
    assert.deepEqual(Object.keys(ask("secret.example")), ["format", "question", "answer"]);
  });
  test("a recovery with no time stops the builder with the reason", () => {
    assert.throws(() => ask("broken.example"), /broken\.example.*restart_minutes/);
  });
});
