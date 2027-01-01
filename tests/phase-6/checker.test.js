// The command that tells a supplier what is wrong with its answers, and how to put it right (FR-54).

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkSite } from "../../checker/check.mjs";
import { COMPANIES } from "../../scripts/hosts.js";
import { makeSupplierSite } from "../../scripts/supplier.js";
import { howToFix } from "../../sites/fallback/fixes.js";
import { editFile, editJson, launchBrowser, startSites } from "../support/sites.js";

const CHECKER = fileURLToPath(new URL("../../checker/check.mjs", import.meta.url));

/** The second telecom's kind of site, with its drill answer changed by this code. */
const answering = (code) => (folder) =>
  editFile(join(folder, "bridge/bridge-actions.js"), (text) => {
    const from = "answerDrill(await readFacts(), question)";
    assert.ok(text.includes(from));
    return text.replace(from, `(${code})(${from}, question)`);
  });
/** What the code makes of an answer, then the reason and the fix that the checker must give. */
const MISTAKES = {
  "no-date": [
    "({ reviewed_on, ...answer }) => answer",
    /required property "reviewed_on"/,
    /the day a person last checked/,
  ],
  "future-date": [
    '(answer) => ({ ...answer, reviewed_on: "2099-01-01" })',
    /"2099-01-01", which/,
    /Set reviewed_on to the day/,
  ],
  "old-date": ['(answer) => ({ ...answer, reviewed_on: "2020-01-01" })', /over a year ago/, /Check the answer again/],
  "clock-date": [
    "(answer) => ({ ...answer, reviewed_on: new Date().toISOString().slice(0, 10) })",
    /when the clock is moved on by 40 days/,
    /Type the date yourself/,
  ],
  "web-address": [
    '(answer) => ({ ...answer, needs: [{ for: "x", any_of: [{ host: "https://cloud.example/", name: "C" }] }] })',
    /"https:\/\/cloud\.example\/" isn't a public company's host name/,
    /host name alone/,
  ],
  "no-switch": [
    '(answer) => ({ ...answer, needs: [{ for: "x", any_of: [{ host: "a.example", name: "A" }, { host: "b.example", name: "B" }] }] })',
    /required property "switch_minutes"/,
    /how many minutes it takes to move/,
  ],
  "made-up-word": [
    '(answer) => ({ ...answer, answer: "probably" })',
    /#\/answer: .*does not match any of/,
    /Use one of "works"/,
  ],
  "other-question": [
    '(answer) => ({ ...answer, question: { ...answer.question, drill: "mine" } })',
    /about another question/,
    /unchanged/,
  ],
  crashes: ['() => { throw new Error("no idea") }', /own code failed: no idea/, /browser's console/],
};

let sites;
let browser;
before(async () => {
  const copies = Object.fromEntries(Object.entries(MISTAKES).map(([site, [code]]) => [site, answering(code)]));
  [sites, browser] = await Promise.all([
    startSites({
      copies: {
        ...copies,
        contradicts: answering(
          '(answer, { failure }) => answer.answer === "unknown" ? answer : ({ ...answer, answer: "works", back_after_minutes: undefined, hosting: undefined, needs: [{ for: "hosting", any_of: [{ host: failure, name: "Our cloud" }] }] })',
        ),
        "no-action": (folder) =>
          editJson(join(folder, "bridge/agent-manifest.json"), (manifest) => ({ ...manifest, actions: undefined })),
      },
      handlers: { ordinary: (_, response) => response.writeHead(200).end("A shop") },
    }),
    // The command itself uses Chromium, or the Chrome or Edge that is already there.
    launchBrowser(process.env.BROWSER === "firefox" ? "chromium" : undefined),
  ]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

const check = (site, options) => checkSite(sites.url(site), { browser, ...options });
/** Runs the command itself, as a supplier would. */
const run = (...args) =>
  new Promise((resolve) => {
    execFile(process.execPath, [CHECKER, ...args], (error, stdout, stderr) =>
      resolve({ code: error?.code ?? 0, output: stdout + stderr }),
    );
  });

describe("T6.3 the checker names each invalid answer, why, and the fix", { concurrency: 3 }, () => {
  for (const [site, [, why, fix]] of Object.entries(MISTAKES)) {
    test(site, async () => {
      const { problems } = await check(site);
      assert.equal(problems.length, 1, JSON.stringify(problems));
      assert.match(problems[0].why, why);
      assert.match(problems[0].fix, fix);
      assert.ok(problems[0].questions.every(({ failure, lasts_minutes }) => failure && lasts_minutes));
    });
  }

  for (const site of COMPANIES) {
    test(`${site} has nothing to fix`, async () => {
      const { problems, checked } = await check(site);
      assert.deepEqual(problems, []);
      assert.ok(checked.length >= 9, `only ${checked.length} questions`);
    });
  }

  test("a site without the format gets one problem, not one for each question", async () => {
    for (const [site, why] of Object.entries({
      ordinary: /isn't JSON|doesn't let other sites read/,
      "no-action": /no action called/,
    })) {
      const { problems, checked } = await check(site);
      assert.equal(checked.length, 1);
      assert.match(problems[0].why, why);
    }
  });

  test("an answer that no drill would believe gets a warning", async () => {
    const { problems, warnings } = await check("contradicts");
    assert.deepEqual(problems, []);
    assert.deepEqual(
      warnings.map(({ text }) => text.slice(0, 27)),
      ["You list this company as on", "You don't say where you run"],
    );
  });

  test("it also asks about the companies you name, and the ones you need", async () => {
    const { checked } = await check("backup-one", { about: ["https://aws.example/status"] });
    const asked = new Set(checked.map(({ failure }) => failure));
    assert.ok(asked.has("aws.example"));
    assert.ok(asked.has(sites.host("telecom-t")), "the telecom it needs wasn't asked about");
  });
});

describe("T6.3 the command exits with an error code", { concurrency: true }, () => {
  test("0 when every answer can be used", async () => {
    const { code, output } = await run(sites.url("backup-two"));
    assert.match(output, /cloud-x\.example fails for 30 min, 4 h and 24 h: Keeps working/);
    assert.match(output, /Every answer can be used\./);
    assert.equal(code, 0);
  });
  test("1 when one can't, with the failure, the reason and the fix", async () => {
    const { code, output } = await run(sites.url("made-up-word"));
    assert.match(
      output,
      /PROBLEM\n {3}If cloud-x\.example fails for[\s\S]*Why: #\/answer[\s\S]*Fix: Use one of "works"/,
    );
    assert.match(output, /1 problem to fix\./);
    assert.equal(code, 1);
  });
  test("2 when there is nothing to check", async () => {
    for (const [args, reason] of [
      [[], /^Use: node checker/],
      [["http://supplier.example"], /only asks sites that use https/],
      [["https://10.0.0.1"], /Only a public website/],
    ]) {
      const { code, output } = await run(...args);
      assert.match(output, reason);
      assert.equal(code, 2);
    }
  });
});

test("T6.3 the kit's own builder gives the same fixes", () => {
  const facts = {
    ...{ service: "Codes", plan: "All", basis: { type: "statement" }, reviewed_on: "2026-12-01" },
    needs: [{ for: "texts", any_of: [{ host: "https://telecom.example", name: "T" }] }],
    answers: { "cloud.example": { answer: "works" } },
  };
  const build = () => makeSupplierSite({ brand: "Us", facts, out: "never-made", today: "2026-12-25" });
  assert.throws(
    build,
    /cloud\.example: The host "https:\/\/telecom\.example" isn't.*\n {4}Use the company's public host name alone/,
  );
});

test("T6.3 every reason has a fix of its own", () => {
  const general = howToFix({ missing: "invalid", detail: "?" });
  for (const reason of [
    "no answer",
    "another question",
    "invalid date",
    "out of date",
    "failed company says it is up",
  ]) {
    assert.notEqual(howToFix({ missing: reason }), general, reason);
  }
  assert.notEqual(howToFix({ missing: "invalid", detail: "The reply is 9000 bytes. The limit is 8192." }), general);
});
