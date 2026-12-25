// What each site sends, loads and leaves behind. Read from outside, as a browser sees it.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { SITES } from "../../scripts/hosts.js";
import { openPage, runSecondBackup } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const NOTE = "Ring Priya on 98400 12345 about the 60,000 codes";
const SETTINGS = ["sidebar", "theme"]; // The only things the site keeps for a later visit.

let sites;
let browser;
before(async () => {
  [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

/** A policy as a list of what each kind of file may come from. */
const parsePolicy = (header) =>
  Object.fromEntries(
    header.split(";").map((rule) => {
      const [name, ...sources] = rule.trim().split(/\s+/);
      return [name, sources];
    }),
  );

describe("T7.4 each site sends its security policy and loads nothing from third parties", { concurrency: 3 }, () => {
  for (const site of SITES) {
    test(site, async () => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const contacted = new Set();
      const blocked = [];
      page.on("request", (request) => contacted.add(new URL(request.url()).host));
      page.on("console", (message) => /Content.Security.Policy/i.test(message.text()) && blocked.push(message.text()));

      const answer = await page.goto(sites.url(site));
      await page.locator("#assistant .ns-inputbar").waitFor({ state: "attached" });
      // The page's own model is the one other host. Nobody is asked for a drill until the visitor says so.
      assert.deepEqual(
        [...contacted].filter((host) => ![sites.host(site), sites.host("proxy")].includes(host)),
        [],
      );
      assert.deepEqual(blocked, []);
      assert.deepEqual(await context.cookies(), []);

      const headers = answer?.headers() ?? {};
      assert.equal(headers["x-content-type-options"], "nosniff");
      assert.equal(headers["referrer-policy"], "strict-origin-when-cross-origin");
      const policy = parsePolicy(headers["content-security-policy"]);
      assert.deepEqual(
        [
          policy["default-src"],
          policy["script-src"],
          policy["base-uri"],
          policy["form-action"],
          policy["frame-ancestors"],
        ],
        [["'none'"], ["'self'"], ["'none'"], ["'none'"], ["'none'"]],
      );
      assert.deepEqual(policy["require-trusted-types-for"], ["'script'"]);
      for (const kind of ["style-src", "img-src", "font-src", "worker-src"]) {
        const outside = policy[kind].filter(
          (source) => !["'self'", "'unsafe-inline'", "data:", "blob:"].includes(source),
        );
        assert.deepEqual(outside, [], `${kind} may come from elsewhere`);
      }
      await context.close();
    });
  }
});

test("T7.4 what a visitor does is gone with the tab, and never goes to a company that wasn't asked", async () => {
  const page = await openPage(browser, sites.url("fallback"));
  const context = page.context();
  await runSecondBackup(page, sites);
  await page.fill("#note", NOTE);
  const from = sites.requests.length;
  await page.click("#start-challenge");
  await page.click("#ask-yes");
  // The tab is closed while the second company's card still waits, so nothing gets to tidy up.
  await page.locator("#challenge-card", { hasText: sites.host("telecom-u") }).waitFor();

  const inAnyAddress = sites.requests.slice(from).filter(({ path }) => /priya|98400/i.test(decodeURIComponent(path)));
  assert.deepEqual(inAnyAddress, [], "the note is in an address, which servers keep in their logs");

  await page.click("#collapse");
  await page.click("[data-tm-theme-toggle]");
  await page.close();
  const next = await context.newPage();
  await next.goto(sites.url("fallback"));
  await next.locator("#run:enabled").waitFor();
  const left = await next.evaluate(async () => ({
    kept: Object.keys(localStorage).sort(),
    inThisTab: Object.keys(sessionStorage),
    databases: await indexedDB.databases(),
    caches: await caches.keys(),
    verdicts: document.querySelectorAll("#verdict").length,
  }));
  const cookies = await context.cookies();
  await context.close();
  assert.deepEqual(
    { ...left, cookies },
    {
      ...{ kept: SETTINGS, inThisTab: [], databases: [], caches: [], verdicts: 0 },
      cookies: [],
    },
  );
});
