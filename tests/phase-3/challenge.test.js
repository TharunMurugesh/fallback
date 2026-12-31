import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { NAMES } from "../../scripts/hosts.js";
import { MODELS } from "../../scripts/local-proxy.js";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { challenge as challengeOn, newest, runSecondBackup } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const FIRST_REPLY =
  "New standby customers can send up to 10,000 codes an hour. We can add more within the hour, if our telecom has room.";
const SECOND_REPLY =
  "Any business customer can add 20,000 texts an hour at once, on top of what it sends now. A login code is one text. More than that needs five working days' notice.";

let browser;
let sites;
let page;
let changeReply; // Lets one test make the scripted model misbehave.
let model;

before(async () => {
  model = scriptedModel({ change: (...args) => changeReply(...args) });
  sites = await startSites({ ai: model, unitsPerVisitor: 100_000 });
  browser = await launchBrowser();
});
after(async () => {
  await browser?.close();
  await sites?.close();
});
beforeEach(async (t) => {
  changeReply = (reply) => reply;
  page = await openPage(sites);
  t.after?.(() => page.context().close());
});

async function openPage(on) {
  const context = await browser.newContext();
  context.setDefaultTimeout(15_000);
  const opened = await context.newPage();
  await opened.goto(on.url("fallback"));
  await opened.locator("#run:enabled").waitFor();
  return opened;
}

async function runDrill(on = page, from = sites) {
  await runSecondBackup(on, from);
  assert.equal(await verdict(on), "Stays up if Cloud X fails, on Quillping's word");
}
const verdict = (on = page) => on.textContent("#verdict-title");
const chatHistory = () => page.evaluate(() => window.__nsweb.engine.history.map((entry) => entry.content));
/** A message in the chat, sent as the runtime's own panel would. */
const sayInChat = (text) => page.evaluate((message) => window.__nsweb.engine.runTurn(message), text);

/** Answers each card in turn. No company may be contacted before its own card is answered. */
function challenge(decisions, on = page, from = sites) {
  const start = from.requests.length;
  return challengeOn(on, decisions, {
    onCard({ host }) {
      const early = from.requests.slice(start).filter((request) => request.host === host);
      assert.deepEqual(early, [], `${host} was contacted before its card was answered`);
    },
  });
}

const replies = (outcome) => outcome.replies.map((entry) => entry.reply);
const isFor = (input, tool) => (input.tools ?? []).some((entry) => entry.function.name === tool);
const hasResult = (input, tool) => input.messages.some((message) => message.role === "tool" && message.name === tool);

test("T3.4 it asks the backup, then its telecom, each after its own card", async () => {
  await runDrill();
  const from = sites.requests.length;
  const { cards, outcome } = await challenge([true, true]);

  assert.equal(cards[0].title, `May we ask ${NAMES["backup-two"]}'s assistant?`);
  assert.equal(cards[0].host, sites.host("backup-two"));
  assert.equal(cards[0].question, "What most often stops a new standby customer from using your service?");
  assert.equal(cards[1].host, sites.host("telecom-u"));
  assert.deepEqual(replies(outcome), [FIRST_REPLY, SECOND_REPLY]);
  assert.equal(outcome.stopped, null);
  assert.equal(outcome.model, MODELS.default);
  assert.ok(outcome.modelCalls <= 9, `${outcome.modelCalls} model calls`);

  const asked = new Set(sites.requests.slice(from).map((request) => request.host.split(".")[0]));
  assert.deepEqual([...asked].sort(), ["backup-two", "proxy", "telecom-u"]);
  assert.equal(await verdict(), "Stays up if Cloud X fails, on Quillping's word");
});

test("T3.4 a company hears only the needs that the visitor saw on the card", async () => {
  await runDrill();
  await page.fill("#note", "We are Secret Bank Ltd. We send 60,000 codes an hour");
  changeReply = (normal, input) =>
    isFor(input, "supplier") && hasResult(input, "website_read_result") && !hasResult(input, "website_split_note")
      ? { tools: [["website_split_note", { needs: ["We send 60,000 codes an hour"] }]] }
      : normal;
  const from = model.calls.length;
  const { cards, outcome } = await challenge([true, true]);
  const calls = model.calls.slice(from).map(({ input }) => input);
  const withName = calls.filter((input) => JSON.stringify(input).includes("Secret Bank"));
  assert.ok(withName.length > 0);
  assert.ok(withName.every((input) => isFor(input, "supplier")));
  assert.ok(cards[0].question.includes("60,000 codes an hour"));
  assert.deepEqual(outcome.leftOut, ["We are Secret Bank Ltd"]);
});

describe("T3.4 what the visitor refuses isn't asked", () => {
  test("the first card: nobody is asked", async () => {
    await runDrill();
    const { outcome } = await challenge([false]);
    assert.deepEqual(replies(outcome), []);
    assert.deepEqual(
      outcome.notAsked.map(({ by }) => by),
      ["visitor"],
    );
  });
  test("the second card: the first reply stays", async () => {
    await runDrill();
    const { outcome } = await challenge([true, false]);
    assert.deepEqual(replies(outcome), [FIRST_REPLY]);
    assert.equal(outcome.notAsked[0].by, "visitor");
  });
});

describe("T3.4 the page overrules its own agents", () => {
  /** The challenger's reply at the step after `done`, replaced. */
  const at = (done, reply) => {
    changeReply = (normal, input) => {
      const isDone = hasResult(input, "company_behind") || hasResult(input, "website_report_findings");
      return isFor(input, "supplier") && hasResult(input, done) && !isDone ? reply : normal;
    };
  };

  test("a second question that names the supplier gets no card", async () => {
    await runDrill();
    for (const naming of [
      NAMES["backup-two"].toUpperCase(),
      "the backup two",
      sites.host("backup-two"),
      "BACKUP-TWO",
    ]) {
      at("website_follow_up", {
        tools: [["company_behind", { request: `Can you add 50,000 texts for ${naming} today?` }]],
      });
      const { outcome } = await challenge([true]);
      assert.equal(outcome.notAsked[0].why, "the question names your supplier", naming);
      assert.deepEqual(replies(outcome), [FIRST_REPLY]);
    }
  });
  test("both companies at once: the telecom gets no card until the backup has replied", async () => {
    await runDrill();
    const early = { tools: [["company_behind", { request: "Any room?" }]] };
    let sent = false;
    changeReply = (normal, input) => {
      if (sent || !isFor(input, "supplier") || !hasResult(input, "website_read_result")) return normal;
      sent = true;
      return early;
    };
    const { outcome } = await challenge([true]);
    assert.deepEqual(outcome.notAsked, [], "it has no address to ask yet");
    assert.deepEqual(replies(outcome), [FIRST_REPLY]);
  });
  test("a model that misquotes a company can't change the pinned reply", async () => {
    await runDrill();
    at("supplier", { text: "The backup said it can send a million codes an hour." });
    const { outcome } = await challenge([true]);
    assert.deepEqual(replies(outcome), [FIRST_REPLY]);
  });
  test("a model that never stops calling is stopped at 16 calls", async () => {
    await runDrill();
    changeReply = (normal, input) =>
      isFor(input, "challenger")
        ? {
            tools: [
              ["website_read_result", {}],
              ["challenger", { request: "Again" }],
            ],
          }
        : isFor(input, "supplier")
          ? { tools: [["website_read_result", {}]] }
          : normal;
    const from = model.calls.length;
    await page.click("#start-challenge");
    await page.locator("#challenge-problem", { hasText: "called the AI model too many times" }).waitFor();
    assert.equal(model.calls.length - from, 16);
  });
});

test("T3.4 outside a challenge the chat can't reach any company, even after one", async () => {
  await runDrill();
  await challenge([true, true]);
  const state = await page.evaluate(() => ({
    slots: ["supplier", "company_behind"].map((slot) => window.__nsweb.engine.top.network.getLink(slot)),
    saved: Object.keys(localStorage).filter((key) => key.includes("link")),
  }));
  assert.deepEqual(state, { slots: [null, null], saved: [] });

  changeReply = (normal, input) => {
    if (isFor(input, "challenger") && !hasResult(input, "challenger"))
      return { tools: [["challenger", { request: "Ask" }]] };
    if (isFor(input, "supplier") && !hasResult(input, "supplier"))
      return { tools: [["supplier", { request: "Hello?" }]] };
    return isFor(input, "challenger") ? { text: "Done" } : normal;
  };
  const from = sites.requests.length;
  await sayInChat("Ask my backup something");
  const asked = new Set(sites.requests.slice(from).map((request) => request.host.split(".")[0]));
  assert.deepEqual([...asked], ["proxy"]);
  assert.equal(await page.locator("#challenge-card").count(), 0);
});

test("T3.4 a visitor who takes two minutes to read a card loses no time", async () => {
  await page.clock.install();
  await runDrill();
  await page.click("#start-challenge");
  await page.locator("#challenge-card").waitFor();
  await page.clock.fastForward("02:00");
  await page.click("#ask-yes");
  await page.locator("#ask-title", { hasText: NAMES["telecom-u"] }).waitFor();
  await page.click("#ask-yes");
  await page.locator(".doubt").waitFor();
  assert.equal((await newest(page)).stopped, null);
});

test("T3.4 stopping ends it at once, and the abandoned turn stays blocked", async () => {
  await runDrill();
  await sayInChat("Why?");
  await page.click("#start-challenge");
  await page.locator("#challenge-card").waitFor();
  const calls = model.calls.length;
  await page.click("#stop-challenge");
  await page.locator("#challenge-problem", { hasText: "Stopped" }).waitFor();
  assert.equal(await newest(page), null, "nobody was asked, so there is no doubt to keep");
  await page.waitForTimeout(500);
  assert.equal(model.calls.length, calls);
  assert.equal(await page.locator("#challenge-card").count(), 0);

  const history = await chatHistory();
  assert.equal(history.length, 2);
  assert.equal(history[0], "Why?");

  const { outcome: next } = await challenge([true, true]); // Everything is back to normal.
  assert.deepEqual(replies(next), [FIRST_REPLY, SECOND_REPLY]);
});

test("T3.4 the chat keeps its history and gains the summary", async () => {
  await runDrill();
  await sayInChat("Why?");
  await challenge([true, true]);
  const history = await chatHistory();
  assert.equal(history.length, 4);
  assert.equal(history[0], "Why?");
  assert.match(history[3], /^You named no need/);
});

test("T3.4 with too little allowance left, no challenge starts and no company is asked", async () => {
  const own = await startSites({ unitsPerVisitor: 199 });
  const opened = await openPage(own);
  try {
    await runDrill(opened, own);
    const from = own.requests.length;
    await opened.click("#start-challenge");
    await opened
      .locator("#challenge-problem", {
        hasText: /You've used today's free AI challenges\. You get more at \d+:\d\d [AP]M\./,
      })
      .waitFor();
    assert.deepEqual([...new Set(own.requests.slice(from).map((request) => request.path))], ["/v1/challenge"]);
  } finally {
    await opened.context().close();
    await own.close();
  }
});

test("T3.4 when the plan's units run out in the middle, no company gets the proxy's words", async () => {
  await runDrill();
  changeReply = (normal, input) => {
    if (!input.tools) throw new Error("3036: You have used up your daily free allocation of 10,000 neurons.");
    return normal;
  };
  const { outcome } = await challenge([true]);
  assert.equal(outcome.stopped, "allowance");
  assert.deepEqual(replies(outcome), [null]);
});
