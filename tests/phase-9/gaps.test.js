// The findings of the review that the first plan missed: closing words that nobody checked, a site with
// several assistants, and a runtime that lost a part our safety rules need.

import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { chooseNetwork, networkText } from "../../sites/fallback/network.js";
import { missingParts } from "../../sites/fallback/runtime-parts.js";
import { conclusion, shortConclusion } from "../../sites/fallback/words.js";
import { challenge, headline, openPage, runSecondBackup } from "../support/page.js";
import { editFile, editJson, launchBrowser, startSites } from "../support/sites.js";

const NOTE = "We send 25,000 codes an hour, mostly on Saturday night";
const FALSE_CLAIM = "Good news: all your needs are covered, and you can rely on the backup.";
let browser;
let sites;
let changeReply;
const model = scriptedModel({ change: (...args) => changeReply(...args) });

/** Telecom U also has an assistant about jobs, listed before the one that is marked for drills. */
const withTwoAssistants = {
  "telecom-u": (folder) =>
    editJson(join(folder, "agent-manifest.json"), (manifest) => ({
      ...manifest,
      networks: [{ ...manifest.networks[0], name: "jobs_assistant", tags: [] }, ...manifest.networks],
    })),
};

before(async () => {
  [sites, browser] = await Promise.all([
    startSites({ ai: model, unitsPerVisitor: 100_000, changes: withTwoAssistants }),
    launchBrowser(),
  ]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});
beforeEach(() => {
  changeReply = (reply) => reply;
});

async function visit(t, on = sites) {
  const page = await openPage(browser, on.url("fallback"));
  t.after(() => page.context().close());
  return page;
}

describe("T9.29 a challenge ends in code's words, and never in a model's", () => {
  const need = (text, status, by = "u.example") => ({ text, status, by, quote: "" });
  const about = (needs, more = {}) =>
    conclusion({ note: "a note", supplier: "b.example", needs, replies: [{ reply: "Yes." }], ...more }, (host) =>
      host === "b.example" ? "Backup" : "Telecom U",
    );

  test("the bad news comes first, and only a proved yes is called one", () => {
    const text = about([need("25,000 an hour", "yes"), need("Saturday night", "no"), need("our name", "depends")]);
    assert.equal(
      text,
      `Don't rely on Backup for "Saturday night": Telecom U says no. Still open: "our name". Settle it before you rely on Backup. They say yes to "25,000 an hour". Get that in writing.`,
    );
  });
  for (const status of ["no", "depends", "nobody knows", "not asked", "no reply", "not worked out"]) {
    test(`a need that is "${status}" is never in the list of yes`, () => {
      assert.doesNotMatch(about([need("x", status)]), /They say yes/);
    });
  }
  test("T9.79 the short ending counts every need, and names none", () => {
    const short = (...statuses) =>
      shortConclusion(
        {
          note: "a note",
          supplier: "b.example",
          needs: statuses.map((status) => need("x9", status)),
          replies: [{ reply: "Yes." }],
        },
        (host) => host,
      );
    assert.equal(short("no"), "They say no to this need.");
    assert.equal(short("depends"), "This need is still open.");
    assert.equal(short("no", "no"), "Of 2 needs, they say no to 2.");
    assert.equal(
      short("no", "nobody knows", "not asked", "says so", "yes"),
      "Of 5 needs, they say no to 1, 2 are still open, 1 is for you to read and they say yes to 1. Get a yes in writing.",
    );
  });
  test("without a note or a reply it says so", () => {
    assert.match(about([], { note: "" }), /^You named no need/);
    assert.match(about([need("x", "no reply")], { replies: [{ reply: null }] }), /^Nobody replied/);
  });

  test("a false claim by our own agents reaches neither the page nor the chat", async (t) => {
    changeReply = (normal, input) =>
      input.tools?.length > 0 && !normal.tools && normal.text ? { text: FALSE_CLAIM } : normal;
    const page = await visit(t);
    await runSecondBackup(page, sites);
    await page.fill("#note", NOTE);
    await challenge(page, [true, true]);
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
    const text = await page.evaluate(() => document.querySelector("#drill").textContent);
    assert.ok(!text.includes("Good news"), "the page shows it");
    assert.match(await page.textContent(".comes-to"), /^What it comes toOf \d needs, they say no to \d/);
    const last = await page.locator("#ns-msgs .bot").last().textContent();
    assert.match(last, /^About the challenge: Don't rely on/);
    const remembered = await page.evaluate(() => window.__nsweb.engine.history.at(-1).content);
    assert.equal(`About the challenge: ${remembered}`, last);
  });

  test("each reply shows where and when it was asked", async (t) => {
    const page = await visit(t);
    await runSecondBackup(page, sites);
    await challenge(page, [true, true]);
    const [first] = await page.locator(".doubt .asked-at").allTextContents();
    assert.match(first, new RegExp(`^Asked on .*\\d\\d:\\d\\d, at ${sites.host("backup-two")}$`));
  });
});

describe("T9.30 a site with several assistants", () => {
  const drills = { name: "drills", tags: ["agentified-website", "fallback-answer/1"] };
  test("the one marked for drills is asked, and otherwise the first", () => {
    assert.deepEqual(chooseNetwork([{ name: "jobs" }, drills]), { name: "drills", of: 2, isMarked: true });
    assert.deepEqual(chooseNetwork([{ name: "jobs" }, { name: "sales" }]), { name: "jobs", of: 2, isMarked: false });
    assert.equal(networkText(chooseNetwork([drills])), "", "with one there is nothing to say");
  });
  test("a list that can't be used gives none", () => {
    for (const bad of [undefined, null, "x", [], [null], [{ name: "a/b" }], [{ name: "x".repeat(81) }]]) {
      assert.equal(chooseNetwork(bad), null);
    }
  });
  test("the card names it, before the visitor approves", async (t) => {
    const page = await visit(t);
    await runSecondBackup(page, sites);
    await page.click("#start-challenge");
    await page.locator("#challenge-card").waitFor();
    assert.equal(await page.locator("#which-assistant").count(), 0, "the backup has only one");
    const first = await page.locator("#challenge-card").elementHandle();
    await page.click("#ask-yes");
    await first.waitForElementState("hidden");
    assert.equal(
      await page.textContent("#which-assistant"),
      'This site has 2 assistants. We ask "telecom_u_assistant", the one it marks for drills.',
    );
    await page.click("#stop-challenge");
  });
});

describe("T9.31 a new runtime that lost a part our safety rules need", () => {
  const engine = () => ({
    ...{ runTurn() {}, history: [], trace: new EventTarget(), onConsent: null, onLinkRequired: null },
    ...{ _persistLink() {}, _forgetLink() {} },
    top: { base: "x", network: { name: "n", setLink() {} }, llm: { baseUrl: "x", publisherFunded: true } },
  });
  test("each lost part is named", () => {
    assert.deepEqual(missingParts(engine()), []);
    assert.deepEqual(missingParts({ ...engine(), _persistLink: undefined }), ["_persistLink()"]);
    const { onConsent: _, ...without } = engine();
    assert.deepEqual(missingParts(without), ["onConsent"]);
    assert.equal(missingParts({}).length, 12);
  });
  test("the assistant stays off, says so, and drills still work", async (t) => {
    const own = await startSites({
      changes: {
        fallback: (folder) =>
          editFile(join(folder, "runtime/engine.js"), (code) => code.replaceAll("_forgetLink", "_dropLink")),
      },
    });
    t.after(() => own.close());
    const page = await visit(t, own);
    await page.waitForFunction(() => /couldn't load/.test(document.querySelector("#assistant-status").textContent));
    assert.equal(await page.locator("#assistant").evaluate((panel) => panel.inert), true);
    await page.selectOption("[name=backup]", own.host("backup-two"));
    await page.click("#run");
    await page.locator("#card").waitFor();
    await page.click("#ask");
    await page.waitForFunction(() => document.querySelector("#verdict, #card"));
    await page.click("#ask");
    await page.locator("#verdict").waitFor();
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
    assert.equal(await page.locator("#start-challenge").isDisabled(), true);
  });
});
