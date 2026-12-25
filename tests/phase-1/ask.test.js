import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { COMPANIES } from "../../scripts/hosts.js";
import { editFile, editJson, launchBrowser, startSites } from "../support/sites.js";

let sites;
let browser;
let page;

const json = (response, content, headers = {}) =>
  response.writeHead(200, { "access-control-allow-origin": "*", ...headers }).end(JSON.stringify(content));
/** Telecom T's site, with its drill answer replaced by this code. `question` is what it was sent. */
const answering = (code) => (folder) =>
  editFile(join(folder, "bridge/bridge-actions.js"), (text) =>
    text.replace(
      "answerDrill(await readFacts(), question)",
      `(${code})(answerDrill(await readFacts(), question), question)`,
    ),
  );

before(async () => {
  sites = await startSites({
    handlers: {
      hangs: () => {},
      down: (request) => request.socket.destroy(),
      ordinary: (_, response) => response.writeHead(200, { "content-type": "text/html" }).end("<h1>A shop</h1>"),
      missing: (_, response) => response.writeHead(404).end(),
      redirects: (_, response) =>
        response
          .writeHead(302, {
            location: `${sites.url("telecom-u")}/agent-manifest.json`,
            "access-control-allow-origin": "*",
          })
          .end(),
      "redirects-quietly": (_, response) =>
        response.writeHead(302, { location: `${sites.url("telecom-u")}/agent-manifest.json` }).end(),
      "points-elsewhere": (_, response) =>
        json(response, { actions: { version: 1, bridge: `${sites.url("telecom-u")}/bridge/action-bridge.html` } }),
      "bridge-hangs": (request, response) => {
        if (request.url === "/agent-manifest.json")
          json(response, { actions: { version: 1, bridge: "./bridge.html" } });
      },
    },
    copies: {
      "no-action": (folder) =>
        editJson(join(folder, "bridge/agent-manifest.json"), (manifest) => ({ ...manifest, actions: undefined })),
      echoes: answering("(answer, question) => ({ ...answer, note: Object.keys(question).sort().join() })"),
      "too-big": answering("(answer) => ({ ...answer, extra: 'x'.repeat(9000) })"),
      malformed: answering("(answer) => ({ ...answer, answer: 'probably' })"),
      "other-question": answering("(answer) => ({ ...answer, question: { ...answer.question, drill: 'another' } })"),
      crashes: answering("() => { throw new Error('no idea') }"),
    },
  });
  browser = await launchBrowser();
  page = await browser.newPage();
  await page.goto(sites.url("fallback"));
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

/** Asks from inside the Fallback page, as the product does. */
function ask(site, { approved = [site], failure = "cloud-x" } = {}) {
  const question = {
    drill: `d-${site}`,
    failure: failure === "cloud-x" ? "cloud-x.example" : sites.host(failure),
    failure_name: "Cloud X",
    lasts_minutes: 240,
    accept_minutes: 60,
    today: new Date().toISOString().slice(0, 10),
  };
  return page.evaluate(
    async ([host, asked, hosts]) => {
      const { ask } = await import("/ask.js");
      const started = performance.now();
      const answer = await ask(host, asked, hosts);
      return {
        answer,
        seconds: (performance.now() - started) / 1000,
        framesLeft: document.querySelectorAll("iframe").length,
      };
    },
    [sites.host(site), question, approved.map(sites.host)],
  );
}
const requestsTo = (site) => sites.requests.filter((request) => request.host === sites.host(site));

test("T1.1 five companies answer the same question, each from its own origin and files", async () => {
  const answers = {};
  for (const site of COMPANIES) {
    const { answer, framesLeft } = await ask(site);
    assert.deepEqual(answer.question, { drill: `d-${site}`, failure: "cloud-x.example", lasts_minutes: 240 });
    assert.equal(framesLeft, 0, "the hidden frame was left behind");
    assert.ok(
      requestsTo(site).some((request) => request.path === "/facts.json"),
      `${site} didn't use its own facts`,
    );
    answers[site] = answer.back_after_minutes ?? answer.answer;
  }
  assert.deepEqual(answers, {
    "main-supplier": 250,
    "backup-one": "works",
    "backup-two": "works",
    "telecom-t": 250,
    "telecom-u": "works",
  });
});

test("T1.1 a company is told only the drill, the failure and its length", async () => {
  assert.equal((await ask("echoes")).answer.note, "drill,failure,lasts_minutes");
});

describe("T1.3 every silent or unfinished site gets a named reason", { concurrency: true }, () => {
  for (const site of ["hangs", "bridge-hangs"]) {
    test(`${site}: no answer after 20 seconds`, async () => {
      const { answer, seconds } = await ask(site);
      assert.deepEqual(answer, { missing: "no answer" });
      assert.ok(seconds > 19.5 && seconds < 21, `took ${seconds} seconds`);
    });
  }
  test("down: no answer, without waiting", async () => {
    const { answer, seconds } = await ask("down");
    assert.deepEqual(answer, { missing: "no answer" });
    assert.ok(seconds < 5, `took ${seconds} seconds`);
  });
  for (const [site, detail] of Object.entries({
    ordinary: /doesn't let other sites read/,
    missing: /doesn't let other sites read/,
    "no-action": /no action called answer_drill/,
  })) {
    test(`${site}: the site is there but doesn't answer drills`, async () => {
      const { answer } = await ask(site);
      assert.equal(answer.missing, "no format");
      assert.match(answer.detail, detail);
    });
  }
});

describe("T1.4 nobody is asked without approval, and no answer comes from somewhere else", () => {
  test("a company that wasn't approved is refused before anything is sent", async () => {
    const earlier = requestsTo("telecom-u").length;
    await assert.rejects(ask("telecom-u", { approved: ["telecom-t"] }), /wasn't approved/);
    assert.equal(requestsTo("telecom-u").length, earlier);
  });
  for (const [site, detail] of Object.entries({
    redirects: /is a redirect, which is never followed/,
    "points-elsewhere": /names no actions\.bridge on its own host/,
  })) {
    test(`${site}: the other site is never contacted`, async () => {
      const earlier = requestsTo("telecom-u").length;
      const { answer } = await ask(site);
      assert.equal(answer.missing, "no format");
      assert.match(answer.detail, detail);
      assert.equal(requestsTo("telecom-u").length, earlier);
    });
  }
  test("a redirect that hides itself gives no answer, and tells the other site nothing", async () => {
    const earlier = requestsTo("telecom-u").length;
    assert.equal((await ask("redirects-quietly")).answer.missing, "no format");
    for (const { path, headers } of requestsTo("telecom-u").slice(earlier)) {
      assert.equal(path, "/agent-manifest.json");
      assert.deepEqual([headers.referer, headers.origin, headers.cookie], [undefined, undefined, undefined]);
    }
  });
});

describe("T1.5 a bad reply is rejected with the reason", () => {
  const expected = {
    "too-big": ["invalid", /bytes\. The limit is 8192/],
    malformed: ["invalid", /answer/],
    "other-question": ["another question", /another question/],
    crashes: ["invalid", /own code failed: no idea/],
  };
  for (const [site, [missing, detail]] of Object.entries(expected)) {
    test(site, async () => {
      const { answer } = await ask(site);
      assert.equal(answer.missing, missing);
      assert.match(answer.detail, detail);
    });
  }
});
