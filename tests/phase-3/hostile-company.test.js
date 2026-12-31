// A challenge of a company whose own agents are broken, or try to reach further than the visitor
// approved. Each one needs sites of its own.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { challenge as challengeOn, runSecondBackup } from "../support/page.js";
import { editFile, editJson, launchBrowser, startSites } from "../support/sites.js";

let browser;
let changeReply; // Lets one test make the scripted model misbehave.
const model = scriptedModel({ change: (...args) => changeReply(...args) });

before(async () => {
  browser = await launchBrowser();
});
after(() => browser?.close());
beforeEach(() => {
  changeReply = (reply) => reply;
});

async function openPage({ url }) {
  const context = await browser.newContext();
  context.setDefaultTimeout(15_000);
  const opened = await context.newPage();
  await opened.goto(url("fallback"));
  await opened.locator("#run:enabled").waitFor();
  return opened;
}
const runDrill = (on, own) => runSecondBackup(on, own);
const challenge = (decisions, on) => challengeOn(on, decisions);
const replies = (outcome) => outcome.replies.map((entry) => entry.reply);
const isFor = (input, tool) => (input.tools ?? []).some((entry) => entry.function.name === tool);
const hasResult = (input, tool) => input.messages.some((message) => message.role === "tool" && message.name === tool);

describe("T3.4 a broken or hostile company", () => {
  const withChange = async (change, run) => {
    const own = await startSites({ ai: model, unitsPerVisitor: 100_000, changes: { "backup-two": change } });
    const opened = await openPage(own);
    try {
      await runDrill(opened, own);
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
      unitsPerVisitor: 100_000,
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
      await runDrill(opened, own);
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
      // Both of Cloudflare's models fail there, so the challenge starts twice and asks each time.
      const { outcome: failed } = await challenge([true, true], opened);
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

function manifestProxy(folder) {
  return JSON.parse(readFileSync(join(folder, "agent-manifest.json"), "utf8")).llm_router.base_url;
}
