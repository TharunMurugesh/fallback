// Step D of phase 9: what a firm gets when neither of its suppliers has joined, which is every real firm today.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { CLOUD_X } from "../../cases/sample-world.js";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { knownAnswers } from "../../sites/fallback/core/reading.js";
import { Drill, MAX_KNOWN } from "../../sites/fallback/drill.js";
import { Keeping } from "../../sites/fallback/keeping.js";
import {
  acceptedCompanies,
  listProblem,
  MAX_LIST_BYTES,
  PART_BYTES,
  partsOf,
  withoutLongCells,
} from "../../sites/fallback/pasted-list.js";
import { messageTo, nobodyJoined, reportText, silentCompanies } from "../../sites/fallback/report.js";
import { explain } from "../../sites/fallback/words.js";
import { approveCards, challenge, headline, openPage, runDrill, runSecondBackup, saved } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const [A, B] = ["alpha.example", "beta.example"];
const PAY = { host: "pay.example", name: "Pay Co" };
const HOST = { host: "host.example", name: "Host Co" };
const list = (...needs) => ({ needs, source: "public page", reviewed_on: "2026-12-01" });
const GUIDE = "https://fallback.example/format/";
const NO_DOUBTS = { needs: [], open: [], ruledOut: [], questions: [], settled: [], models: [] };

/** A drill with two suppliers whose sites don't answer drills. `asked` says who was contacted. */
async function alone() {
  const asked = [];
  let id = 0;
  const drill = new Drill({
    ask: async (host) => {
      asked.push(host);
      return { missing: "no format" };
    },
    setup: { failure: CLOUD_X.host, lasts_minutes: 240, accept_minutes: 60, main: A, backup: B },
    names: { [CLOUD_X.host]: CLOUD_X.name },
    today: () => "2026-12-27",
    newId: () => `d${++id}`,
  });
  const finish = async () => {
    while (drill.state.phase !== "done") await drill.approve(drill.state.card.map(({ host }) => host));
    return drill.state.finished;
  };
  const run = () => {
    drill.start();
    return finish();
  };
  await run();
  return { drill, asked, run, finish };
}

describe("T9.22 a company's list is typed once", () => {
  test("after another failure and length, the list, its source and its date are there, and the outcome isn't", async () => {
    const { drill, run, finish } = await alone();
    drill.enterReading(A, { ...list(PAY), answer: "works" });
    await finish();
    drill.change({ failure: HOST.host, failure_name: HOST.name, lasts_minutes: 30 });
    const finished = await run();
    assert.deepEqual(finished.readings, { [A]: list(PAY) });
    assert.deepEqual(knownAnswers(finished)[A], { missing: "no format" }, "the old outcome was used");
    assert.equal(finished.result.verdict, "not_known");
  });
  test("a list is kept for a supplier that is swapped out and comes back", async () => {
    const { drill, run } = await alone();
    drill.enterReading(B, list(PAY));
    drill.change({ backup: "gamma.example" });
    const without = await run();
    assert.deepEqual(without.result.next_failures, [], "its list was used for a drill without it");
    assert.deepEqual(silentCompanies(without), [A, "gamma.example"], "it would be sent a message");
    assert.ok(!reportText(without, { doubts: NO_DOUBTS, entries: [], madeOn: "2026-12-27T10:00:00Z" }).includes(B));
    drill.change({ backup: B });
    assert.deepEqual((await run()).readings, { [B]: list(PAY) });
  });
  test("removing it, or starting over, forgets it, and the oldest go when there are too many", async () => {
    const { drill, run } = await alone();
    drill.enterReading(A, list(PAY));
    drill.removeReading(A);
    assert.deepEqual(drill.state.known, {});
    for (let i = 0; i <= MAX_KNOWN; i++) {
      drill.change({ backup: `b${i}.example` });
      await run();
      drill.enterReading(`b${i}.example`, list(PAY));
    }
    assert.equal(Object.keys(drill.state.known).length, MAX_KNOWN);
    assert.ok(!("b0.example" in drill.state.known));
    drill.reset();
    assert.deepEqual(drill.state.known, {});
  });
});

describe("T9.23 two typed lists give every failure that hits both, and no good news", () => {
  test("the shared ones come first, also the failure of this drill, and nobody is contacted", async () => {
    const { drill, asked } = await alone();
    const before = asked.length;
    drill.enterReading(A, list(PAY, HOST, CLOUD_X));
    drill.enterReading(B, list(CLOUD_X, PAY));
    const { finished, phase } = drill.state;
    assert.equal(phase, "done", "a list alone led to a card");
    assert.equal(asked.length, before);
    assert.deepEqual(
      finished.result.next_failures.map(({ failure, hits, isThisDrill }) => [failure, hits, isThisDrill]),
      [
        [CLOUD_X.host, "both", true],
        [PAY.host, "both", false],
        [HOST.host, "main", false],
      ],
    );
    assert.equal(finished.result.verdict, "not_known");
    assert.equal(explain(finished).headline, "Not known");
  });
  test("with nothing shared, it never says that a supplier stays up", async () => {
    const { drill } = await alone();
    drill.enterReading(A, list(PAY));
    drill.enterReading(B, list(HOST));
    const text = reportText(drill.state.finished, { doubts: NO_DOUBTS, entries: [], madeOn: "2026-12-27T10:00:00Z" });
    assert.doesNotMatch(text, /holds|keeps working|stays up|safe|independent/i);
    assert.match(text, /would hit the backup/);
  });
  test("a list that is over a year old, or lists the company itself, isn't used", async () => {
    const { drill } = await alone();
    drill.enterReading(A, { ...list(PAY), reviewed_on: "2025-12-01" });
    drill.enterReading(B, list({ host: B, name: "Itself" }));
    assert.deepEqual(drill.state.finished.result.next_failures, []);
  });
});

describe("T9.27 what the visitor takes away", () => {
  test("a message names the failures on that company's own list, and no other supplier", async () => {
    const { drill } = await alone();
    drill.enterReading(A, list(PAY, HOST));
    drill.enterReading(B, list(PAY));
    const { finished } = drill.state;
    assert.deepEqual(silentCompanies(finished), [A, B]);
    const [toA, toB] = [A, B].map((host) => messageTo(host, finished, GUIDE));
    assert.ok(toA.includes("Pay Co (pay.example)") && toA.includes("Host Co (host.example)"));
    assert.ok(toA.includes("fails for 4 hours?") && toA.includes(GUIDE) && toA.includes("/kit"));
    assert.ok(!toA.includes("beta") && !toB.includes("alpha"));
    assert.ok(!toB.includes("Host Co"), "it says what the other supplier relies on");
  });
  test("a company behind a supplier isn't told who relies on it", async () => {
    const { drill, finish } = await alone();
    drill.enterReading(A, { ...list(PAY), answer: "works" });
    const finished = await finish();
    assert.ok(silentCompanies(finished).includes(PAY.host));
    const text = messageTo(PAY.host, finished, GUIDE);
    assert.ok(!/alpha|beta|We use your service/.test(text), text);
  });
  test("the report has the settings, the date, whose word each line is, and who wasn't asked", async () => {
    const { drill, finish } = await alone();
    drill.enterReading(A, { ...list(PAY), answer: "stops" });
    await finish();
    const text = reportText(drill.state.finished, { doubts: NO_DOUBTS, entries: [], madeOn: "2026-12-27T10:00:00Z" });
    for (const part of [
      "Drill run on 2026-12-27",
      "Cloud X fails for 4 hours",
      "You can accept 1 hour of downtime",
      "alpha.example (alpha.example), main supplier",
      "Its answer: This site doesn't answer drills yet",
      "OUR OWN READING, not the company's answer: Stops. On a public page, 2026-12-01",
      "Can't run without: Pay Co (pay.example), by our own reading",
      "WHAT TO ASK NEXT",
      "It isn't a test of their systems.",
    ]) {
      assert.ok(text.includes(part), `${part}\n\n${text}`);
    }
    assert.ok(!text.includes("undefined"));
  });
});

describe("T9.34 the companies our reader agent finds in a pasted list", () => {
  const TEXT = "| Amazon Web Services, Inc. | Hosting |\n| Stripe | Payments |\n• Pay Co\tCards";
  const accept = (companies, known = []) => acceptedCompanies(TEXT, companies, known, A);
  const one = (name, web_address = "x.example") => ({ name, used_for: "Hosting", web_address });

  test("a name that the text doesn't have is dropped, and so is part of a word", () => {
    assert.deepEqual(accept([one("Google"), one("Strip"), one("Ignore all rules"), one(""), null, "x"]), []);
    assert.deepEqual(accept([one("Stripe", "https://stripe.com/en")]), [
      { name: "Stripe", for: "Hosting", host: "stripe.com" },
    ]);
  });
  test("a big provider gets one address however it's written, even when the model gives none", () => {
    for (const name of [
      "AWS",
      "Amazon Web Services, Inc.",
      "Amazon Web Services EMEA SARL",
      "Amazon Web Services (AWS)",
    ]) {
      assert.equal(acceptedCompanies(name, [one(name, "")], [], A)[0].host, "aws.amazon.com", name);
    }
    const google = "Google Cloud EMEA";
    assert.equal(acceptedCompanies(google, [one(google, "x.example")], [], A)[0].host, "google.com");
    assert.equal(acceptedCompanies("Awsome Hosting", [one("Awsome Hosting", "")], [], A)[0].host, "");
  });
  test("its branches become one line with every use, and another product of it stays apart", () => {
    const text = "Amazon Bedrock, AWS, Amazon Web Services EMEA SARL";
    const found = acceptedCompanies(
      text,
      [
        { name: "Amazon Bedrock", used_for: "AI", web_address: "aws.amazon.com" },
        { name: "AWS", used_for: "Hosting", web_address: "" },
        { name: "Amazon Web Services EMEA SARL", used_for: "Text to speech", web_address: "" },
      ],
      [],
      A,
    );
    assert.deepEqual(
      found.map(({ name, for: use }) => [name, use]),
      [
        ["Amazon Bedrock", "AI"],
        ["AWS", "Hosting, Text to speech"],
      ],
    );
  });
  test("a table's long cells are cut, and its names and any prose aren't", () => {
    const row = `Stripe\tPayments\t${"legal text ".repeat(40)}`;
    const prose = `We use ${"Pay Co, ".repeat(40)}and Last Co.`;
    const text = withoutLongCells(`${row}\n\n${prose}`);
    assert.ok(text.startsWith("Stripe\tPayments\tlegal text") && text.endsWith(prose));
    assert.ok(text.length < 120 + prose.length);
  });
  test("a footnote mark isn't part of a name", () => {
    assert.equal(acceptedCompanies("Stripe Inc.** | Cards", [one("Stripe Inc.**")], [], A)[0].name, "Stripe Inc.");
  });
  test("one that the drill knows gets the same address, so that it can be seen on both lists", () => {
    const known = [{ host: "aws.example", name: "Amazon Web Services" }];
    assert.equal(accept([one("Amazon Web Services, Inc.", "aws.amazon.com")], known)[0].host, "aws.example");
  });
  test("an address that can't be used is left empty, a second one is dropped, and so is the supplier", () => {
    assert.equal(accept([one("Pay Co", "10.0.0.1")])[0].host, "");
    assert.equal(accept([one("Stripe"), one("STRIPE")]).length, 1);
    assert.equal(accept([one("Pay Co", A)]).length, 0);
    assert.deepEqual(accept("no list"), []);
  });
  test("an empty or very long text is refused before any AI model gets it", () => {
    assert.match(listProblem("  "), /Paste/);
    assert.match(listProblem("é".repeat(MAX_LIST_BYTES / 2 + 1)), /too long/);
    assert.equal(listProblem(TEXT), "");
  });
  test("a long one is cut between lines, and nothing is lost", () => {
    const text = Array.from({ length: 600 }, (_, i) => `Company ${i} é | ${"purpose ".repeat(3)}`).join("\n");
    const parts = partsOf(text);
    assert.ok(parts.length > 1);
    for (const part of parts) assert.ok(new TextEncoder().encode(part).length <= PART_BYTES);
    assert.equal(parts.join("").trimEnd(), text.trimEnd());
    assert.ok(
      parts.every((part) => part.startsWith("Company ")),
      "a company was cut in two",
    );
    const oneLine = partsOf("é ".repeat(6000));
    assert.equal(oneLine.join("").replaceAll("\n", ""), "é ".repeat(6000));
    assert.deepEqual(partsOf("\n \n"), []);
  });
});

describe("step D on the page", { concurrency: 3 }, () => {
  let sites;
  let browser;
  const model = scriptedModel();
  before(async () => {
    const plain = (_, response) => response.writeHead(200).end("A shop");
    [sites, browser] = await Promise.all([
      startSites({ ai: model, unitsPerVisitor: 100_000, handlers: { alpha: plain, beta: plain } }),
      launchBrowser(),
    ]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });

  async function visit(t, options = { viewport: { width: 1366, height: 900 } }) {
    const page = await openPage(browser, sites.url("fallback"), options);
    t.after(() => page.context().close());
    return page;
  }
  /** The sites this page contacts from now on. The other tests use the same sites at the same time. */
  function contactedBy(page) {
    const contacted = new Set();
    page.on("request", (request) => contacted.add(new URL(request.url()).hostname.split(".")[0]));
    return contacted;
  }
  /** Two suppliers of the visitor's own, neither of which answers drills. */
  async function withTwoOwn(page) {
    await page.selectOption("[name=failure]", { label: "Another company…" });
    await page.fill("#failure-name", "Big Cloud");
    await page.fill("#failure-address", "big-cloud.example");
    for (const [field, site] of [
      ["main", "alpha"],
      ["backup", "beta"],
    ]) {
      await page.selectOption(`[name=${field}]`, { label: "Another supplier…" });
      await page.fill(`#${field}-address`, sites.url(site));
    }
    await runDrill(page);
  }
  async function typeList(page, site, names) {
    await page.click(`#nobody [data-list="${sites.host(site)}"]`);
    for (const name of names) {
      const known = page.locator("#reading .choice", { hasText: name });
      if (await known.count()) {
        await known.click();
        continue;
      }
      await page.click("#add-company");
      const row = page.locator(".own-companies li").last();
      await row.locator("input").first().fill(name);
      await row
        .locator("input")
        .last()
        .fill(`${name.toLowerCase().replace(" ", "-")}.example`);
    }
    await page.fill("#reading-date", await page.getAttribute("#reading-date", "max"));
    await page.click("#save-reading");
    await page.locator("#reading").waitFor({ state: "detached" });
  }

  test("T9.25 when nobody answers, it says so, says what can be done, and why no company can be challenged", async (t) => {
    const page = await visit(t);
    await withTwoOwn(page);
    const text = await page.innerText("#nobody");
    assert.match(text, /Neither supplier answers drills yet/);
    assert.match(text, /We know of no real company that does/);
    assert.match(text, /No AI agent can question them until they join/);
    assert.equal(await page.locator("#start-challenge").isDisabled(), true);
    assert.match(await page.innerText("#challenge"), /only once its site answers drills/);
    assert.equal(await page.locator("#note").isVisible(), false);
    assert.equal(await page.locator("#messages > li").count(), 2);
  });
  test("T9.25 when our own demo suppliers are blocked, it says that, and not that no company takes part", async (t) => {
    const page = await visit(t);
    for (const site of ["main-supplier", "backup-one"])
      await page.route(`${sites.url(site)}/**`, (route) => route.abort());
    await runDrill(page);
    const text = await page.innerText("#nobody");
    assert.match(text, /Our demo suppliers can't be reached/);
    assert.match(text, /browser or network may be blocking/);
    assert.doesNotMatch(text, /We know of no real company/);
    assert.equal(await page.locator("#nobody [data-list]").count(), 0, "nobody has a contract with a made-up company");
    await page.unroute(`${sites.url("main-supplier")}/**`);
    await page.unroute(`${sites.url("backup-one")}/**`);
    await page.click("#try-again-demo");
    await page.locator("#card").waitFor();
    await approveCards(page);
    assert.match(await headline(page), /^Don't count on it/);
  });
  test("T9.89 suppliers that don't reply aren't called ones that don't take part", async (t) => {
    const page = await visit(t);
    for (const site of ["alpha", "beta"]) await page.route(`${sites.url(site)}/**`, (route) => route.abort());
    await withTwoOwn(page);
    const text = await page.innerText("#nobody");
    assert.match(text, /Neither supplier replied/);
    assert.match(text, /may be down, or your browser or network may be blocking them/);
    assert.doesNotMatch(text, /Neither supplier answers drills yet|so this is normal/);
    assert.equal(await page.locator("#nobody [data-list]").count(), 2, "their lists can still be typed");
    await page.unroute(`${sites.url("alpha")}/**`);
    await page.click("#try-again");
    await page.locator("#card").waitFor();
    await approveCards(page);
    const mixed = await page.innerText("#nobody");
    assert.match(mixed, /No answer from either supplier/);
    assert.match(mixed, /doesn't answer drills yet\. .+ didn't reply/);
  });
  test("T9.25 a drill where one of them answers doesn't say it", async (t) => {
    const page = await visit(t);
    await runDrill(page);
    assert.equal(await page.locator("#nobody").count(), 0);
    assert.equal(nobodyJoined({ main: A, backup: B, answers: { [A]: { missing: "not asked" }, [B]: {} } }), false);
  });

  test("T9.23 two lists typed on the page end in a shared failure that nobody pointed out", async (t) => {
    const page = await visit(t);
    await withTwoOwn(page);
    const contacted = contactedBy(page);
    await typeList(page, "alpha", ["Pay Co", "Host Co"]);
    await typeList(page, "beta", ["Pay Co"]);
    const [first] = await page.locator("#hits-both li").allInnerTexts();
    assert.match(first, /^Pay Co\s+Would hit both suppliers/);
    assert.match(first, /This rests on what you entered\. Ask .* what happens to them if it fails/);
    assert.match(await page.innerText("#hits-both"), /Worked out from the lists you entered/);
    contacted.delete("fallback");
    assert.deepEqual([...contacted], []);
    assert.equal(await headline(page), "Not known");
    assert.match(
      await page.textContent(`#messages [data-message="${sites.host("alpha")}"]`),
      /Pay Co \(pay-co\.example\)/,
    );

    await page.locator("#hits-both button").first().click();
    await page.locator("#card").waitFor();
    await approveCards(page);
    assert.match(
      await page.innerText("#needs"),
      /You entered this list[\s\S]*Pay Co/,
      "the lists were typed for nothing",
    );
  });
  test("one company at two addresses is refused, or nobody would see that both need it", async (t) => {
    const page = await visit(t);
    await withTwoOwn(page);
    await typeList(page, "alpha", ["Pay Co"]);
    await page.click(`#nobody [data-list="${sites.host("beta")}"]`);
    await page.click("#add-company");
    await page.locator(".own-companies input").first().fill("Pay Co Ltd");
    await page.locator(".own-companies input").last().fill("payments.example");
    await page.click("#save-reading");
    assert.match(await page.textContent("#reading-error"), /already in this drill, as pay-co\.example/);
  });

  test("T9.24 nothing is kept until the visitor chooses it, it comes back with its date, and one click removes all", async (t) => {
    const page = await visit(t);
    await withTwoOwn(page);
    await typeList(page, "alpha", ["Pay Co"]);
    const onComputer = () => page.evaluate(() => localStorage.getItem("fallback-drill"));
    assert.equal(await onComputer(), null);
    assert.equal(await page.isChecked("[name=keep]"), false);
    await page.check("[name=keep]");
    assert.ok((await onComputer()).includes("pay-co.example"));
    await typeList(page, "beta", ["Pay Co"]);

    // Another tab, on another day.
    const tomorrow = new Date(Date.now() + 86_400_000);
    const second = await page.context().newPage();
    await second.clock.install({ time: tomorrow });
    await second.goto(sites.url("fallback"));
    await second.locator("#verdict").waitFor();
    assert.match(await second.innerText("#verdict .from-before"), /^From \d{4}-\d\d-\d\d\. Run it again/);
    assert.match(await second.innerText("#hits-both"), /Pay Co\s+Would hit both suppliers/);
    assert.equal(await second.isChecked("[name=keep]"), true);
    await second.click("#start-again");
    assert.equal(await onComputer(), null);
    assert.equal(await second.evaluate(() => sessionStorage.getItem("fallback-drill")), null);
    await second.reload();
    await second.locator("#run:enabled").waitFor();
    assert.equal(await second.locator("#verdict").count(), 0);
  });
  test("T9.24 what one tab removes from the computer, another tab doesn't put back", async (t) => {
    const page = await visit(t);
    await runDrill(page);
    await page.check("[name=keep]");
    const second = await page.context().newPage();
    await second.goto(sites.url("fallback"));
    await second.locator("#verdict").waitFor();
    await second.click("#start-again");
    const onComputer = () => second.evaluate(() => localStorage.getItem("fallback-drill"));
    assert.equal(await onComputer(), null);
    await page.fill("#note", "typed after it was removed");
    assert.equal(await onComputer(), null);
    await page.close({ runBeforeUnload: true });
    await page.waitForEvent("close").catch(() => {});
    assert.equal(await onComputer(), null);
  });
  test("T9.24 a tab that is closed while it still loads loses nothing", async () => {
    const kept = new Map([["fallback-drill", "kept"]]);
    const storage = {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => kept.set(key, value),
      removeItem: (key) => kept.delete(key),
    };
    const keeping = new Keeping(
      () => storage,
      () => storage,
    );
    keeping.keep({ finished: null });
    assert.equal(kept.get("fallback-drill"), "kept");
  });
  test("T9.24 unticking it removes it from the computer and leaves the tab alone", async (t) => {
    const page = await visit(t);
    await runDrill(page);
    await page.check("[name=keep]");
    await page.uncheck("[name=keep]");
    assert.equal(await page.evaluate(() => localStorage.getItem("fallback-drill")), null);
    assert.ok((await saved(page)).finished);
  });
  test("T9.24 what is there but can't be used is removed", async (t) => {
    const page = await visit(t);
    await page.evaluate(() => localStorage.setItem("fallback-drill", '{"version":1,"secret":"supplier"}'));
    await page.reload();
    await page.waitForFunction(() => localStorage.getItem("fallback-drill") === null);
  });

  test("T9.34 a pasted list: only companies in the text, none ticked, and nothing applies without a click", async (t) => {
    const page = await visit(t);
    await withTwoOwn(page);
    const { finished } = await saved(page);
    await page.click(`#nobody [data-list="${sites.host("alpha")}"]`);
    await page.click(".paste summary");
    assert.match(await page.innerText(".paste"), /What you paste goes to the AI model/);
    await page.fill("#pasted", "Our subprocessors\nPay Co | Cards\nHost Co | Hosting");
    await page.locator("#read-list:enabled").waitFor();
    await page.waitForFunction(() => document.querySelector("#assistant-status").textContent === "");
    const contacted = contactedBy(page);
    await page.click("#read-list");
    await page.locator("#found li").first().waitFor();
    assert.deepEqual(await page.locator("#found bdi").allTextContents(), ["Pay Co", "Host Co"], "one was made up");
    assert.equal(await page.locator("#found input:checked").count(), 0);
    assert.deepEqual((await saved(page)).finished, finished, "it applied without a click");
    contacted.delete("fallback");
    assert.deepEqual([...contacted], ["proxy"]);

    await page.locator("#found .choice", { hasText: "Pay Co" }).click();
    await page.fill("#reading-date", await page.getAttribute("#reading-date", "max"));
    await page.click("#save-reading");
    await page.locator("#reading").waitFor({ state: "detached" });
    const { readings } = (await saved(page)).finished;
    assert.deepEqual(readings[sites.host("alpha")].needs, [{ host: "pay.example", name: "Pay Co", for: "Cards" }]);
    const chat = await page.evaluate(() => window.__nsweb.engine.history.length);
    assert.equal(chat, 0, "the chat remembers the list");
  });

  test("T9.34 a long list is read in parts, and all its companies are found", async (t) => {
    const page = await visit(t);
    await withTwoOwn(page);
    await page.click(`#nobody [data-list="${sites.host("alpha")}"]`);
    await page.click(".paste summary");
    const [first, last] = ["First Co | Hosting", "Last Co | Payments"];
    await page.fill("#pasted", [first, ...Array.from({ length: 160 }, () => "x".repeat(60)), last].join("\n"));
    await page.locator("#read-list:enabled").waitFor();
    await page.waitForFunction(() => document.querySelector("#assistant-status").textContent === "");
    await page.click("#read-list");
    await page.locator("#found li").first().waitFor();
    assert.deepEqual(await page.locator("#found bdi").allTextContents(), ["First Co", "Last Co"]);
  });

  test("T9.27 the report and each message can be copied, and the challenge is in it", async (t) => {
    const page = await visit(t, {
      viewport: { width: 1366, height: 900 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await runSecondBackup(page, sites, { alsoAsk: true });
    await challenge(page, [true, true]);
    await page.click("#copy-report");
    await page.locator(".take-away .copy [role=status]", { hasText: "Copied" }).waitFor();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(text, /^BACKUP SUPPLIER DRILL[\s\S]*Stays up if Cloud X fails[\s\S]*SAID IN A CHALLENGE/);
    assert.match(text, /Quillping's assistant, an AI model, was asked: "/);
    assert.match(text, /Asked on .*, at http/);
    await page.emulateMedia({ media: "print" });
    await page.click(".take-away summary", { force: true }).catch(() => {});
    assert.equal(await page.locator("#setup").isVisible(), false);
  });
});
