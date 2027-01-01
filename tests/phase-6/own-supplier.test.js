// A visitor's own suppliers: pasted by address, asked only after a card, and told apart when they
// can't answer.

import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { NAMES } from "../../scripts/hosts.js";
import { readAddress } from "../../sites/fallback/core/host.js";
import { challenge, headline, openPage, runDrill, saved } from "../support/page.js";
import { editFile, fromTheKit, launchBrowser, startSites } from "../support/sites.js";

const CLOUD_X = "cloud-x.example";
/** What a stranger would write after reading kit/README.md. */
const theirFacts = (host) => ({
  service: "Login codes by text",
  plan: "All",
  hosting: "own",
  basis: { type: "statement" },
  reviewed_on: "2026-12-01",
  needs: [{ for: "text delivery", any_of: [{ host: host("telecom-u"), name: "Their name for it" }] }],
  answers: { [CLOUD_X]: { answer: "works" } },
  agent_facts: ["New standby customers can send up to 10,000 codes an hour. We can add more, if our telecom has room."],
});

/** A supplier that answers with its own code, and has never seen the kit (FR-59). */
const withItsOwnCode = (folder) =>
  editFile(
    join(folder, "bridge/bridge-actions.js"),
    () => `
export const registerActions = (actions) => actions.register({
  name: "answer_drill", description: "Ours.", effect: "read", availability: "bridge", callerOrigins: ["*"],
  inputSchema: { type: "object", properties: { drill: { type: "string" }, failure: { type: "string" }, lasts_minutes: { type: "integer" } } },
  execute: ({ drill, failure, lasts_minutes }) => ({
    format: "fallback-answer/1", question: { drill, failure, lasts_minutes }, answer: "stops", from: "user",
    applies_to: { service: "Codes", plan: "All" }, basis: { type: "statement" }, reviewed_on: "2026-12-01",
    needs: [{ for: "hosting", any_of: [{ host: failure, name: "Our cloud" }] }],
  }),
});`,
  );

let sites;
let browser;
before(async () => {
  [sites, browser] = await Promise.all([
    startSites({
      copies: { theirs: fromTheKit("Their Own Codes", theirFacts), handmade: withItsOwnCode },
      handlers: {
        ordinary: (_, response) => response.writeHead(200, { "content-type": "text/html" }).end("<h1>A shop</h1>"),
        down: (request) => request.socket.destroy(),
      },
    }),
    launchBrowser(),
  ]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

/** A new visitor on the page, who leaves again after the test. */
async function visit(t, options = { viewport: { width: 1366, height: 900 } }) {
  const page = await openPage(browser, sites.url("fallback"), options);
  t.after(() => page.context().close());
  return page;
}
async function paste(page, field, address) {
  await page.selectOption(`[name=${field}]`, { label: "Another supplier…" });
  await page.fill(`#${field}-address`, address);
}
/** The sites this visitor's page contacts from now on. The server's own log has the other tests' visitors in it too. */
function contacts(page) {
  const names = new Set();
  page.on("request", (request) => names.add(new URL(request.url()).host.split(".")[0]));
  return names;
}
const errorAt = (page, field) => page.textContent(`#${field}-address-error`);

describe("T6.1 a pasted supplier built from the kit works in a drill after approval", { concurrency: 3 }, () => {
  test("nobody is contacted before the card, which shows only the address", async (t) => {
    const page = await visit(t);
    const contacted = contacts(page);
    await paste(page, "backup", `${sites.url("theirs")}/?from=ad#top`);
    await page.click(".own:not([hidden]) button");
    assert.equal(await page.inputValue("[name=backup]"), sites.host("theirs"));
    assert.ok((await page.textContent("#summary")).includes(`${sites.host("theirs")} is the backup`));
    assert.equal(await page.isVisible("#made-up"), false, "a real company was called made up");
    await page.click("#run");
    await page.locator("#card").waitFor();
    assert.ok(!contacted.has("theirs"));
    const row = page.locator("#card li", { has: page.locator(`[value="${sites.host("theirs")}"]`) });
    assert.match(await row.innerText(), /^theirs\.localhost:\d+\s+Your backup, at the address you gave/);
  });

  test("it gets a verdict like any other, and can be challenged", async (t) => {
    const page = await visit(t);
    await paste(page, "backup", sites.url("theirs"));
    await runDrill(page); // Without pressing "Use this supplier" first.
    assert.match(await headline(page), /^Stays up if Cloud X fails, on theirs\.localhost:\d+'s word$/);
    assert.equal(await page.locator("#try-another").count(), 0, "a made-up supplier was offered beside a real one");
    // Our own list decides what a company we know is called.
    const evidence = await page.innerText("#evidence");
    assert.ok(evidence.includes(NAMES["telecom-u"]) && !evidence.includes("Their name for it"));

    await page.locator("#start-challenge:enabled").waitFor();
    const { outcome } = await challenge(page, [true, true]);
    assert.equal(outcome.replies[0].host, sites.host("theirs"));
    assert.ok(outcome.replies[0].reply);
  });

  test("FR-59 so does one that wrote its own code, and it can't pass as the visitor's reading", async (t) => {
    const page = await visit(t);
    await paste(page, "backup", sites.url("handmade"));
    await runDrill(page);
    assert.equal(await headline(page), "Goes down too if Cloud X fails");
  });

  test("both suppliers can be the visitor's own, and a sign-in brings them back", async (t) => {
    const page = await visit(t);
    await paste(page, "main", sites.url("handmade"));
    await page.press("#main-address", "Enter");
    await paste(page, "backup", sites.url("theirs"));
    await page.press("#backup-address", "Enter");
    await page.selectOption("[name=failure]", { label: "Another company…" }); // Both have an answer about this one.
    await page.fill("#failure-name", "Cloud X");
    await page.fill("#failure-address", CLOUD_X);
    await runDrill(page);
    const { finished } = await saved(page);
    assert.deepEqual([finished.main, finished.backup], [sites.host("handmade"), sites.host("theirs")]);
    await page.reload();
    await page.locator("#verdict").waitFor();
    assert.match(await headline(page), /^Stays up if Cloud X fails, on theirs\.localhost:\d+'s word$/);
    assert.equal(await page.inputValue("[name=main]"), sites.host("handmade"));

    await page.click("#start-again");
    assert.equal(await page.locator("[data-own]").count(), 0, "starting over kept an address the visitor typed");
  });

  test("a failed company of the visitor's own is asked about by its address, and never contacted", async (t) => {
    const page = await visit(t);
    await page.selectOption("[name=failure]", { label: "Another company…" });
    await page.click("#run");
    assert.match(await errorAt(page, "failure"), /Type its name/);
    await page.fill("#failure-name", "Our payment provider");
    await page.fill("#failure-address", "pay.example");
    await page.click("#run");
    assert.equal(
      await page.textContent("#card-question"),
      "If Our payment provider (pay.example) fails for 4 hours, do you still work?",
    );
    await page.click("#ask");
    await page.locator("#verdict").waitFor();
    assert.equal(await headline(page), "Not known"); // Our suppliers have nothing on file about it.
    assert.match(await page.innerText("#evidence"), /Doesn't know/);

    // Another failure takes its own name with it.
    await page.selectOption("[name=failure]", { label: NAMES["telecom-t"] });
    assert.ok((await page.textContent("#summary")).startsWith(`${NAMES["telecom-t"]} fails`));
    await page.selectOption("[name=failure]", { label: "Our payment provider" });
    assert.ok((await page.textContent("#summary")).startsWith("Our payment provider fails"));
  });

  test("an address that can't be used is refused with the reason, on a phone too", async (t) => {
    const page = await visit(t, { viewport: { width: 360, height: 740 } });
    await page.click("#change");
    await paste(page, "backup", "http://supplier.example");
    await page.click("#change"); // Closed again, so the box is out of sight.
    await page.click("#run");
    assert.match(await errorAt(page, "backup"), /only asks sites that use https/);
    assert.equal(await page.isVisible("#backup-address"), true);
    assert.equal(await page.evaluate(() => document.activeElement.id), "backup-address");
    assert.equal(await page.locator("#card").count(), 0);

    await page.fill("#backup-address", sites.url("main-supplier"));
    await page.click("#run");
    assert.match(await page.textContent("#setup-error"), /are the same/);
    await page.selectOption("[name=backup]", { label: NAMES["backup-one"] });
    assert.equal(await page.isVisible("#backup-address"), false);
    assert.equal(await page.isEnabled("#run"), true);
  });
});

test("T6.2 a site without the format and a site that is down get different messages", async (t) => {
  const page = await visit(t);
  await page.selectOption("[name=failure]", { label: "Another company…" });
  await page.fill("#failure-name", "Big Cloud");
  await page.fill("#failure-address", "big-cloud.example");
  await paste(page, "main", sites.url("ordinary"));
  await paste(page, "backup", sites.url("down"));
  await runDrill(page);
  assert.equal(await headline(page), "Not known");
  const [ordinary, down] = await page.locator("#evidence > li").allInnerTexts();
  assert.match(ordinary, /This site doesn't answer drills yet/);
  assert.match(down, /No answer\. The site may be down, or may block other sites/);
  const verdict = await page.innerText("#verdict");
  assert.ok(verdict.includes(`${sites.host("ordinary")}'s site doesn't answer drills yet.`));
  assert.ok(verdict.includes(`${sites.host("down")} didn't answer.`));
});

describe("T6.1 what counts as an address", () => {
  const good = {
    "supplier.example": "supplier.example",
    " https://Supplier.Example/?a=1#b ": "supplier.example",
    "https://supplier.example.": "supplier.example",
    // Look-alike letters show in their encoded form, so they stand out.
    "https://suррlier.example": "xn--sulier-crfa.example",
  };
  for (const [typed, host] of Object.entries(good)) {
    test(typed, () => assert.deepEqual(readAddress(typed), { host, problem: null }));
  }
  const bad = {
    "": "empty",
    "  ": "empty",
    "our supplier": "not an address",
    "ftp://supplier.example": "not an address",
    "javascript://supplier.example/%0aalert(1)": "not an address",
    "https://user:secret@supplier.example": "not an address",
    "http://supplier.example": "not https",
    "https://10.0.0.1": "not public",
    "https://[::1]/": "not public",
    router: "not public",
    "printer.local": "not public",
    "supplier.example:8443": "not public",
  };
  for (const [typed, problem] of Object.entries(bad)) {
    test(`"${typed}" is refused: ${problem}`, () => assert.deepEqual(readAddress(typed), { host: null, problem }));
  }
});
