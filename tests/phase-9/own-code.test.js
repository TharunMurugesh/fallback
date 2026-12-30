// A supplier that never saw our kit. One was written from the published guide alone, and one is made of
// exactly the files that the guide prints. So the guide can't fall behind the page unnoticed (T9.59, QR-56).

import assert from "node:assert/strict";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkSite } from "../../checker/check.mjs";
import { headline, openPage, runDrill } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const repo = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const HEADERS = "/agent-manifest.json\n  Access-Control-Allow-Origin: *\n";

/** An empty site with the challenge's runtime, and nothing of ours. */
function start(folder) {
  rmSync(folder, { recursive: true });
  cpSync(repo("vendor/runtime"), join(folder, "runtime"), { recursive: true });
}
const fromTheGuide = (folder) => {
  start(folder);
  cpSync(repo("tests/fixtures/from-the-guide"), folder, { recursive: true });
};

describe("T9.59 a supplier without our kit answers a drill", () => {
  let browser;
  let sites;
  before(async () => {
    const printed = (folder) => {
      start(folder);
      writeFileSync(join(folder, "_headers"), HEADERS);
    };
    [sites, browser] = await Promise.all([
      startSites({ copies: { harrowgate: fromTheGuide, printed } }),
      launchBrowser(),
    ]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });

  test("the site that was written from the guide alone can be used, and gets a verdict", async (t) => {
    const about = ["cloud-x.example", "postline.example", "paylane.example"];
    const { checked, problems, warnings } = await checkSite(sites.url("harrowgate"), { about, browser });
    assert.deepEqual([problems, warnings], [[], []]);
    const says = (failure) => checked.find((one) => one.failure === failure && one.lasts_minutes === 240).says;
    assert.deepEqual([...about, "farrowmail.example"].map(says), [
      "Back after 4 h 20 min",
      "Keeps working",
      "Won't say",
      "Keeps working",
    ]);

    const page = await openPage(browser, sites.url("fallback"));
    t.after(() => page.context().close());
    await page.selectOption("[name=backup]", { label: "Another supplier…" });
    await page.fill("#backup-address", sites.url("harrowgate"));
    await page.press("#backup-address", "Enter");
    await runDrill(page);
    assert.equal(await headline(page), "Goes down too if Cloud X fails");
  });

  test("the files that the guide prints are a whole site, with nothing left out", async (t) => {
    const guide = await browser.newPage();
    t.after(() => guide.close());
    await guide.goto(`${sites.url("fallback")}/format/`);
    const files = await guide
      .locator("pre[data-file]")
      .evaluateAll((all) => all.map((one) => [one.dataset.file, one.textContent]));
    assert.equal(files.length, 4);
    for (const [file, text] of files) {
      const path = join(sites.root, "printed", file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    }

    const { checked, problems, warnings } = await checkSite(sites.url("printed"), {
      about: ["cloud.example"],
      browser,
    });
    assert.deepEqual([problems, warnings], [[], []]);
    const asked = checked.filter(({ failure }) => failure === "cloud.example").map(({ says }) => says);
    assert.deepEqual(asked, ["Back after 50 min", "Back after 4 h 20 min", "Back after 24 h 20 min"]);
  });
});
