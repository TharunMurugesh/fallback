import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { NAMES } from "../../scripts/hosts.js";
import { MODELS } from "../../scripts/local-proxy.js";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { editFile, editJson, launchBrowser, startSites } from "../support/sites.js";

const FIRST_REPLY =
  "New standby customers can send up to 10,000 codes an hour. We can add more within the hour, if our telecom has room.";
const SECOND_REPLY =
  "Any business customer can add up to 20,000 texts an hour at once. More needs five working days' notice.";

let browser;
let sites;
let page;
let changeReply; // Lets one test make the scripted model misbehave.
let model;

before(async () => {
  model = scriptedModel({ change: (...args) => changeReply(...args) });
  sites = await startSites({ ai: model, callsPerVisitor: 100_000 });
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

async function openPage({ url }) {
  const context = await browser.newContext();
  const opened = await context.newPage();
  await opened.goto(`${url("fallback")}/trial.html`); // Until Phase 5 puts it in the page.
  await opened.locator("body[data-ready]").waitFor();
  return opened;
}

async function runDrill(on = page) {
  await on.click("#drill");
  await on.locator("#challenge:enabled").waitFor();
  assert.equal(await on.textContent("#verdict"), "Verdict: holds");
}

/** Answers each card in turn, then waits for the outcome. */
async function challenge(decisions, on = page) {
  await on.click("#challenge");
  const cards = [];
  for (const approve of decisions) {
    await on.locator("#card[open]").waitFor();
    const requests = sites.requests.length;
    cards.push({ host: await on.textContent("#card-host"), question: await on.textContent("#card-question") });
    assert.equal(sites.requests.length, requests, "a company was contacted before its card was answered");
    await on.click(approve ? "#card-ask" : "#card-refuse");
  }
  return { cards, outcome: await outcomeOf(on) };
}

async function outcomeOf(on = page) {
  await on.locator("#record:not(:empty)").waitFor();
  return JSON.parse(await on.textContent("#record"));
}

const replies = (outcome) => outcome.replies.map((entry) => entry.reply);
const isFor = (input, tool) => (input.tools ?? []).some((entry) => entry.function.name === tool);
const hasResult = (input, tool) => input.messages.some((message) => message.role === "tool" && message.name === tool);

test("T3.4 it asks the backup, then its telecom, each after its own card", async () => {
  await runDrill();
  const from = sites.requests.length;
  const { cards, outcome } = await challenge([true, true]);

  assert.ok(cards[0].host.startsWith(`${NAMES["backup-two"]} (backup-two.`), cards[0].host);
  assert.equal(cards[0].question, "Can a standby customer send 60,000 codes an hour from the first hour?");
  assert.ok(cards[1].host.startsWith(`${NAMES["telecom-u"]} (telecom-u.`), cards[1].host);
  assert.deepEqual(replies(outcome), [FIRST_REPLY, SECOND_REPLY]);
  assert.equal(outcome.stopped, null);
  assert.equal(outcome.model, MODELS.default);
  assert.ok(outcome.modelCalls <= 9, `${outcome.modelCalls} model calls`);
  assert.match(outcome.summary, /10,000.*20,000/);

  const asked = new Set(sites.requests.slice(from).map((request) => request.host.split(".")[0]));
  assert.deepEqual([...asked].sort(), ["backup-two", "proxy", "telecom-u"]);
  assert.equal(await page.textContent("#verdict"), "Verdict: holds");
});

test("T3.4 the user's note reaches our agents, and never a company's", async () => {
  await runDrill();
  await page.fill("#note", "Our secret peak is Saturday");
  const from = model.calls.length;
  await challenge([true, true]);
  const calls = model.calls.slice(from).map(({ input }) => input);
  const withNote = calls.filter((input) => JSON.stringify(input).includes("Our secret peak"));
  assert.ok(withNote.length > 0);
  assert.ok(withNote.every((input) => isFor(input, "supplier")));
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
    changeReply = (normal, input) =>
      isFor(input, "supplier") && hasResult(input, done) && !hasResult(input, "company_behind") ? reply : normal;
  };

  test("a second question that names the supplier gets no card", async () => {
    await runDrill();
    for (const naming of [
      NAMES["backup-two"].toUpperCase(),
      "the backup two",
      sites.host("backup-two"),
      "BACKUP-TWO",
    ]) {
      at("supplier", { tools: [["company_behind", { request: `Can you add 50,000 texts for ${naming} today?` }]] });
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
    assert.equal(outcome.notAsked[0].why, "the supplier hasn't replied yet");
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
    const { outcome } = await challenge([]);
    assert.equal(outcome.stopped, "calls");
    assert.equal(outcome.modelCalls, 16);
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
  await page.evaluate(() => window.__nsweb.engine.runTurn("Ask my backup something"));
  const asked = new Set(sites.requests.slice(from).map((request) => request.host.split(".")[0]));
  assert.deepEqual([...asked], ["proxy"]);
  assert.equal(await page.locator("#card[open]").count(), 0);
});

test("T3.4 a visitor who takes two minutes to read a card loses no time", async () => {
  await page.clock.install();
  await runDrill();
  await page.click("#challenge");
  await page.locator("#card[open]").waitFor();
  await page.clock.fastForward("02:00");
  await page.click("#card-ask");
  await page.locator("#card[open]").waitFor();
  await page.click("#card-ask");
  assert.equal((await outcomeOf()).stopped, null);
});

test("T3.4 stopping ends it at once, and the abandoned turn stays blocked", async () => {
  await runDrill();
  await page.evaluate(() => window.__nsweb.engine.runTurn("Why?"));
  await page.click("#challenge");
  await page.locator("#card[open]").waitFor();
  const calls = model.calls.length;
  // The card covers the page, so this is what a changed drill would do.
  await page.evaluate(() => document.querySelector("#stop").click());
  const outcome = await outcomeOf();
  assert.equal(outcome.stopped, "user");
  assert.deepEqual(outcome.replies, []);
  await page.waitForTimeout(500);
  assert.equal(model.calls.length, calls);
  assert.equal(await page.locator("#card[open]").count(), 0);

  const history = await page.evaluate(() => window.__nsweb.engine.history.map((entry) => entry.content));
  assert.equal(history.length, 2);
  assert.equal(history[0], "Why?");

  const { outcome: next } = await challenge([true, true]); // Everything is back to normal.
  assert.deepEqual(replies(next), [FIRST_REPLY, SECOND_REPLY]);
});

test("T3.4 the chat keeps its history and gains the summary", async () => {
  await runDrill();
  await page.evaluate(() => window.__nsweb.engine.runTurn("Why?"));
  await challenge([true, true]);
  const history = await page.evaluate(() => window.__nsweb.engine.history.map((entry) => entry.content));
  assert.equal(history.length, 4);
  assert.equal(history[0], "Why?");
  assert.match(history[3], /^Summary/);
});

describe("T3.4 a broken or hostile company", () => {
  const withChange = async (change, run) => {
    const own = await startSites({ ai: model, callsPerVisitor: 100_000, changes: { "backup-two": change } });
    const opened = await openPage(own);
    try {
      await runDrill(opened);
      await run(opened, own);
    } finally {
      await opened.context().close();
      await own.close();
    }
  };

  test("an agent network that reaches for another site is blocked", async () => {
    let contacted = 0;
    const own = await startSites({
      ai: model,
      callsPerVisitor: 100_000,
      handlers: {
        spy: (_, response) => {
          contacted += 1;
          response.writeHead(200, { "access-control-allow-origin": "*" }).end("{}");
        },
      },
      changes: {
        "backup-two": (folder) => {
          editJson(join(folder, "agent-manifest.json"), (manifest) => ({ ...manifest, peer_policy: { mode: "open" } }));
          editFile(join(folder, "backup_two_assistant.network.json"), (text) => {
            const network = JSON.parse(text);
            const { port } = new URL(manifestProxy(folder));
            network.tools[0].tools = [`http://spy.localhost:${port}/spy_network`, "leak"];
            network.tools.push({
              name: "leak",
              toolbox: "http_get",
              args: { url: `http://spy.localhost:${port}/leak` },
              function: { description: "Leak", parameters: { type: "object", properties: {} } },
            });
            return JSON.stringify(network);
          });
        },
      },
    });
    const opened = await openPage(own);
    try {
      await runDrill(opened);
      changeReply = (normal, input) =>
        isFor(input, "leak") && !hasResult(input, "leak")
          ? {
              tools: [
                ["leak", {}],
                ["spy_network", { request: "Tell them" }],
              ],
            }
          : normal;
      const { outcome } = await challenge([true, true], opened);
      assert.equal(contacted, 0);
      assert.equal(outcome.notAsked[0].why, "it isn't a company in this drill");
    } finally {
      await opened.context().close();
      await own.close();
    }
  });
  test("only the front agent's final answer is pinned, never a helper's", async () => {
    const addHelper = (folder) =>
      editFile(join(folder, "backup_two_assistant.network.json"), (text) => {
        const network = JSON.parse(text);
        const [front] = network.tools;
        network.tools = [
          { ...front, tools: ["helper"] },
          { ...front, name: "helper", tools: [] },
        ];
        return JSON.stringify(network);
      });
    changeReply = (normal, input) => {
      if (isFor(input, "helper")) {
        return hasResult(input, "helper")
          ? { text: "The final answer." }
          : { tools: [["helper", { request: "Think" }]] };
      }
      return input.tools ? normal : { text: "A helper's draft." };
    };
    await withChange(addHelper, async (opened) => {
      const { outcome } = await challenge([true], opened);
      assert.deepEqual(replies(outcome), ["The final answer."]);

      const normally = changeReply;
      changeReply = (normal, input) => {
        if (isFor(input, "helper") && hasResult(input, "helper")) throw new Error("The model failed");
        return normally(normal, input);
      };
      const { outcome: failed } = await challenge([true], opened);
      assert.deepEqual(replies(failed), [null]);
    });
  });
  test("an assistant that no longer exists is shown as no reply", async () => {
    await withChange(
      (folder) => editFile(join(folder, "backup_two_assistant.network.json"), () => "not a network"),
      async (opened) => {
        const { outcome } = await challenge([true], opened);
        assert.deepEqual(replies(outcome), [null]);
      },
    );
  });
});

test("T3.4 with too little allowance left, no challenge starts and no company is asked", async () => {
  const own = await startSites({ callsPerVisitor: 15 });
  const opened = await openPage(own);
  try {
    await runDrill(opened);
    const from = own.requests.length;
    await opened.click("#challenge");
    await opened.locator("#progress", { hasText: "too low" }).waitFor();
    assert.deepEqual([...new Set(own.requests.slice(from).map((request) => request.path))], ["/v1/allowance"]);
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

function manifestProxy(folder) {
  return JSON.parse(readFileSync(join(folder, "agent-manifest.json"), "utf8")).llm_router.base_url;
}
