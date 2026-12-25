// Starts the page and connects its parts: the drill, its challenges, and the assistant, which loads
// once the page is usable. This is the only file that knows all of them.

import { ask, recheck } from "./ask.js";
import { Assistant } from "./assistant.js";
import { challengeFacts, whoToChallenge } from "./challenge-facts.js";
import { ChallengePanel } from "./challenge-view.js";
import { Challenges, doubtsAbout } from "./challenges.js";
import { CLOUD_X, COMPANIES } from "./companies.js";
import { Drill } from "./drill.js";
import { Recording } from "./recording.js";
import { setResult } from "./result-store.js";
import { load, save } from "./saved.js";
import { Shell } from "./shell.js";
import { View } from "./view.js";

const suppliers = COMPANIES.slice(0, 3);
const failures = [CLOUD_X, ...COMPANIES.slice(3)];
const [main, backup] = suppliers;

const shell = new Shell(document);
const recording = new Recording(document);
const challenges = new Challenges({ onChange: showChallenges });
const assistant = new Assistant(document, { challenges, onChange: () => panel.show(drill.state) });
const panel = new ChallengePanel({ challenges, assistant, playRecording: () => recording.play() });
const drill = new Drill({
  ask,
  // The ready-made drill (FR-01).
  setup: {
    failure: CLOUD_X.host,
    failure_name: CLOUD_X.name,
    lasts_minutes: 240,
    accept_minutes: 60,
    main: main.host,
    backup: backup.host,
  },
  names: Object.fromEntries([CLOUD_X, ...COMPANIES].map(({ host, name }) => [host, name])),
  today: () => new Date().toISOString().slice(0, 10),
  newId: () => crypto.randomUUID(),
  onChange: showDrill,
});
const view = new View(document, drill, {
  failures,
  suppliers,
  panel: panel.element,
  doubtsAbout: (number) => doubtsAbout(challenges.state.entries, number),
  startAgain() {
    challenges.clear();
    drill.reset();
  },
});
view.show(drill.state);
bringBack();

window.addEventListener("pagehide", keep); // For a note typed since the last change.
if (document.readyState === "complete") startAssistant();
else window.addEventListener("load", startAssistant, { once: true });

function showDrill(state) {
  // A challenge is about the verdict it started from. Another drill ends it, and so does a new reading.
  const { running } = challenges.state;
  if (running && (state.phase !== "done" || state.finished.number !== running.number)) assistant.stop();
  panel.show(state);
  view.show(state);
  afterAnyChange();
}

function showChallenges() {
  panel.show(drill.state);
  view.showDoubts();
  afterAnyChange();
}

function afterAnyChange() {
  shell.show(drill.state, challenges.state);
  tellAgents();
  keep();
}

/** The one place that says what our agents may read. The page decides whether a challenge is running. */
function tellAgents() {
  const { phase, finished } = drill.state;
  if (phase !== "done") return setResult(null);
  const { running, note, entries } = challenges.state;
  const companies = running && whoToChallenge(finished, running.supplier);
  const noted = { ...finished, userNote: note };
  setResult(challengeFacts(noted, companies, Boolean(running), doubtsAbout(entries, finished.number)));
}

function keep() {
  const { finished, earlier } = drill.state;
  const { note, entries } = challenges.state;
  save(sessionStorage, { finished, earlier, note, entries });
}

/** After a sign-in or a saved key, the page loads again with the same drill (FR-42). */
async function bringBack() {
  try {
    const saved = await load(sessionStorage, recheck);
    if (!saved || drill.state.phase !== "setup") return;
    challenges.restore(saved);
    drill.restore(saved);
  } catch (error) {
    console.error(error); // The page then starts afresh.
  }
}

async function startAssistant() {
  const address = location.hash;
  const [hasRecording] = await Promise.all([recording.load(), assistant.load()]);
  if (location.hash !== address) shell.followAddress(); // A sign-in has just finished.
  panel.hasRecording = hasRecording;
  panel.show(drill.state);
}
