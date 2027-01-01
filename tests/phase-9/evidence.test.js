// What we say about the world: the real case on the page, and dated, sourced claims in the documents.

import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { after, before, describe, test } from "node:test";
import { PROVIDERS } from "../../proxy/providers.js";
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

/** Our own code: everything but tests, vendored files and what a tool leaves behind. */
const sourceFiles = () =>
  globSync("{cases,checker,kit,proxy,scripts,sites,trials}/**/*.{js,mjs}", {
    cwd: new URL("../../", import.meta.url),
  }).filter((file) => !/node_modules|\\.wrangler/.test(file));

/** GitHub's anchor for a heading: lower case, no punctuation, a hyphen for each space. */
const anchorOf = (heading) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .trim()
    .replaceAll(" ", "-");

/** The links of a document to files and headings in this repo that don't exist. */
function brokenLinks(file) {
  const text = read(file);
  return [...text.matchAll(/\]\((?!https?:|mailto:)([^)\s]*)\)/g)]
    .map(([, link]) => link)
    .filter((link) => {
      const [path, anchor] = link.split("#");
      const target = path ? posix.join(posix.dirname(file), path) : file;
      if (!existsSync(new URL(`../../${target}`, import.meta.url))) return true;
      if (!anchor) return false;
      return ![...read(target).matchAll(/^#+ (.+)$/gm)].some(([, heading]) => anchorOf(heading) === anchor);
    })
    .map((link) => `${file}: ${link}`);
}

describe("T9.53 the real cases on 'Proof'", () => {
  let browser;
  let sites;
  before(async () => {
    [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });

  test("they have their dates, say what they don't show, and name nobody. The proof page does", async (t) => {
    const page = await openPage(browser, sites.url("fallback"));
    t.after(() => page.context().close());
    await page.click('#tabs a[href="#proof"]');
    const text = await page.innerText("#real-case");
    assert.match(text, /In July 2022, one carrier's outage took down a country's payment network/);
    assert.match(text, /The payment network had backup links, not a second supplier\./);
    assert.match(text, /The UK pair never failed together/);
    assert.match(text, /the firm that tells that story sells a product in this area/);
    assert.match(text, /The second report doesn't say whether the backup would have been hit too/);
    assert.match(await page.locator("#real-case a").getAttribute("href"), /\/docs\/proof\.md#the-real-cases$/);
    const proof = read("docs/proof.md");
    assert.match(proof, /^### The real cases$/m);
    for (const source of [
      "https://www.interac.ca/en/content/news/interac-statement-on-rogers-outage/",
      "https://status.stytch.com/cmgzdh3ty05sszejad6bwsml3",
      "https://riskledger.com/resources/fourth-party-vendor-risk-management",
      "https://status.twilio.com/incidents/2mjg0mr2pf29",
    ]) {
      assert.ok(proof.includes(source), source);
    }
  });

  test("test numbers are on the proof page, one link away, and not here", async (t) => {
    const page = await openPage(browser, sites.url("fallback"));
    t.after(() => page.context().close());
    await page.click('#tabs a[href="#proof"]');
    // Our own case (T9.72) is the one place with numbers from a test.
    await page.locator("#self-test").evaluate((ours) => ours.remove());
    const text = await page.innerText("#proof");
    assert.match(
      text,
      /The companies here are made up\. A drill compares what companies say, and doesn't test their systems\./,
    );
    assert.doesNotMatch(text, /simulated|one verdict in|Okta|\d+ of \d+|%/);
    const link = page.getByRole("link", { name: "the proof for each claim, and what isn't proven yet" });
    assert.match(await link.getAttribute("href"), /\/fallback\/blob\/main\/docs\/proof\.md$/);
    const proof = read("docs/proof.md");
    assert.match(proof, /about one verdict in six/);
    assert.match(proof, /Okta gave a different one for each supplier/);
    assert.match(proof, /https:\/\/status\.okta\.com\//);
  });
});

describe("T9.72 our own case on 'Proof'", () => {
  let browser;
  let sites;
  before(async () => {
    [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });

  test("T9.80 it says what stops our AI, in line with the providers the proxy uses, and fits a phone", async (t) => {
    const page = await openPage(browser, sites.url("fallback"), { viewport: { width: 360, height: 740 } });
    t.after(() => page.context().close());
    await page.click('#tabs a[href="#proof"]');
    const rows = await page
      .locator("#self-test tbody tr")
      .evaluateAll((all) => all.map((row) => [...row.children].map((cell) => cell.textContent)));
    assert.deepEqual(
      rows.map(([failure, answer]) => [failure, answer]),
      [
        ["Our main AI provider, or its daily limit", "Yes"],
        ["The service behind the two we dropped", "Yes"],
        ["The company that hosts this site", "No"],
      ],
    );
    const backups = PROVIDERS.filter(({ company }) => company !== "Cloudflare").map(({ company }) => company);
    assert.match(rows[0][2], /^Two other companies take over/);
    assert.equal(new Set(backups).size, 2);
    const named = tableAfter(read("docs/proof.md"), "### Our own case").join("\n");
    for (const company of PROVIDERS.map((provider) => provider.company)) assert.ok(named.includes(company), company);
    for (const { address = "" } of PROVIDERS) assert.doesNotMatch(address, /google|openrouter/);
    const fits = await page.locator("#self-test").evaluate((card) => card.scrollWidth <= card.clientWidth);
    assert.ok(fits, "the table is wider than its card");
    // One below the other, each as wide as the row, and still a table for a screen reader.
    const [name, answer, why] = await page
      .locator("#self-test tbody tr")
      .first()
      .evaluate((row) => [...row.children].map((cell) => cell.getBoundingClientRect().toJSON()));
    assert.ok(name.bottom <= answer.top && answer.bottom <= why.top, "the cells stand side by side");
    assert.equal(name.width, why.width);
    assert.equal(await page.locator("#self-test").getByRole("rowheader").count(), 3);
    assert.equal(await page.locator("#self-test").getByRole("columnheader").count(), 3);
  });

  test("it claims no more than we know", async (t) => {
    const page = await openPage(browser, sites.url("fallback"));
    t.after(() => page.context().close());
    await page.click('#tabs a[href="#proof"]');
    const text = await page.innerText("#self-test");
    assert.match(text, /Our tests found the shared service, not Fallback\. The two were busy, not down\./);
    assert.match(text, /behind both is a company that lists the same cloud/);
    assert.match(text, /No outside company uses Fallback yet\./);
  });

  test("T9.90 whoever reads a visitor's words is one link away before they type", async (t) => {
    const page = await openPage(browser, sites.url("fallback"));
    t.after(() => page.context().close());
    await page.click('#tabs a[href="#assistant-section"]');
    assert.match(await page.innerText(".about-assistant"), /go to a free AI model at another company/);
    const link = page.locator(".about-assistant").getByRole("link", { name: "See who they are and what they keep" });
    assert.match(await link.getAttribute("href"), /\/README\.md#who-gets-what-you-type$/);
    const named = tableAfter(read("README.md"), "## Who gets what you type").join("\n");
    for (const name of [...PROVIDERS.map(({ company }) => company), "DeepInfra"]) assert.ok(named.includes(name), name);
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

  test("nothing public promises a time for the free AI, or names a day on which the sites close (QR-04)", () => {
    const files = globSync("{README.md,docs/*.md,kit/**/*.md,sites/**/*.html}", {
      cwd: new URL("../../", import.meta.url),
    });
    assert.ok(files.length > 10, `${files.length} files`);
    for (const file of files) {
      const text = read(file);
      assert.doesNotMatch(text, /says when the allowance returns/, file);
      assert.doesNotMatch(
        text,
        /\b(up|free|running|looks after it)\b[^.|]{0,60}\buntil (at least )?\d+ [A-Z][a-z]+/,
        file,
      );
      assert.doesNotMatch(text, /no promised support/, file);
    }
  });
});

describe("T9.61 the README and the proof page", () => {
  const readme = read("README.md");
  const proof = read("docs/proof.md");

  test("the README says who maintains it, and what wider use costs", () => {
    const part = readme.slice(readme.indexOf("## Who looks after it"), readme.indexOf("## Run it on your computer"));
    assert.match(part, /\*\*Tharun Murugesh\*\* maintains it/);
    assert.match(part, /Nothing depends on us/);
    // The price has to follow from the units and Cloudflare's price beside it.
    const units = Number(part.match(/took (\d+) of Cloudflare's units/)?.[1]);
    const price = Number(part.match(/of \$([\d.]+) for 1,000 units/)?.[1]);
    assert.ok(part.includes(`about $${((units * price) / 1000).toFixed(4)}`), `${units} units at ${price}`);
    assert.match(part, /Apache 2\.0/);
  });

  test("the first screen of the README has the problem, a picture and the link, and says the companies are made up", () => {
    const top = readme.slice(0, readme.indexOf("## Who looks after it"));
    for (const part of [
      "fail too",
      "docs/images/first-verdict.png",
      "https://fallback-drill.pages.dev",
      "are made up",
    ]) {
      assert.ok(top.includes(part), part);
    }
    assert.doesNotMatch(readme, /in progress/i);
  });

  test("the proof page covers each criterion, and says what each claim doesn't show", () => {
    for (const criterion of ["Technological Implementation", "Design", "Potential Impact", "Quality of the Idea"]) {
      const rows = tableAfter(proof, `## ${criterion}`);
      assert.ok(rows.length >= 3, criterion);
    }
    assert.match(proof, /What it doesn't show/);
  });

  test("the number of type-checked files is right", () => {
    const [, checked, all] = readme.match(/(\d+) of our (\d+) source files are type-checked/) ?? [];
    const files = sourceFiles();
    assert.equal(Number(all), files.length);
    assert.equal(Number(checked), files.filter((file) => read(file).includes("@ts-check")).length);
  });

  test("every link inside the repo leads somewhere, also to its heading", () => {
    const broken = ["README.md", "docs/proof.md", "docs/requirements.md", "kit/README.md", "trials/README.md"].flatMap(
      (file) => brokenLinks(file),
    );
    assert.deepEqual(broken, []);
  });
});
