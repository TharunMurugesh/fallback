import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { getPlatformProxy } from "wrangler";
import { buildSupplier } from "../scripts/build.js";
import { unitsUsed } from "../scripts/live.js";
import { MODELS } from "../scripts/local-proxy.js";
import { scriptedModel } from "../scripts/scripted-model.js";
import { approveEveryCard, newest, openPage, runDrill } from "../tests/support/page.js";
import { editFile, launchBrowser, startSites } from "../tests/support/sites.js";
import { reader, straight } from "./designs.js";
import { DESIGNS, readCases } from "./score.js";
import { computerModel, googleModel } from "./test-model.js";

const FOLDER = fileURLToPath(new URL("./", import.meta.url));
const AT_ONCE = 2;
const LONGEST = 120_000;
const SLOW = { atOnce: 1, limit: 540_000, longest: 600_000 };
const CLOUD_X = "cloud-x.example";

const letters = (number) => [...String(number)].map((digit) => "abcdefghij"[Number(digit)]).join("");
const siteOf = (index, id) => `${letters(index)}-${id.replace(/\d+/, letters)}`;

function copiesFor(cases) {
  const copies = {};
  cases.forEach(({ supplier, behind }, index) => {
    const add = (company, needs) => {
      copies[siteOf(index, company.id)] = (folder, host) =>
        buildSupplier(folder, {
          ...{ id: company.id, brand: company.name, model: MODELS.default },
          facts: {
            ...{ service: company.service, plan: "All", hosting: "own", basis: { type: "statement" } },
            reviewed_on: "2026-12-01",
            ...(needs && {
              needs: needs.map((one) => ({
                for: one.for,
                any_of: [{ host: host(siteOf(index, one.id)), name: one.name }],
              })),
            }),
            ...{
              answers: { [CLOUD_X]: { answer: "works" } },
              agent_facts: company.facts,
              on_request: company.on_request ?? [],
            },
          },
        });
    };
    add(supplier, behind);
    for (const company of behind) add(company, null);
  });
  return copies;
}

async function playOnPage(browser, sites, index, { note, supplier, behind }, longest) {
  const page = await openPage(browser, sites.url("fallback"));
  const units = unitsUsed(page);
  try {
    page.setDefaultTimeout(longest);
    await page.selectOption("[name=backup]", { label: "Another supplier…" });
    await page.fill("#backup-address", sites.url(siteOf(index, supplier.id)));
    await runDrill(page);
    await page.locator("#start-challenge:enabled").waitFor();
    await page.uncheck("#also-ask");
    await page.fill("#note", note);
    const start = Date.now();
    await approveEveryCard(page);
    const seconds = Math.round((Date.now() - start) / 1000);
    const entry = await newest(page);
    if (!entry) throw new Error(`Nobody was asked. ${await page.locator("#challenge-problem").allTextContents()}`);
    const ids = new Map([supplier, ...behind].map(({ id }) => [sites.host(siteOf(index, id)), id]));
    const idOf = (host) => (host ? (ids.get(host) ?? host) : null);
    return {
      calls: entry.replies.map(({ host, question, reply }) => ({ to: idOf(host), question, reply })),
      not_asked: entry.notAsked.map(({ host, question, why }) => ({ to: idOf(host), question, why })),
      needs: entry.needs.map((need) => ({ ...need, by: idOf(need.by) })),
      ...{ model: entry.model, model_calls: entry.modelCalls },
      ...{ units: units(), seconds, stopped: entry.stopped ?? null },
    };
  } finally {
    await page.context().close();
  }
}

async function playSimply(design, ai, trial) {
  const start = Date.now();
  const run = await { reader, straight }[design](ai, trial);
  const seconds = Math.round((Date.now() - start) / 1000);
  const stopped = run.needs.length === 0 ? "its answer had no list" : null;
  return { ...run, model: MODELS.default, model_calls: run.calls.length + 1, seconds, stopped };
}

export const isRefused = ({ stopped }) =>
  stopped === "allowance" || /\b(?:3036|4006): |daily free allocation|free AI/i.test(stopped ?? "");

/** @returns {Promise<object[]>} */
export async function playCases(cases, design, ai, times = 1, isSlow = false, kept = []) {
  const isOurs = design === "agents";
  const changes = isSlow ? { fallback: allowMoreTime } : {};
  const timeToStart = isSlow ? SLOW.limit : undefined;
  const sites = isOurs
    ? await startSites({ ai, copies: copiesFor(cases), changes, unitsPerVisitor: 1_000_000, timeToStart })
    : null;
  const browser = isOurs ? await launchBrowser() : null;
  const isKept = ({ trial, time }) => kept.some((run) => run.case === trial.id && run.time === time + 1);
  const jobs = Array.from({ length: times }, (_, time) => cases.map((trial, index) => ({ trial, index, time })))
    .flat()
    .filter((job) => !isKept(job));
  const runs = [...kept];
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { trial, index, time } = job;
      const played = isOurs
        ? playOnPage(browser, sites, index, trial, isSlow ? SLOW.longest : LONGEST)
        : playSimply(design, ai, trial);
      const run = await played.catch((error) => ({
        ...{ calls: [], needs: [], units: 0, seconds: 0 },
        stopped: `failed: ${String(error).split("\n")[0]}`,
      }));
      if (isRefused(run)) jobs.length = 0;
      runs.push({ case: trial.id, time: time + 1, date: new Date().toISOString(), note: trial.note, ...run });
    }
  };
  try {
    await Promise.all(Array.from({ length: isSlow ? SLOW.atOnce : AT_ONCE }, work));
  } finally {
    await browser?.close();
    await sites?.close();
  }
  return runs.sort((a, b) => a.time - b.time || a.case.localeCompare(b.case));
}

function allowMoreTime(folder) {
  for (const [file, limit] of Object.entries({
    "guard.js": "TIME_LIMIT_MS = ",
    "runtime/engine.js": "Date.now() + ",
  })) {
    editFile(join(folder, file), (text) => {
      if (text.split(`${limit}90_000`).length !== 2) throw new Error(`The time limit wasn't found in ${file}`);
      return text.replace(`${limit}90_000`, `${limit}${SLOW.limit}`);
    });
  }
}

const always = (model, ai) => ({ run: (_, input) => ai.run(model, input) });

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      only: { type: "string" },
      times: { type: "string", default: "1" },
      scripted: { type: "boolean", default: false },
      second: { type: "boolean", default: false },
      rest: { type: "boolean", default: false },
      at: { type: "string" },
    },
  });
  const [set, design] = positionals;
  if (!set || !Object.hasOwn(DESIGNS, design)) throw new Error(`Use: node trials/run.js <set> ${Object.keys(DESIGNS)}`);
  const only = values.only?.split(",");
  const cases = readCases(set).filter(({ id }) => !only || only.includes(id));
  const testModels = {
    google: () => googleModel({ key: process.env.GEMINI_API_KEY }),
    computer: () => computerModel(),
  };
  if (values.at && !Object.hasOwn(testModels, values.at)) throw new Error("Use --at google or --at computer");
  if (values.at && values.second) throw new Error("A test model stands in for the first model only");
  const testModel = values.at ? testModels[values.at]() : null;
  const kind = values.at ? `-${values.at}` : values.second ? "-second" : "";
  const path = join(FOLDER, set, "runs", `${design}${kind}${only ? "-part" : ""}.json`);
  const saved = values.rest && existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : [];
  const kept = saved.filter((run) => !isRefused(run));
  const local = testModel ?? (values.scripted ? scriptedModel() : null);
  const cloud = local
    ? { env: { AI: local }, dispose: async () => {} }
    : await getPlatformProxy({ configPath: join(FOLDER, "../proxy/wrangler.jsonc"), persist: false });
  try {
    const ai = values.second ? always(MODELS.standIn, cloud.env.AI) : cloud.env.AI;
    const runs = await playCases(cases, design, ai, Number(values.times), Boolean(testModel), kept);
    if (testModel) for (const run of runs) run.model = testModel.name;
    const stopped = runs.filter((run) => run.stopped).length;
    const units = runs.reduce((total, run) => total + run.units, 0);
    console.log(`${design}: ${runs.length} runs, ${stopped} stopped, ${units.toFixed(0)} units`);
    if (runs.some(isRefused)) console.log("The free units ran out. Play what is left with --rest");
    if (testModel) console.log(`${testModel.counts.calls} calls, and it was busy ${testModel.counts.busy} times`);
    if (values.scripted) return;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(runs, null, 2)}\n`);
  } finally {
    await cloud.dispose();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
