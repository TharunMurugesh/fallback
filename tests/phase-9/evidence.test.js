// What we say about the world: the real case on the page, and dated, sourced claims in the documents.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { openPage } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
/** The rows of the first table after a heading or bold line. */
const tableAfter = (text, title) => {
  const lines = text.slice(text.indexOf(title)).split("\n");
  const start = lines.findIndex((line) => line.startsWith("|"));
  const end = lines.findIndex((line, index) => index > start && !line.startsWith("|"));
  return lines.slice(start + 2, end);
};

describe("T9.53 the real case on 'How it works'", () => {
  let browser;
  let sites;
  before(async () => {
    [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });

  test("it names its source and date, and says what it doesn't show", async (t) => {
    const page = await openPage(browser, sites.url("fallback"));
    t.after(() => page.context().close());
    await page.click('#tabs a[href="#how"]');
    const text = await page.innerText("#real-case");
    assert.match(text, /What this doesn't show: that one failure stopped both\./);
    assert.match(text, /Fallback would have said "not known"/);
    assert.match(text, /incident I-11899 of 28 October 2026\. Read on 28 December 2026/);
    assert.equal(await page.getAttribute("#real-case a", "href"), "https://status.okta.com/");
  });
});

describe("T9.61 claims in the documents", () => {
  const requirements = read("docs/requirements.md");

  test("every row of evidence has a source to open", () => {
    const rows = tableAfter(requirements, "## 3. Evidence");
    assert.ok(rows.length >= 14, `${rows.length} rows`);
    for (const row of rows) assert.match(row, /\]\(https:\/\/[^)]+\)/, row.slice(0, 80));
  });

  test("the case where main and backup failed together isn't claimed as a shared cause", () => {
    const [row] = tableAfter(requirements, "## 3. Evidence").filter((line) => line.includes("Okta"));
    assert.match(row, /each its own cause, so this doesn't show a shared one/);
    assert.match(requirements, /We have not interviewed these users/);
    assert.match(requirements, /our assumptions, with no source/);
  });

  test("the comparisons have a date, and name the closest free tool, network and entry", () => {
    assert.match(requirements, /\*\*Entries on the challenge's list\*\* \(.*2026/);
    assert.match(requirements, /\*\*Products\*\* \(.*December/);
    for (const name of ["Blast Radius", "Risk Ledger", "Faint Signal"]) {
      assert.match(requirements, new RegExp(`^\\| \\[${name}\\]\\(https://`, "m"), name);
    }
  });

  test("no document promises a time for the free AI, or a date after the sites may close", () => {
    for (const file of ["requirements", "architecture", "specification", "test-guide"]) {
      assert.doesNotMatch(read(`docs/${file}.md`), /says when the allowance returns|until 31 January/, file);
    }
  });
});
