// "Not in its published answers. Its assistant told us." is a claim about a company. Code makes it, by comparing
// the company's sentence with its own facts.json, and makes none when it isn't sure (FR-101).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { MAX_QUESTION, Needs } from "../../sites/fallback/needs.js";
import { challenge, labelOn, openPage, runSecondBackup } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const NOTE = "We must be switched on within an hour";
const LINE = "Not in its published answers. Its assistant told us.";
const { on_request, ...PUBLISHED } = JSON.parse(
  readFileSync(new URL("../../sites/backup-two/facts.json", import.meta.url), "utf8"),
);
const TWO_HOURS = on_request[0];

// The module keeps the browser's fetch from when it loads, so the test's own must be there first.
const realFetch = globalThis.fetch;
let answerWith = /** @type {(url: string) => any} */ (() => Response.json(PUBLISHED));
const fetched = [];
globalThis.fetch = async (url) => {
  fetched.push(String(url));
  return answerWith(String(url));
};
const { isUnpublished, markUnpublished } = await import("../../sites/fallback/published.js");
globalThis.fetch = realFetch;

const ASKED = new Needs(NOTE, "Cloud X").question;

describe("T9.70 what is and isn't in the published facts", () => {
  test("the wait that only the assistant gives isn't, however it is worded", () => {
    for (const said of [
      TWO_HOURS,
      "A new one waits about two hours.",
      "The wait is roughly 120 minutes.",
      "We can switch you on at any hour, but new customers wait about 2 hours.",
      "During widespread outages, a new standby customer waits about two hours, though we normally switch on in turn.",
    ]) {
      assert.equal(isUnpublished(said, PUBLISHED.agent_facts, ASKED), true, said);
    }
  });
  test("a published fact is, word for word and in other words", () => {
    for (const said of [
      ...PUBLISHED.agent_facts,
      "We can handle 10,000 codes per hour.",
      "You can use your own sender name within one day, if our telecom has it registered.",
      "We switch customers on by phone from 09:00 to 18:00.",
    ]) {
      assert.equal(isUnpublished(said, PUBLISHED.agent_facts, ASKED), false, said);
    }
  });
  test("a sentence with nothing to compare gets no claim, nor does one that only repeats our question", () => {
    for (const said of ["We speak Tamil.", "I don't know.", "No, we can't switch you on within an hour.", ""]) {
      assert.equal(isUnpublished(said, PUBLISHED.agent_facts, ASKED), false, said);
    }
    assert.equal(isUnpublished("Not 40,000 a day.", PUBLISHED.agent_facts, "Can you send 40,000 a day?"), false);
  });
});

describe("T9.70 reading a company's facts", () => {
  const need = (by, quote) => ({ text: NOTE, status: /** @type {const} */ ("no"), by, quote });
  const replies = [{ host: "backup.example", question: ASKED }];
  const mark = (needs, signal = new AbortController().signal) =>
    markUnpublished(needs, replies, (host) => `https://${host}`, signal);

  test("each company is read once, and only one whose words are shown", async () => {
    fetched.length = 0;
    answerWith = () => Response.json(PUBLISHED);
    const all = await mark([need("backup.example", TWO_HOURS), need("backup.example", ""), need("silent.example", "")]);
    assert.deepEqual(fetched, ["https://backup.example/facts.json"]);
    assert.deepEqual(
      all.map(({ isUnpublished }) => isUnpublished),
      [true, undefined, undefined],
    );
  });
  test("a time that is only a number in the facts counts as published", async () => {
    answerWith = () => Response.json({ ...PUBLISHED, answers: { x: { answer: "recovers", restart_minutes: 120 } } });
    assert.equal((await mark([need("backup.example", TWO_HOURS)]))[0].isUnpublished, undefined);
  });
  test("when the facts can't be read, nothing is claimed", async () => {
    for (const [why, answer] of Object.entries({
      "it has none": () => new Response("", { status: 404 }),
      "they aren't JSON": () => new Response("<p>Hello</p>"),
      "they have another shape": () => Response.json({ facts: ["We are open."] }),
      "they are null": () => Response.json(null),
      "the site is down": () => Promise.reject(new TypeError("Failed to fetch")),
    })) {
      answerWith = answer;
      assert.equal((await mark([need("backup.example", TWO_HOURS)]))[0].isUnpublished, undefined, why);
    }
  });
});

describe("T9.70 the first question asks for the longest wait", () => {
  const question = (note) => new Needs(note, "Cloud X", [], true).question;
  test("only when a need says how soon the customer must be switched on", () => {
    for (const note of [NOTE, "We need to be live in 30 minutes", "Onboarding within two days"])
      assert.match(question(note), /longest wait/, note);
    for (const note of [
      "We send 25,000 codes an hour",
      "Support must answer within an hour",
      "Mostly on Saturday night",
    ])
      assert.doesNotMatch(question(note), /longest wait/, note);
  });
  test("and a need is never left out to make room for it", () => {
    const all = `${NOTE}, and we send 25,000 codes an hour`;
    assert.ok(question(all).length <= MAX_QUESTION);
    for (const part of ["within an hour", "25,000 codes an hour", "while Cloud X is down"])
      assert.ok(question(all).includes(part), part);
  });
});

describe("T9.70 on the page", () => {
  let browser;
  let sites;
  before(async () => {
    [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });
  async function challenged(t, prepare = undefined) {
    const page = await openPage(browser, sites.url("fallback"), {}, prepare);
    t.after(() => page.context().close());
    await runSecondBackup(page, sites);
    await page.getByRole("button", { name: NOTE }).click();
    const { outcome } = await challenge(page, [true]);
    return { page, outcome };
  }

  test("it is the first example, and gives a No with the line beside the company's words", async (t) => {
    const { page, outcome } = await challenged(t);
    assert.equal(await page.locator(".examples button").first().textContent(), NOTE);
    assert.equal(outcome.needs[0].isUnpublished, true);
    assert.equal(await labelOn(page), "No");
    assert.ok((await page.textContent("#verdict")).includes(LINE));
    assert.ok((await page.textContent(".doubt .need")).includes(LINE));
    await page.reload();
    await page.locator("#verdict").waitFor();
    assert.ok((await page.textContent("#verdict")).includes(LINE), "it is gone after a sign-in");
  });
  test("when the company's facts can't be read, the finding stands without the line", async (t) => {
    const { page } = await challenged(t, (page) =>
      page.route("**/facts.json", (route) =>
        route.request().frame().parentFrame() ? route.continue() : route.abort(),
      ),
    );
    assert.equal(await labelOn(page), "No");
    assert.ok(!(await page.textContent("body")).includes(LINE));
  });
});
