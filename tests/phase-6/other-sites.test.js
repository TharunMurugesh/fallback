// What Fallback shares with other agentic sites: two read-only actions, and nothing about a visitor (FR-56).

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { NAMES } from "../../scripts/hosts.js";
import { launchBrowser, startSites } from "../support/sites.js";

let sites;
let browser;
let page;
before(async () => {
  const stranger = (_request, response) =>
    response.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html>");
  [sites, browser] = await Promise.all([startSites({ handlers: { stranger } }), launchBrowser()]);
  page = await browser.newPage();
  await page.goto(sites.url("stranger")); // A site that we know nothing about.
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

/** Asks Fallback's bridge, as another site's agents would. */
const askBridge = (requests) =>
  page.evaluate(
    async ({ fallback, list }) => {
      const { ActionBridgeClient } = await import(`${fallback}/runtime/action-transport.js`);
      const client = new ActionBridgeClient(`${fallback}/bridge/action-bridge.html`);
      try {
        await client.connect();
        const results = [];
        for (const [type, name] of list) {
          const details = name && { name, args: {}, requestId: crypto.randomUUID() };
          results.push(await client.request(type, details).catch((error) => ({ error: error.message })));
        }
        return results;
      } finally {
        client.dispose();
      }
    },
    { fallback: sites.url("fallback"), list: requests },
  );

test("T6.8 another site gets the two read-only actions, and none that belong to the visitor", async () => {
  const [catalog, read, run] = await askBridge([["catalog"], ["execute", "read_result"], ["execute", "run_drill"]]);
  assert.deepEqual(
    catalog.map(({ name, effect }) => [name, effect]),
    [
      ["list_failures", "read"],
      ["explain_format", "read"],
    ],
  );
  for (const refused of [read, run]) assert.match(refused.error, /not exposed/);
});

test("T6.8 they say what the page and the guide say", async (t) => {
  const [failures, format] = await askBridge([
    ["execute", "list_failures"],
    ["execute", "explain_format"],
  ]);
  const visitor = await browser.newPage();
  t.after(() => visitor.close());
  await visitor.goto(sites.url("fallback"));
  await visitor.locator("#run:enabled").waitFor();
  const offered = await visitor
    .locator("[name=failure] option")
    .evaluateAll((options) => options.map(({ value, textContent }) => ({ host: value, name: textContent })));
  assert.deepEqual(failures.failures, offered.slice(0, -1)); // The last choice is a company of the visitor's own.
  assert.equal(failures.failures[0].name, NAMES["cloud-x"]);
  const lengths = visitor.locator('[data-setting="lasts_minutes"] button');
  assert.deepEqual(
    failures.lasts_minutes,
    await lengths.evaluateAll((buttons) => buttons.map(({ value }) => Number(value))),
  );

  assert.equal(format.format, "fallback-answer/1");
  await visitor.goto(format.guide);
  const rows = await visitor
    .locator("[aria-labelledby=answers] tbody tr")
    .evaluateAll((all) => all.map((row) => ({ answer: row.cells[0].textContent, when: row.cells[1].textContent })));
  assert.deepEqual(format.answers, rows);
  const schema = await visitor.evaluate(async (address) => (await fetch(address)).json(), format.schema);
  assert.equal(schema.title, format.format);
  assert.deepEqual(schema.properties.answer.enum.toSorted(), rows.map(({ answer }) => answer).toSorted());
});
