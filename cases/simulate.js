// Runs the random studies on several CPU cores and adds up the counts.
//   node cases/simulate.js            every study, about 1 minute or less
//   node cases/simulate.js truth      one study

import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { circleStudy, conditionStudy, silenceStudy, truthStudy } from "./studies.js";

const STUDIES = { circleStudy, conditionStudy, silenceStudy, truthStudy };
const THIS_FILE = fileURLToPath(import.meta.url);
const MAX_WORKERS = 8; // Leaves the rest of the computer usable.

const PLANS = {
  truth: [{ study: "truthStudy", drills: 390_000 }],
  mistaken: [{ study: "truthStudy", drills: 90_000, options: { hopefulShare: 0.3 } }],
  conditions: [0.5, 1].map((silentShare) => ({ study: "conditionStudy", drills: 80_000, options: { silentShare } })),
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

async function main(names) {
  const unknown = names.filter((name) => !Object.hasOwn(PLANS, name));
  if (unknown.length > 0) {
    throw new Error(`No study called ${unknown.join(", ")}. Choose from ${Object.keys(PLANS).join(", ")}`);
  }
  for (const name of names.length > 0 ? names : Object.keys(PLANS)) {
    for (const plan of PLANS[name]) {
      const totals = await runStudy(plan);
      console.log(name, JSON.stringify(plan.options ?? {}), totals);
    }
  }
}

if (!isMainThread) {
  parentPort.postMessage(STUDIES[workerData.study](workerData.options));
} else if (process.argv[1] === THIS_FILE) {
  await main(process.argv.slice(2));
}
