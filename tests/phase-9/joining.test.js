// A supplier can join with the website it already has, and can check its answers without our code (FR-51, FR-107).

import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkSite } from "../../checker/check.mjs";
import { makeSupplierSite } from "../../scripts/supplier.js";
import { editFile, launchBrowser, startSites } from "../support/sites.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TODAY = new Date().toISOString().slice(0, 10);
const FACTS = {
  ...{ service: "Login codes by text", plan: "All", hosting: "listed", reviewed_on: TODAY },
  basis: { type: "statement" },
  needs: [{ for: "hosting", any_of: [{ host: "cloud.example", name: "Our cloud" }] }],
  answers: { "cloud.example": { answer: "recovers", restart_minutes: 20 } },
};
/** An ordinary website, with a script in its page and a rule that no one may put it in a frame. */
const THEIR_PAGE = `<!doctype html><html lang="en"><title>Old Firm</title><h1>Old Firm</h1>
<script>document.querySelector("h1").textContent += ", since 1998";</script></html>`;
const THEIR_RULES = `/*
  X-Frame-Options: DENY
  Content-Security-Policy: default-src 'self' 'unsafe-inline'; frame-ancestors 'none'
`;
const THEIR_RULES_EDITED = `${THEIR_RULES}/agent-manifest.json
  Access-Control-Allow-Origin: *
/facts.json
  Access-Control-Allow-Origin: *
/.well-known/*
  Access-Control-Allow-Origin: *
`;

/** What the guide's table says to do with each file: { "bridge": "Copy", ... }. So the test follows the guide itself. */
function whatTheGuideSays() {
  const guide = readFileSync(join(ROOT, "kit/README.md"), "utf8");
  const rows = guide.slice(guide.indexOf("### If you already have")).matchAll(/^\| (`.+?) +\| (.+?) +\|$/gm);
  return Object.fromEntries(
    [...rows].flatMap(([, files, todo]) =>
      [...files.matchAll(/`([^`]+?)\/?`/g)].map(([, name]) => [name, todo.match(/^[\w']+( out)?/)?.[0]]),
    ),
  );
}

/** The rules the guide says to add, taken from the kit's own _headers. */
function rulesToAdd() {
  const blocks = readFileSync(join(ROOT, "kit/_headers"), "utf8").split(/\n(?=\/)/);
  const wanted = ["/bridge/*", "/bridge/action-bridge*", "/runtime/sandbox-worker.js"];
  return wanted.map((path) => {
    const block = blocks.find((text) => text.split("\n")[0] === path);
    assert.ok(block, path);
    const lines = block.split("\n").filter((line) => line && !line.startsWith("#"));
    // The one rule of their own that the guide says to take away here.
    return path === "/bridge/*" ? [lines[0], "  ! X-Frame-Options", ...lines.slice(1)] : lines;
  });
}

/** Adds the kit to a website that exists, as the guide's table says. */
function addToTheirSite(folder, { rules = rulesToAdd() } = {}) {
  const built = join(mkdtempSync(join(tmpdir(), "kit-")), "my-site");
  makeSupplierSite({ brand: "Old Firm", facts: FACTS, out: built, today: TODAY });
  const says = whatTheGuideSays();
  rmSync(folder, { recursive: true });
  mkdirSync(join(folder, ".well-known"), { recursive: true });
  writeFileSync(join(folder, "index.html"), THEIR_PAGE);
  writeFileSync(join(folder, "404.html"), "Not here");
  writeFileSync(join(folder, ".well-known/security.txt"), "Contact: mailto:us@old-firm.example");
  for (const name of readdirSync(built)) {
    // "The two files named after your company"
    const todo = says[name] ?? (name.startsWith("old_firm_assistant") ? "Copy" : undefined);
    assert.ok(todo, `the guide doesn't say what to do with ${name}`);
    if (todo === "Copy" || todo === "Add") cpSync(join(built, name), join(folder, name), { recursive: true });
  }
  writeFileSync(join(folder, "_headers"), THEIR_RULES_EDITED + rules.flat().join("\n"));
  rmSync(join(built, ".."), { recursive: true });
}

let sites;
let browser;
before(async () => {
  [sites, browser] = await Promise.all([
    startSites({
      copies: {
        "old-firm": (folder) => addToTheirSite(folder),
        "still-framed": (folder) => {
          const withoutTheirs = rulesToAdd().map((lines) => lines.filter((line) => !line.includes("X-Frame-Options")));
          addToTheirSite(folder, { rules: withoutTheirs });
        },
        "made-up-word": (folder) =>
          editFile(join(folder, "bridge/bridge-actions.js"), (text) => {
            const from = "answerDrill(await readFacts(), question)";
            assert.ok(text.includes(from));
            return text.replace(from, `({ ...${from}, answer: "<b>probably</b>" })`);
          }),
      },
      handlers: { shop: (_, response) => response.writeHead(200).end("A shop") },
    }),
    launchBrowser(),
  ]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

describe("T9.94 the kit works on a website that already exists, added as the guide says", () => {
  test("every answer can be used, and it is the one in the facts", async () => {
    const { problems, checked } = await checkSite(sites.url("old-firm"), { browser, about: ["cloud.example"] });
    assert.deepEqual(problems, []);
    const answer = checked.find(({ failure, lasts_minutes }) => failure === "cloud.example" && lasts_minutes === 240);
    assert.match(answer.says, /4 h 20 min/);
  });

  test("their own page, script, other files and frame rule stay as they were", async (t) => {
    const page = await browser.newPage();
    t.after(() => page.close());
    const response = await page.goto(sites.url("old-firm"));
    assert.equal(await page.innerText("h1"), "Old Firm, since 1998");
    assert.equal(response.headers()["x-frame-options"], "DENY");
    assert.ok(existsSync(join(sites.root, "old-firm/.well-known/security.txt")));
  });

  test("with their frame rule left on the bridge, the checker says what to take away", async () => {
    const { problems } = await checkSite(sites.url("still-framed"), { browser, about: ["cloud.example"] });
    assert.equal(problems.length, 1);
    assert.match(problems[0].fix, /no X-Frame-Options/);
  });
});

describe("T9.95 a supplier checks its site on the format's page, without our code", () => {
  const openCheck = async (t, options = {}) => {
    const context = await browser.newContext(options);
    t.after(() => context.close());
    const page = await context.newPage();
    await page.goto(`${sites.url("fallback")}/format/#check`);
    await page.locator("#site-check button:enabled").waitFor();
    return page;
  };
  const check = async (page, address, about) => {
    await page.fill("#check-site", address);
    await page.fill("#check-about", about);
    await page.press("#check-about", "Enter");
  };
  const ended = (page) => page.locator("#site-check button:enabled").waitFor({ timeout: 40_000 });

  test("nothing is asked before the button, and then a good site has nothing to fix", async (t) => {
    const page = await openCheck(t, { viewport: { width: 390, height: 844 } });
    const asked = [];
    page.on("request", (request) => asked.push(new URL(request.url()).host));
    await page.fill("#check-site", sites.url("old-firm"));
    await page.fill("#check-about", "cloud.example, telecom.example");
    assert.deepEqual(asked, []);
    await page.click("#site-check button");
    await page.locator("#check-status", { hasText: "Every answer can be used." }).waitFor();
    assert.match(await page.innerText("#check-result"), /If cloud\.example fails for 4 h: .*4 h 20 min/);
    assert.match(await page.innerText("#check-result"), /If telecom\.example fails for .*: Doesn't know/);
    const others = asked.filter((host) => ![sites.host("fallback"), sites.host("old-firm")].includes(host));
    assert.deepEqual(others, [], "a company it only named was contacted");
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      0,
    );
  });

  test("a wrong answer gets the same reason and fix as the command gives, as plain text", async (t) => {
    const page = await openCheck(t);
    await check(page, sites.url("made-up-word"), "cloud.example");
    await page.locator("#check-status", { hasText: "1 problem to fix." }).waitFor();
    const { problems } = await checkSite(sites.url("made-up-word"), { browser, about: ["cloud.example"] });
    const shown = await page.innerText("#check-result");
    assert.ok(shown.includes(problems[0].why) && shown.includes(problems[0].fix), shown);
    assert.equal(await page.locator("#check-result b").count(), 0);
  });

  test("an ordinary site is told what is missing", async (t) => {
    const page = await openCheck(t);
    await check(page, sites.url("backup-one").replace("backup-one", "shop"), "cloud.example");
    await ended(page);
    // "shop" has no answers to check, so only the first question is asked.
    assert.match(await page.innerText("#check-status"), /1 problem to fix/);
    assert.match(await page.innerText("#check-result"), /Serve agent-manifest\.json from the root/);
  });

  test("what can't be checked is said at the field, and no site is asked", async (t) => {
    const page = await openCheck(t);
    const asked = [];
    page.on("request", (request) => asked.push(request.url()));
    for (const [address, about, words, field] of [
      ["", "cloud.example", /address/i, "check-site"],
      ["http://plain.example", "cloud.example", /https/, "check-site"],
      ["good.example", "", /at least one company/, "check-about"],
      ["good.example", "cloud.example, nope", /^nope: /, "check-about"],
      ["good.example", "good.example", /other than your own/, "check-about"],
    ]) {
      await check(page, address, about);
      assert.match(await page.innerText("#check-status"), words);
      assert.equal(await page.evaluate(() => document.activeElement.id), field);
    }
    assert.deepEqual(asked, []);
  });

  test("without a connection it says so, and doesn't blame the site", async (t) => {
    const page = await openCheck(t);
    await page.context().setOffline(true);
    await check(page, sites.url("old-firm"), "cloud.example");
    await page.locator("#check-status", { hasText: "no connection" }).waitFor({ timeout: 40_000 });
    assert.equal(await page.innerText("#check-result"), "");
  });
});
