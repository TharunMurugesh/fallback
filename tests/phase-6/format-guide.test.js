// The format is published for anyone to use: its schema, its guide and one example of each answer (FR-50).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { createReplyChecker } from "../../sites/fallback/reply.js";
import { Validator } from "../../vendor/json-schema/index.js";
import { launchBrowser, startSites } from "../support/sites.js";

const ANSWERS = ["works", "recovers", "stops", "unknown", "declined"];
let sites;
let browser;
before(async () => {
  [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

/** Fetches from inside the page, because Node doesn't know *.localhost names. */
const fetchFrom = (page, url) =>
  page.evaluate(async (address) => {
    const response = await fetch(address);
    return { status: response.status, headers: Object.fromEntries(response.headers), text: await response.text() };
  }, url);

test("T6.5 the schema and one example of each answer are at their addresses, open to every site", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(sites.url("telecom-u")); // Another site, as a stranger's program would be.
  const read = async (path) => {
    const { status, headers, text } = await fetchFrom(page, `${sites.url("fallback")}/format/${path}`);
    assert.equal(status, 200, path);
    assert.match(headers["content-type"], /^application\/json/);
    return JSON.parse(text);
  };
  const schema = await read("fallback-answer-1.schema.json");
  assert.equal(schema.title, "fallback-answer/1");
  const checkReply = createReplyChecker(Validator, schema);
  for (const kind of ANSWERS) {
    const example = await read(`examples/${kind}.json`);
    assert.equal(example.answer, kind);
    const question = { ...example.question, failure_name: "X", accept_minutes: 60, today: "2026-12-25" };
    assert.deepEqual(checkReply(example, question, "backup.example"), example);
  }
});

test("T6.5 the guide is reached from the page, covers every field, and its links work", async (t) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.goto(`${sites.url("fallback")}/#about`);
  await page.locator("#about a", { hasText: "guide to the answer format" }).click();
  await page.locator("h1", { hasText: "answers a drill" }).waitFor();
  assert.equal(page.url(), `${sites.url("fallback")}/format/`);

  const text = await page.innerText("main");
  const schema = JSON.parse(
    readFileSync(new URL("../../format/fallback-answer-1.schema.json", import.meta.url), "utf8"),
  );
  const group = schema.$defs.group.properties;
  for (const field of [
    ...Object.keys(schema.properties),
    ...Object.keys(schema.properties.applies_to.properties),
    ...Object.keys(group),
  ]) {
    assert.ok(text.includes(field), `the guide doesn't explain ${field}`);
  }
  // QR-36. What a supplier must not give away.
  for (const word of ["normally use", "Locations", "versions", "contact", "Spare capacity", "maintenance"]) {
    assert.ok(text.includes(word), word);
  }

  const links = await page.locator("a[href]").evaluateAll((all) => all.map((link) => link.href));
  const own = links.filter((link) => link.startsWith(sites.url("fallback")));
  assert.ok(own.length >= 7);
  for (const link of own) assert.equal((await fetchFrom(page, link)).status, 200, link);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    0,
  );
  assert.deepEqual(errors, []);
});
