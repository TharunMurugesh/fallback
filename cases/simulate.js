// Runs the random studies on several CPU cores and adds up the counts.
//   node cases/simulate.js            every study, about 1 minute or less
//   node cases/simulate.js truth      one study

import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { circleStudy, conditionStudy, referenceStudy, silenceStudy, truthStudy } from "./studies.js";

const STUDIES = { circleStudy, conditionStudy, referenceStudy, silenceStudy, truthStudy };
const THIS_FILE = fileURLToPath(import.meta.url);
const MAX_WORKERS = 8; // Leaves the rest of the computer usable.

/** The worlds in which our error rates stand beside those of the reference (QR-01). */
export const REFERENCE_WORLDS = {
  "Everyone tells the truth": {},
  "Three answers in ten are too hopeful": { hopefulShare: 0.3 },
  "Three companies in ten with a longer list forget one on it": { forgetfulShare: 0.3 },
  Both: { hopefulShare: 0.3, forgetfulShare: 0.3 },
  "Each company knows only its own list": { isShortSighted: true },
};

const PLANS = {
  truth: [{ study: "truthStudy", drills: 390_000 }],
  mistaken: [{ study: "truthStudy", drills: 90_000, options: { hopefulShare: 0.3 } }],
  conditions: [0.5, 1].map((silentShare) => ({ study: "conditionStudy", drills: 80_000, options: { silentShare } })),
  reference: Object.values(REFERENCE_WORLDS).map((options) => ({ study: "referenceStudy", drills: 80_000, options })),
  circles: [{ study: "circleStudy", drills: 50_000 }],
  silence: [
    { silentSuppliers: true, silentShare: 1 },
    { silentSuppliers: false, silentShare: 1 },
    { silentSuppliers: false, silentShare: 0.5 },
  ].flatMap((who) =>
    [0, 0.5, 1].map((knownShare) => ({ study: "silenceStudy", drills: 18_000, options: { ...who, knownShare } })),
  ),
};

/** Runs one study split into parts with seeds 1, 2, 3 and so on, and adds up the counts. */
export async function runStudy({ study, drills, options = {} }) {
  const parts = Math.min(MAX_WORKERS, availableParallelism());
  const jobs = Array.from({ length: parts }, (_, part) => ({
    study,
    options: { ...options, seed: part + 1, drills: Math.ceil(drills / parts) },
  }));
  const results = await Promise.all(jobs.map(runInWorker));
  return addUp(results);
}

function runInWorker(job) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(THIS_FILE, { workerData: job });
    worker.once("message", resolve);
    worker.once("error", reject);
  });
}

function addUp(results) {
  const totals = {};
  for (const [name, count] of results.flatMap(Object.entries)) totals[name] = (totals[name] ?? 0) + count;
  return totals;
}

/** Our numbers beside the reference's, as shares of the drills or of the verdicts they are about. */
export function sideBySide(totals) {
  const percent = (part, whole) => (whole ? Math.round((1000 * (part ?? 0)) / whole) / 10 : 0);
  const about = (who) => ({
    "wrong holds, % of its holds": percent(totals[`${who} wrong holds`], totals[`${who} holds`]),
    "wrong not needed, % of those": percent(totals[`${who} wrong not_needed`], totals[`${who} not_needed`]),
    "holds, % of drills": percent(totals[`${who} holds`], totals.drills),
    "not known, % of drills": percent(totals[`${who} not_known`], totals.drills),
  });
  return { Fallback: about("ours"), "believes the suppliers": about("reference") };
}

async function main(names) {
  const unknown = names.filter((name) => !Object.hasOwn(PLANS, name));
  if (unknown.length > 0) {
    throw new Error(`No study called ${unknown.join(", ")}. Choose from ${Object.keys(PLANS).join(", ")}`);
  }
  for (const name of names.length > 0 ? names : Object.keys(PLANS)) {
    for (const plan of PLANS[name]) {
      const totals = await runStudy(plan);
      if (plan.study === "referenceStudy") {
        console.log(name, JSON.stringify(plan.options));
        console.table(sideBySide(totals));
        continue;
      }
      console.log(name, JSON.stringify(plan.options ?? {}), totals);
    }
  }
}

if (!isMainThread) {
  parentPort.postMessage(STUDIES[workerData.study](workerData.options));
} else if (process.argv[1] === THIS_FILE) {
  await main(process.argv.slice(2));
}
