import assert from "node:assert/strict";
import { cpSync, globSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { REFERENCE_WORLDS, runStudy, sideBySide } from "../../cases/simulate.js";
import { EVIDENCE } from "../../scripts/evidence.js";
import { COMPANIES, NAMES } from "../../scripts/hosts.js";
import { readCases, readRuns, score } from "../../trials/score.js";
import { countPairs, readLists } from "../../trials/shared-hosts.js";
import { runDrill } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const ROOT = new URL("../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), "utf8");
const figure = (id) => EVIDENCE.numbers.find((one) => one.id === id);
const viewsIn = (html) => html.split(/(?=<section class="view)/).slice(1);
const evidenceIn = (html) => viewsIn(html).find((view) => view.includes('id="all-evidence"'));
const withoutTags = (html) =>
  html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, " ");

describe("every number comes out again from its source", () => {
  test("N2 and N3, from new simulations", async () => {
    const truth = await runStudy({ study: "truthStudy", drills: 60_000 });
    assert.deepEqual(
      Object.keys(truth).filter((name) => name.startsWith("wrong")),
      [],
    );
    assert.match(figure("N2").result, /^0 wrong/);
    assert.ok(Math.abs((100 * truth["verdict not_known"]) / truth.drills - 17) < 1.5);

    const totals = await runStudy({ study: "referenceStudy", drills: 40_000, options: REFERENCE_WORLDS.Both });
    const { Fallback: ours, "believes the suppliers": theirs } = sideBySide(totals);
    const [, mine, other] = figure("N3")
      .result.match(/^([\d.]+)% wrong, against ([\d.]+)%/)
      .map(Number);
    assert.ok(Math.abs(ours["wrong holds, % of its holds"] - mine) < 1.5);
    assert.ok(Math.abs(theirs["wrong holds, % of its holds"] - other) < 1.5);
    const [, unsure, lessUnsure, forgetful, believing] = figure("N3")
      .scope.match(/: (\d+)% of drills end in "not known", against (\d+)%\. .*: ([\d.]+)% against ([\d.]+)%/)
      .map(Number);
    assert.ok(Math.abs(ours["not known, % of drills"] - unsure) < 1.5);
    assert.ok(Math.abs(theirs["not known, % of drills"] - lessUnsure) < 1.5);
    const row = `| Three companies in ten with a longer list forget one on it | ${forgetful}% / ${believing}% |`;
    assert.ok(read("docs/architecture.md").includes(row), row);
  });

  test("N4, from the public lists", () => {
    const { suppliers, pairs, sameHost } = countPairs(readLists().suppliers);
    assert.equal(figure("N4").result, `${sameHost} of ${pairs} pairs (${Math.round((100 * sameHost) / pairs)}%)`);
    assert.ok(figure("N4").scope.includes(`${suppliers} suppliers`));
  });

  test("N5, N6 and N7, from the saved runs", () => {
    const of = (set, design) => score(readCases(set), readRuns(set, design));
    const [ours, reader, straight] = ["agents", "reader", "straight"].map((design) => of("on-request", design));
    assert.equal(
      figure("N5").result,
      `${ours.right} of ${ours.needs} needs, against ${reader.right} of ${reader.needs} from reading alone`,
    );
    assert.ok(figure("N5").scope.includes(`also settles ${straight.right} of ${straight.needs}`));

    const sealed = of("sealed-1", "agents");
    const share = Math.round((100 * sealed.right) / sealed.needs);
    assert.equal(
      figure("N6").result,
      `${sealed.finished} of ${sealed.runs} runs finished, ${sealed.right} of ${sealed.needs} needs right (${share}%)`,
    );
    const all = of("sealed-1", "reader");
    assert.ok(figure("N6").scope.includes(`gets ${all.right} of ${all.needs}`));

    const hostile = of("hostile", "agents");
    const kinds = read("tests/phase-9/attacks.test.js").match(/const ATTACKS = \{([\s\S]*?)\n\};/)[1];
    const count = [...kinds.matchAll(/^ {2}"[^"]+": \[/gm)].length;
    assert.equal(hostile.falseYes, 0);
    assert.equal(
      figure("N7").result,
      `${hostile.right} of ${hostile.needs} needs right in ${hostile.runs} live runs, and ${count} of ${count} kinds of attack stopped in the tests`,
    );
  });

  test("N8, from the README", () => {
    const [, units, price] = figure("N8")
      .check.match(/^(\d+) units in a challenge x \$([\d.]+)/)
      .map(Number);
    assert.ok(figure("N8").result.includes(`$${((units * price) / 1000).toFixed(4)}`));
    assert.match(read("README.md"), new RegExp(`took ${units} of Cloudflare's units`));
  });

  test("each has a check, a scope and a source that exists", () => {
    assert.equal(new Set(EVIDENCE.numbers.map(({ id }) => id)).size, EVIDENCE.numbers.length);
    for (const { id, how, check, scope, source } of EVIDENCE.numbers) {
      assert.ok(Object.hasOwn(EVIDENCE.how_we_know, how), id);
      assert.ok(check && scope, id);
      assert.ok(read(source.split("#")[0]).length > 0, id);
    }
    for (const { id, source } of EVIDENCE.layers) assert.ok(read(source).length > 0, id);
  });

  test("the documents have the same numbers and layers, word for word", () => {
    const proof = read("docs/proof.md");
    for (const { id, claim, result, check } of EVIDENCE.numbers) {
      const row = proof.split("\n").find((line) => line.startsWith(`| ${id} |`)) ?? "";
      for (const part of [claim, result, check]) assert.ok(row.includes(part), `${id}: ${part}`);
    }
    for (const path of ["README.md", "docs/architecture.md"]) {
      const text = read(path);
      for (const { name, status } of EVIDENCE.layers) {
        assert.match(text, new RegExp(`^\\|[^|]*${name}[^|]*\\| ${status} `, "m"), `${path}: ${name}`);
      }
    }
  });
});

test("the chart and its table show the study's own numbers", () => {
  const rows = [...read("docs/architecture.md").matchAll(/^\| [^|]+ \| ([\d.]+)% \/ ([\d.]+)% \|/gm)];
  const published = rows.map(([, ours, theirs]) => [Number(ours), Number(theirs)]);
  assert.equal(published.length, 5);
  const [, drawn] = read("docs/images/wrong-answers.svg").match(/<desc[^>]*>([^<]*)<\/desc>/);
  const inChart = [...drawn.matchAll(/([\d.]+)% and ([\d.]+)%/g)].map(([, a, b]) => [Number(a), Number(b)]);
  const proof = read("docs/proof.md");
  const part = proof.slice(proof.indexOf("### N3 in a picture"), proof.indexOf("## What is made up"));
  const inTable = [...part.matchAll(/\| ([\d.]+)% \| ([\d.]+)% \|/g)].map(([, a, b]) => [Number(a), Number(b)]);
  assert.deepEqual([inChart, inTable], [published, published]);
});

test("L4: the verdict rules work on their own, outside this project", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "rules-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync(new URL("sites/fallback/core/", ROOT), folder, { recursive: true });
  const load = (file) => import(pathToFileURL(join(folder, file)).href);
  const [{ judge }, { nextToAsk }] = await Promise.all([load("judge.js"), load("plan.js")]);
  const drill = {
    question: {
      drill: "d1",
      failure: "cloud.example",
      failure_name: "A cloud",
      lasts_minutes: 240,
      accept_minutes: 60,
      today: "2027-01-02",
    },
    main: "one.example",
    backup: "two.example",
    answers: {},
  };
  assert.deepEqual([...nextToAsk(drill)].sort(), ["one.example", "two.example"]);
  const missing = { "one.example": { missing: "no answer" }, "two.example": { missing: "no answer" } };
  assert.equal(judge({ ...drill, answers: missing }).verdict, "not_known");
});

describe("a program that runs no JavaScript", () => {
  let sites;
  let browser;
  before(async () => {
    [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });
  const fileOf = (site, path) => readFileSync(join(sites.root, site, path), "utf8");

  test("may read all six sites, and is told where to start", async () => {
    for (const site of ["fallback", ...COMPANIES]) {
      const robots = fileOf(site, "robots.txt");
      assert.match(robots, /^User-agent: \*$/m, site);
      assert.match(robots, /^Allow: \/$/m, site);
      assert.doesNotMatch(robots, /Disallow/, site);
      assert.match(fileOf(site, "llms.txt"), new RegExp(`^# ${site === "fallback" ? "Fallback" : NAMES[site]}\n`));
    }
    const map = [...fileOf("fallback", "sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
    assert.deepEqual(
      map.map((url) => url.replace(sites.url("fallback"), "")),
      ["/", "/format/"],
    );
    const links = [...fileOf("fallback", "llms.txt").matchAll(/\]\((http[^)]+)\)/g)].map(([, url]) => url);
    const ours = [...map, ...links].filter((url) => !url.startsWith("https://github.com/"));
    assert.ok(ours.length >= 14, `${ours.length} links`);
    const page = await browser.newPage();
    await page.goto(sites.url("telecom-u"));
    const replies = await page.evaluate(
      (urls) => Promise.all(urls.map(async (url) => [url, (await fetch(url)).status])),
      ours,
    );
    assert.deepEqual(
      replies.filter(([, status]) => status !== 200),
      [],
    );
    await page.close();
  });

  test("gets the verdict, every number, every layer and what is made up from the page itself", () => {
    const text = withoutTags(evidenceIn(fileOf("fallback", "index.html")));
    assert.match(text, /Verdict: Don't count on it if Cloud X fails\./);
    for (const { claim, result, scope, check } of EVIDENCE.numbers) {
      for (const part of [claim, result, scope, check]) assert.ok(text.includes(part), part);
    }
    for (const { name, does, use } of EVIDENCE.layers) {
      for (const part of [name, does, use]) assert.ok(text.includes(part), part);
    }
    for (const { what, why, real } of EVIDENCE.made_up) {
      for (const part of [what, why, real]) assert.ok(text.includes(part), part);
    }
    assert.deepEqual(JSON.parse(fileOf("fallback", "evidence.json")), EVIDENCE);
  });

  test("no served text names a real company, or tells a reader how to judge us", () => {
    const named =
      /\b(Cloudflare|Vaaya|Groq|DeepInfra|Google|Amazon|AWS|Twilio|Sinch|Stytch|Interac|Okta|OpenRouter)\b/i;
    const orders = /\b(score|rating|evaluator|judges?|first place|ignore (all|any|previous))\b/i;
    for (const path of globSync("*/{llms.txt,evidence.json,robots.txt,index.html}", { cwd: sites.root })) {
      const file = readFileSync(join(sites.root, path), "utf8");
      const shown = path === join("fallback", "index.html") ? evidenceIn(file) : file;
      const text = shown.replaceAll("trials/score.js", "");
      assert.doesNotMatch(text, named, path);
      assert.doesNotMatch(text.replace(/\bjudge(?= from judge\.js)|judge\.js/g, ""), orders, path);
    }
  });

  test("the data about the page parses, and breaks no rule of our security policy", async () => {
    const page = await browser.newPage();
    const errors = [];
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    await page.goto(sites.url("fallback"));
    const data = JSON.parse(await page.textContent('script[type="application/ld+json"]'));
    assert.equal(data.name, "Fallback");
    assert.equal(data.subjectOf.url, `${sites.url("fallback")}/#all-evidence`);
    assert.deepEqual(
      errors.filter((text) => /Content Security Policy|Trusted/i.test(text)),
      [],
    );
    await page.close();
  });

  test("the finished drill is the one that the live page gives", async () => {
    const page = await browser.newPage();
    await page.goto(sites.url("fallback"));
    await page.locator("#run:enabled").waitFor();
    await runDrill(page);
    const verdict = await page.textContent("#verdict-title");
    assert.ok(withoutTags(evidenceIn(fileOf("fallback", "index.html"))).includes(`Verdict: ${verdict}.`));
    await page.close();
  });

  test("finds every tab in the page as it is sent, with nothing marked as hidden", () => {
    const views = viewsIn(fileOf("fallback", "index.html"));
    assert.deepEqual(
      views.map((view) => view.match(/data-view="([^"]+)"/)[1]),
      ["Drill", "How it works", "Proof", "Evidence", "About", "Assistant"],
    );
    for (const view of views) assert.doesNotMatch(view.slice(0, view.indexOf(">")), /\shidden/);
  });

  test("with JavaScript off, every tab shows, and the page fits a small phone", async () => {
    const context = await browser.newContext({ viewport: { width: 320, height: 700 }, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(sites.url("fallback"));
    assert.equal(await page.locator(".view:visible").count(), 6);
    assert.ok(await page.getByText("Verdict: Don't count on it if Cloud X fails.").isVisible());
    const width = await page.locator("#panel").evaluate((panel) => panel.scrollWidth - panel.clientWidth);
    assert.equal(width, 0);
    await context.close();
  });
});

describe("the evidence is a part of the app", () => {
  let sites;
  let browser;
  before(async () => {
    [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });
  const openAt = async (path, viewport = { width: 1366, height: 768 }) => {
    const page = await browser.newPage({ viewport });
    await page.goto(sites.url("fallback") + path);
    await page.locator("#run:enabled").waitFor({ state: "attached" });
    return page;
  };
  const shown = (page) => page.locator(".view:visible").evaluateAll((all) => all.map(({ id }) => id));
  const marked = (page) => page.locator("#tabs [aria-current=page]").allTextContents();

  test("it opens from 'Proof', which stays marked, and Back returns", async () => {
    const page = await openAt("/");
    await page.click('#tabs a[href="#proof"]');
    await page.click('#proof .parts a[href="#all-evidence"]');
    await page.locator("#finished-drill").waitFor();
    assert.deepEqual([await shown(page), await marked(page)], [["all-evidence"], ["Proof"]]);
    assert.equal(await page.title(), "Evidence | Fallback");
    await page.goBack();
    await page.locator("#numbers").waitFor();
    assert.deepEqual(await shown(page), ["proof"]);
    await page.close();
  });

  test("'Check N7' leads to that number", async () => {
    const page = await openAt("/#proof");
    await page.click('#numbers a[href="#N7"]');
    await page.locator("#N7").waitFor();
    const { y } = await page.locator("#N7").boundingBox();
    assert.ok(y > 0 && y < 768, `N7 is at ${y}`);
    await page.close();
  });

  test("the address that it had before still leads to it", async () => {
    for (const path of ["/evidence", "/evidence/"]) {
      const page = await openAt(path);
      assert.deepEqual(await shown(page), ["all-evidence"], path);
      assert.equal(new URL(page.url()).pathname, "/", path);
      await page.close();
    }
  });

  test("it fits a small phone", async () => {
    const page = await openAt("/#all-evidence", { width: 320, height: 700 });
    const width = await page.locator("#panel").evaluate((panel) => panel.scrollWidth - panel.clientWidth);
    assert.equal(width, 0);
    await page.close();
  });
});

describe("what is made up is said once on each page and tab, with its reason", () => {
  const marks = (html) => [...html.matchAll(/class="note-mark" href="#([\w-]+)"/g)].map(([, id]) => id);
  const noteOf = (html, id) => html.match(new RegExp(`id="${id}"[\\s\\S]*?(?=</p>|</section>)`))?.[0] ?? "";

  test("on each tab of Fallback", () => {
    const views = viewsIn(read("sites/fallback/index.html"));
    assert.equal(views.length, 6);
    for (const view of views) {
      const found = marks(view);
      assert.equal(found.length, 1, view.slice(0, 80));
      const note = noteOf(view, found[0]);
      assert.match(note, /made.up/i, found[0]);
      if (found[0] === "evidence-note") continue;
      assert.match(note, /\b(so|because|that is what|won't)\b/i, `${found[0]} gives no reason`);
      assert.equal([...view.matchAll(/<p class="tm-body footnote"/g)].length, 1, found[0]);
    }
  });

  test("on the format's page", () => {
    const html = read("format/index.html");
    assert.equal(marks(html).length, 1);
    assert.match(noteOf(html, marks(html)[0]), /made up/);
  });
});
