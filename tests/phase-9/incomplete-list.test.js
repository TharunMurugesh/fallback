// A supplier whose list isn't complete can say so. It then takes part, and no result calls it safe (FR-92).

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { createRandom, createWorld, hasSite, truthfulAnswer } from "../../cases/random-world.js";
import { runDrill as playDrill } from "../../cases/run-drill.js";
import { NAMES } from "../../scripts/hosts.js";
import { makeSupplierSite, tryFacts } from "../../scripts/supplier.js";
import { judge } from "../../sites/fallback/core/judge.js";
import { approveCards, headline, openPage, runDrill } from "../support/page.js";
import { editJson, launchBrowser, startSites } from "../support/sites.js";

const TODAY = "2026-12-28";
const GOOD_NEWS = ["holds", "not_needed"];

const group = (number) => ({
  for: `part ${number}`,
  any_of: [{ host: `part-${number}.example`, name: `Part ${number}` }],
});
const factsWith = (groups, more = {}) => ({
  service: "Login codes by text",
  plan: "All",
  hosting: "listed",
  basis: { type: "statement" },
  reviewed_on: "2026-12-01",
  needs: Array.from({ length: groups }, (_, index) => group(index + 1)),
  answers: { "cloud.example": { answer: "works" } },
  ...more,
});

describe("T9.52 the rules", () => {
  test("in 4,000 random worlds the mark never gives good news, and never hides bad news", () => {
    const random = createRandom(52);
    const counts = {};
    for (let round = 0; round < 4000; round++) {
      const world = createWorld(random, { lasts: [30, 240], accepts: [0, 60] });
      const { answers } = playDrill(world.setup, (host) =>
        hasSite(host) ? truthfulAnswer(host, world, random) : { missing: "no answer" },
      );
      const before = judge({ ...world.setup, answers }).verdict;
      const marked = { ...answers };
      for (const supplier of [world.setup.main, world.setup.backup]) {
        marked[supplier] = { ...marked[supplier], needs_left_out: true };
      }
      const now = judge({ ...world.setup, answers: marked }).verdict;
      assert.ok(!GOOD_NEWS.includes(now), `round ${round}: ${now}`);
      if (!GOOD_NEWS.includes(before)) assert.equal(now, before, `round ${round}`);
      counts[before] = (counts[before] ?? 0) + 1;
    }
    for (const verdict of [...GOOD_NEWS, "fails_too", "dont_count"]) {
      assert.ok(counts[verdict] > 20, `too few ${verdict} to say anything: ${JSON.stringify(counts)}`);
    }
  });
});

describe("T9.52 the kit", () => {
  test("a seventh group is refused, and the fix says how to take part", () => {
    const [{ problem, fix }] = tryFacts(factsWith(9), TODAY);
    assert.match(problem, /too many items \(9 > 6\)/);
    assert.match(fix, /needs_left_out: true/);
  });

  test("a supplier with nine groups lists six, says so, and its page says it too", (t) => {
    const root = mkdtempSync(join(tmpdir(), "nine-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const out = join(root, "site");
    const answers = makeSupplierSite({
      ...{ brand: "Nine Parts", out, today: TODAY },
      facts: factsWith(6, { needs_left_out: true }),
    });
    assert.ok(answers.every(({ problem }) => problem === null));
    assert.match(readFileSync(join(out, "index.html"), "utf8"), /This list isn't complete: we need others too\./);
    assert.equal(JSON.parse(readFileSync(join(out, "facts.json"), "utf8")).needs_left_out, true);
  });

  test("anything but true or false can't be used, and the fix names the field", () => {
    const [{ problem, fix }] = tryFacts(factsWith(2, { needs_left_out: "yes" }), TODAY);
    assert.match(problem, /needs_left_out/);
    assert.match(fix, /without quotes/);
  });
});

describe("T9.52 on the page", () => {
  let browser;
  let sites;
  before(async () => {
    const leaveOut = (folder) => editJson(join(folder, "facts.json"), (facts) => ({ ...facts, needs_left_out: true }));
    [sites, browser] = await Promise.all([startSites({ changes: { "backup-two": leaveOut } }), launchBrowser()]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });

  test("the backup that holds with a whole list is 'not known', with the reason and what to ask", async (t) => {
    const page = await openPage(browser, sites.url("fallback"));
    t.after(() => page.context().close());
    await runDrill(page);
    await page.click("#try-another");
    await page.waitForFunction(() => document.querySelector("#card"));
    await approveCards(page);
    assert.match(await headline(page), /^Not known/);
    const name = NAMES["backup-two"];
    const verdict = await page.innerText("#verdict");
    assert.ok(verdict.includes(`${name} says it needs more companies than it lists.`), verdict);
    assert.ok((await page.innerText("#panel")).includes(`Ask ${name} which companies its list leaves out`));
    assert.match(await page.innerText("#needs"), /It says it needs others too, and doesn't name them here\./);
  });
});
