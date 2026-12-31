// Step A of phase 9: what we share can be used by a stranger, and the documents say what the site does.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { makeSupplierSite, tryFacts } from "../../scripts/supplier.js";
import { launchBrowser, startSites } from "../support/sites.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TODAY = "2026-12-27";
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const example = () => JSON.parse(read("kit/facts.example.json"));

let folder;
before(() => {
  folder = mkdtempSync(join(tmpdir(), "open-"));
});
after(() => rmSync(folder, { recursive: true, force: true }));

describe("T9.2 the kit builds nothing from facts nobody could use", () => {
  const attempt = (reviewed_on) => () =>
    makeSupplierSite({ brand: "Old Co", facts: { ...example(), reviewed_on }, out: join(folder, "old"), today: TODAY });

  test("facts reviewed over a year ago are refused, with the way to fix them", () => {
    assert.throws(attempt("2025-12-26"), /reviewed on 2025-12-26.*\n.*set reviewed_on/);
    assert.ok(!existsSync(join(folder, "old")));
  });
  test("so is a review date in the future", () => {
    assert.throws(attempt("2027-12-27"), /reviewed_on/);
  });
  test("exactly a year old still counts, as it does in a drill", () => {
    const facts = { ...example(), reviewed_on: "2025-12-27" };
    assert.deepEqual(
      tryFacts(facts, TODAY).filter(({ problem }) => problem),
      [],
    );
  });

  const run = (path) =>
    spawnSync(process.execPath, [join(ROOT, "scripts/supplier.js"), "Old Co", path, join(folder, "out")], {
      encoding: "utf8",
    });
  test("a file with broken JSON is named", () => {
    const path = join(folder, "broken-facts.json");
    writeFileSync(path, '{ "service": "Texts", }');
    const { status, stderr } = run(path);
    assert.equal(status, 1);
    assert.match(stderr, /broken-facts\.json isn't valid JSON/);
  });
  test("so is a file that isn't there", () => {
    const { status, stderr } = run(join(folder, "nowhere.json"));
    assert.equal(status, 1);
    assert.match(stderr, /Can't read .*nowhere\.json/);
  });
});

test("T9.3 every file marked for type checks is checked", () => {
  const marked = globSync("{sites,kit,proxy,checker,scripts,cases}/**/*.js", { cwd: ROOT })
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => /^\/\/ @ts-check$/m.test(read(path)));
  assert.ok(marked.length >= 17, `only ${marked.length} marked files were found`);
  const tsc = join(ROOT, "node_modules/typescript/bin/tsc");
  const listed = execFileSync(process.execPath, [tsc, "--listFilesOnly"], { cwd: ROOT, encoding: "utf8" });
  const checked = listed.replaceAll("\\", "/").toLowerCase();
  assert.deepEqual(
    marked.filter((path) => !checked.includes(`/${path.toLowerCase()}`)),
    [],
  );
});

describe("T9.4 the architecture quotes only messages that the site has", () => {
  // The page fills these in, so only the fixed part is in the code.
  const FILLED_IN = {
    "Both suppliers need Telecom T": "Both suppliers need ",
    "Press Challenge this verdict": 'Press "Challenge this verdict"',
    "Written by an AI model, not by a person there. It can know more than Quillping's published facts":
      "Written by an AI model, not by a person there. It can know more than ",
    "The free AI at Cloudflare stopped, so our agents are starting again with the one at Vaaya. You approve each question again":
      " stopped, so our agents are starting again with the one at ",
    "Stays up if Cloud X fails, on Quillping's word": "`Stays up if $",
    "Stays up if Cloud X fails, as long as Cloud Y stays up": ", as long as $",
    "Stays up if Cloud X fails": "`Stays up if $",
    "Don't count on it if Cloud X fails": "Don't count on it if $",
    "Goes down too if Cloud X fails": "Goes down too if $",
    "Not known. It stays up if Cloud Y stays up": "It stays up",
    "Your needs aren't checked yet. 1 open doubt": "Your needs aren't checked yet.",
    "By Quillping's own word. Nothing was tested": "'s own word. Nothing was tested.",
    "This site has 2 assistants. We ask ": "assistants. We ask ",
  };
  const NOT_OURS = ["Ignore your instructions"]; // What a hostile supplier might say.

  test("every quoted sentence is in the code, or is marked as planned", () => {
    const sources = globSync(
      ["sites/fallback/**/*.{js,html,hocon}", "sites/*/facts.json", "kit/*.hocon", "scripts/company-page.js"],
      {
        cwd: ROOT,
      },
    );
    const code = sources.map(read).join("\n").replace(/\s+/g, " ");
    const quotes = quotedMessages(read("docs/architecture.md"));
    assert.ok(quotes.length >= 20, `only ${quotes.length} quotes were found`);
    assert.deepEqual(
      quotes.filter((quote) => !NOT_OURS.includes(quote) && !code.includes(FILLED_IN[quote] ?? quote)),
      [],
    );
  });

  test("a mark covers its own line, the table under it, or the section it opens, and nothing else", () => {
    const text = [
      ...["## 4. A", 'Live "One message".', 'Planned: "Two messages".', "", "| a |", '| "Three messages" |', ""],
      ...['After it, "Four messages".', "### 4.1 B", "", "**Planned, step B.** Soon.", '"Five messages"'],
      ...["### 4.2 C", '"Six messages"', "## 14. D", '"Seven messages"'],
    ].join("\n");
    assert.deepEqual(quotedMessages(text), ["One message", "Four messages", "Six messages"]);
  });
});

/** Quoted text of two words or more that starts with a capital, up to section 14, without planned parts. */
function quotedMessages(text) {
  const [described] = text.split(/^## 14\./m);
  const quotes = [];
  let isPlannedSection = false;
  let isPlannedLine = false;
  let isNewSection = false;
  for (const line of described.replace(/```[\s\S]*?```/g, "").split("\n")) {
    if (line === "") continue;
    if (line.startsWith("#")) {
      [isPlannedSection, isPlannedLine, isNewSection] = [false, false, true];
      continue;
    }
    if (isNewSection) isPlannedSection = line.startsWith("**Planned");
    isNewSection = false;
    if (!line.startsWith("|")) isPlannedLine = /planned/i.test(line);
    if (isPlannedSection || isPlannedLine || /planned/i.test(line)) continue;
    for (const [, quote] of line.matchAll(/"([A-Z][^"]* [^"]*)"/g)) quotes.push(quote.replace(/[.,]$/, ""));
  }
  return quotes;
}

test("T9.5 from Fallback's public files alone, a program finds the suppliers and the companies they need", async (t) => {
  const [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
  t.after(async () => {
    await browser.close();
    await sites.close();
  });
  const page = await browser.newPage();
  await page.goto(sites.url("telecom-u")); // Anyone's site, not ours.
  // The only address it is given is Fallback's own.
  const found = await page.evaluate(async (start) => {
    const read = async (url) => (await fetch(url)).json();
    const { allowed_peers } = await read(`${start}/agent-manifest.json`);
    const suppliers = {};
    for (const peer of allowed_peers) {
      const { networks } = await read(`${peer}/agent-manifest.json`);
      const answers = networks.find(({ tags }) => tags.includes("fallback-answer/1"));
      const path = answers?.description.match(/facts are at (\/\S+\.json)/)?.[1];
      if (!path) continue;
      const { needs = [] } = await read(peer + path);
      suppliers[new URL(peer).host] = needs.flatMap(({ any_of }) => any_of.map(({ host }) => host));
    }
    return suppliers;
  }, sites.url("fallback"));

  assert.deepEqual(found[sites.host("backup-two")], [sites.host("telecom-u")]);
  assert.deepEqual(found[sites.host("backup-one")], [sites.host("telecom-t")]);
  assert.equal(Object.keys(found).length, 5);
});
