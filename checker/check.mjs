// Asks a company's site what Fallback would ask it, and says which answers can't be used, why, and
// how to put them right.
//   node checker/check.mjs https://supplier.example [cloud.example ...]
//
// Name the companies you have answers about after your own address. The companies your answers say you
// need are asked about too. Exits with 1 when an answer can't be used, and with 2 when it can't check.
//
// An answer comes from code on the company's own page. So this opens that page in a real browser, with
// the same files a visitor's drill uses, and never runs the company's code on your computer directly.

import { readFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { liveHosts } from "../scripts/hosts.js";
import { readAddress } from "../sites/fallback/core/host.js";
import { addressProblem, duration, list } from "../sites/fallback/words.js";
import { howToFix } from "./fixes.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DAY = 24 * 60 * 60 * 1000;
const LATER = 40; // Days. Far enough for a date made from the clock to differ.
const LOCAL = /^[a-z][a-z-]*\.localhost(:\d+)?$/;
/** Where the browser finds each of the page's folders. Anything else is in sites/fallback. */
const FOLDERS = { "/runtime/": "vendor/runtime/", "/vendor/": "vendor/", "/format/": "format/" };
const TYPES = { ".js": "text/javascript", ".json": "application/json" };

const WARNINGS = {
  "contradicts its own list":
    "You list this company as one you can't run without, and say you stay up when it fails. A drill won't believe that. Add the company that takes over to the same any_of, or change the answer.",
  "lists no company":
    "You don't say which companies you need. That is fine for a company that only others need. As someone's supplier, your answer would count as not known.",
  "leaves out companies it needs":
    "You say that your list isn't complete. That is honest, but no drill can end in a good result about you as a supplier. Name the others when you can.",
  "doesn't say where it runs":
    'You don\'t say where you run, so every good result about you carries a warning. Add hosting: "own" or "listed".',
};

/**
 * @param {string} address The company's site.
 * @param {{ about?: string[], browser?: import("playwright").Browser, now?: Date }} [options] `about` are more
 *   companies to ask about, by address.
 * @returns {Promise<{ host: string, checked: any[], problems: { questions: any[], why: string, fix: string }[], warnings: { questions: any[], text: string }[] }>}
 */
export async function checkSite(address, { about = [], browser, now = new Date() } = {}) {
  const host = hostOf(address);
  const live = liveHosts();
  const builtIn = [live["cloud-x"], live["telecom-t"], live["telecom-u"]];
  const failures = [...new Set([...about.map(hostOf), ...builtIn])].filter((failure) => failure !== host);

  const own = browser ?? (await launch());
  const context = await own.newContext();
  try {
    const page = await openAskingPage(context, LOCAL.test(host));
    const today = dayOf(now);
    const checked = await page.evaluate(async (site) => (await import("/ask-all.js")).askAll(site), {
      host,
      failures,
      today,
    });
    const moving = await dateThatMoves(page, host, checked, now);
    const wrong = [...checked, ...(moving ? [moving] : [])].filter(({ problem }) => problem);
    return {
      host,
      checked,
      problems: grouped(wrong, ({ problem }) => problem.detail).map(([why, questions]) => ({
        ...{ questions, why },
        fix: howToFix(questions[0].problem),
      })),
      warnings: Object.entries(WARNINGS)
        .map(([code, text]) => ({ text, questions: checked.filter((one) => one.warnings.includes(code)) }))
        .filter(({ questions }) => questions.length > 0),
    };
  } finally {
    await context.close();
    if (!browser) await own.close();
  }
}

/** Asks one question again with the browser's clock moved on. A date that moved wasn't typed by anyone. */
async function dateThatMoves(page, host, checked, now) {
  const dated = checked.find(({ reviewed_on, problem }) => reviewed_on && !problem);
  if (!dated) return null;
  const later = new Date(now.getTime() + LATER * DAY);
  await page.clock.setFixedTime(later); // For every frame. Timers keep running.
  const { failure, lasts_minutes, reviewed_on } = dated;
  const then = await page.evaluate(async (asked) => (await import("/ask-all.js")).reviewDate(asked), {
    host,
    failure,
    lasts_minutes,
    today: dayOf(later),
  });
  if (then === null || then === reviewed_on) return null;
  const detail = `reviewed_on is ${reviewed_on} today, and ${then} when the clock is moved on by ${LATER} days.`;
  return { ...dated, problem: { missing: "moving date", detail } };
}

/** An empty page with Fallback's own files behind it. Nothing is served from anywhere but this folder. */
async function openAskingPage(context, isLocal) {
  const origin = isLocal ? "http://fallback-checker.localhost" : "https://fallback-checker.example";
  // Chrome lets a page reach sites on this computer only with permission.
  if (isLocal) await context.grantPermissions(["local-network-access"]);
  await context.route(`${origin}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/")
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Checker</title>" });
    if (pathname === "/core/local-hosts.js" && isLocal) {
      // Any local site may use http here, as in a local build. That list isn't known in advance.
      const body = `export const LOCAL_HOSTS = { includes: (host) => ${LOCAL}.test(host) };`;
      return route.fulfill({ contentType: TYPES[".js"], body });
    }
    try {
      return route.fulfill({ contentType: TYPES[extname(pathname)], body: readFileSync(fileFor(pathname)) });
    } catch {
      return route.fulfill({ status: 404 });
    }
  });
  const page = await context.newPage();
  await page.goto(`${origin}/`);
  return page;
}

function fileFor(pathname) {
  if (pathname === "/ask-all.js") return join(ROOT, "checker/ask-all.js");
  const folder = Object.keys(FOLDERS).find((start) => pathname.startsWith(start));
  return folder ? join(ROOT, FOLDERS[folder], pathname.slice(folder.length)) : join(ROOT, "sites/fallback", pathname);
}

/** Playwright's own browser, or one that is already on this computer. */
async function launch() {
  for (const channel of [undefined, "chrome", "msedge"]) {
    try {
      return await chromium.launch(channel ? { channel } : {});
    } catch {
      // Not installed. The next one may be.
    }
  }
  throw new Mistake("The checker needs a browser. Run: npx playwright install chromium");
}

function hostOf(address) {
  const local = address.replace(/^http:\/\//, "").replace(/\/$/, "");
  if (LOCAL.test(local)) return local;
  const { host, problem } = readAddress(address);
  // The checker only reads, and says which address it asked. So a folder needs no question here.
  if (!host) throw new Mistake(`${address}: ${addressProblem(problem)}`);
  return host;
}

const dayOf = (date) => date.toISOString().slice(0, 10);

/** @returns {[string, any[]][]} */
const grouped = (items, keyOf) => Object.entries(Object.groupBy(items, keyOf));

/** Something the person who ran the command can put right. */
class Mistake extends Error {}

/** "If cloud.example fails for 30 min or 4 h", and the same for each other failure. */
function whenAsked(questions) {
  return grouped(questions, ({ failure }) => failure)
    .map(([failure, asked]) => {
      const lengths = [...new Set(asked.map(({ lasts_minutes }) => duration(lasts_minutes)))];
      return `If ${failure} fails for ${list(lengths)}`;
    })
    .join("\n   ");
}

function report({ host, checked, problems, warnings }) {
  const isSilent = ["no format", "no answer"].includes(checked[0].problem?.missing);
  const lines = isSilent ? [] : [`What ${host} says:`];
  if (!isSilent) {
    for (const [, asked] of grouped(checked, ({ failure, says }) => `${failure} ${says}`)) {
      lines.push(`   ${whenAsked(asked)}: ${asked[0].says}`);
    }
  }
  const blocks = [
    ...problems.map(({ questions, why, fix }) => [
      "PROBLEM",
      isSilent ? "" : whenAsked(questions),
      `Why: ${why}`,
      `Fix: ${fix}`,
    ]),
    ...warnings.map(({ questions, text }) => ["WARNING", whenAsked(questions), text]),
  ];
  for (const [title, ...rest] of blocks) lines.push("", title, ...rest.filter(Boolean).map((line) => `   ${line}`));
  if (!isSilent && checked.every(({ says }) => says === "Doesn't know")) {
    lines.push(
      "",
      "It doesn't know about any of these companies. Name one you have an answer about after the address.",
    );
  }
  const count = problems.length;
  lines.push("", count === 0 ? "Every answer can be used." : `${count} problem${count === 1 ? "" : "s"} to fix.`);
  return lines.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [address, ...about] = process.argv.slice(2);
  try {
    if (!address) throw new Mistake("Use: node checker/check.mjs https://supplier.example [cloud.example ...]");
    const result = await checkSite(address, { about });
    console.log(report(result));
    process.exitCode = result.problems.length > 0 ? 1 : 0;
  } catch (error) {
    console.error(error instanceof Mistake ? error.message : error);
    process.exitCode = 2;
  }
}
