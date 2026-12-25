// Starts the page: the drill first, and the assistant once the page is usable.

import { ask } from "./ask.js";
import { challengeFacts } from "./challenge-facts.js";
import { CLOUD_X, COMPANIES } from "./companies.js";
import { Drill } from "./drill.js";
import { setResult } from "./result-store.js";
import { Shell } from "./shell.js";
import { View } from "./view.js";

const suppliers = COMPANIES.slice(0, 3);
const failures = [CLOUD_X, ...COMPANIES.slice(3)];
const [main, backup] = suppliers;

const shell = new Shell(document);
const drill = new Drill({
  ask,
  // The ready-made drill (FR-01).
  setup: { failure: CLOUD_X.host, lasts_minutes: 240, accept_minutes: 60, main: main.host, backup: backup.host },
  names: Object.fromEntries([CLOUD_X, ...COMPANIES].map(({ host, name }) => [host, name])),
  today: () => new Date().toISOString().slice(0, 10),
  newId: () => crypto.randomUUID(),
  onChange(state) {
    view.show(state);
    shell.show(state);
    setResult(state.phase === "done" ? challengeFacts(state.finished, null, false) : null);
  },
});
const view = new View(document, drill, { failures, suppliers });
view.show(drill.state);

if (document.readyState === "complete") startAssistant();
else window.addEventListener("load", startAssistant, { once: true });

/** The runtime is large and drills don't need it, so a failure here leaves the rest working (QR-03). */
async function startAssistant() {
  const status = document.querySelector("#assistant-status");
  try {
    const { boot } = await import("./runtime/index.js");
    await boot("#assistant");
    status.remove();
  } catch (error) {
    console.error(error);
    status.textContent = "The assistant couldn't load. Drills work without it.";
  }
}
