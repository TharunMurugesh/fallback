// Runs real challenges on the page, just as a visitor would, and prints what was said.
//   npm run live                                 two challenges on the live site
//   npm run live -- --runs 3 --note "Our busiest time is Saturday night"
//   npm run record                               one challenge, kept as the recording (FR-66)
//
// It uses the real model. A challenge takes 85 to 145 units, and a visitor gets 1,500 a day, so more than
// ten need a deploy with --trial.

import { deepStrictEqual } from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { approveEveryCard, headline, openPage, runSecondBackup, saved } from "../tests/support/page.js";
import { launchBrowser } from "../tests/support/sites.js";
import { publishedFacts } from "./build.js";
import { fillHosts, liveHosts } from "./hosts.js";
import { recordingFrom } from "./recording.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
/** Only asking finds the answer to this one (FR-101). It asks one company. */
const NOTE = "We must be switched on within an hour";
/** The recording has to show both companies, so it needs an amount too. */
export const NOTE_TO_RECORD = `${NOTE}, and we send 25,000 codes an hour`;
const LONGEST = 120_000; // A challenge may take 90 seconds, and cards don't count.

/**
 * One visitor: the drill with the second backup, a note, and every card approved.
 * @param {import("playwright").Browser} browser
 * @param {{ url: string, hosts: Record<string, string>, note?: string }} options
 */
export async function runChallenge(browser, { url, hosts, note = NOTE }) {
  const page = await openPage(browser, url);
  const units = unitsUsed(page);
  try {
    page.setDefaultTimeout(LONGEST);
    await runSecondBackup(page, { host: (site) => hosts[site] }, { alsoAsk: true });
    await page.fill("#note", note);
    const start = Date.now();
    await approveEveryCard(page);
    const seconds = Math.round((Date.now() - start) / 1000);
    const problem = await page.locator("#challenge-problem").allTextContents();
    return {
      note,
      seconds,
      units: units(),
      headline: await headline(page),
      problem: problem.join(),
      kept: await saved(page),
    };
  } finally {
    await page.context().close();
  }
}

/**
 * Counts what this page's model calls cost, from the replies themselves.
 * @param {import("playwright").Page} page
 * @returns {() => number} The units so far.
 */
export function unitsUsed(page) {
  let units = 0;
  page.on("response", async (response) => {
    if (!response.url().endsWith("/chat/completions")) return;
    const text = await response.text().catch(() => "");
    // Each piece of a reply has its own count, and the last one has the total.
    units += Number([...text.matchAll(/"neurons":([\d.]+)/g)].at(-1)?.[1] ?? 0);
  });
  return () => units;
}

/** The recording must show what the companies say today, so their live facts must be the repo's. */
export async function checkLiveFacts(hosts, sites) {
  for (const site of sites) {
    const response = await fetch(`https://${hosts[site]}/facts.json`, { cache: "no-store" });
    const ours = JSON.parse(fillHosts(readFileSync(join(ROOT, "sites", site, "facts.json"), "utf8"), hosts));
    deepStrictEqual(
      await response.json(),
      publishedFacts(ours),
      `${site}'s live facts aren't the ones in this repo. Deploy first.`,
    );
  }
}

function print({ note, seconds, units, headline: verdict, problem, kept }, run) {
  const challenge = kept.entries[0];
  const calls = challenge ? `${challenge.modelCalls} calls, ${units.toFixed(1)} units, ${challenge.model}` : "";
  console.log(`\nRun ${run} | "${note}" | ${verdict} | ${seconds} s | ${calls}${problem ? ` | ${problem}` : ""}`);
  if (!challenge) return;
  for (const { host, question, reply } of challenge.replies) console.log(`  ${host}: ${question}\n    ${reply}`);
  for (const { host, question, why } of challenge.notAsked)
    console.log(`  ${host}: not asked, ${why}\n    ${question}`);
  for (const { text, status, by, quote } of challenge.needs)
    console.log(`  Need "${text}": ${status}, ${by}: ${quote}`);
  if (challenge.stopped) console.log(`  Stopped: ${challenge.stopped} ${challenge.error?.message ?? ""}`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      runs: { type: "string", default: "2" },
      note: { type: "string" },
      out: { type: "string" },
      record: { type: "boolean", default: false },
    },
  });
  const hosts = liveHosts();
  const note = values.note ?? (values.record ? NOTE_TO_RECORD : NOTE);
  const visit = { url: `https://${hosts.fallback}`, hosts, note };
  const browser = await launchBrowser();
  try {
    const runs = values.record ? 1 : Number(values.runs);
    // Five seconds apart, because the free model takes a limited number of calls at once.
    const each = Array.from({ length: runs }, async (_, i) => {
      await new Promise((resolve) => setTimeout(resolve, i * 5000));
      return runChallenge(browser, visit).catch((error) => ({ note, failed: String(error) }));
    });
    const results = await Promise.all(each);
    results.forEach((result, i) => {
      if (result.failed) console.log(`\nRun ${i + 1} | "${result.note}" | FAILED: ${result.failed}`);
      else print(result, i + 1);
    });
    if (values.out) writeFileSync(values.out, `${JSON.stringify(results, null, 2)}\n`);
    if (results.some(({ failed }) => failed)) process.exitCode = 1;
    else if (values.record) await keep(results[0].kept, hosts);
  } finally {
    await browser.close();
  }
}

async function keep(kept, hosts) {
  const recording = recordingFrom(kept, hosts, ROOT);
  await checkLiveFacts(hosts, Object.keys(recording.facts));
  const path = join(ROOT, "recordings/challenge.json");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(recording, null, 2)}\n`);
  console.log(`\nKept as ${path}. Read it, and record again if it isn't good. Never edit it.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
