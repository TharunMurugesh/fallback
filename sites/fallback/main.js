import { Assistant } from "./assistant.js";
import { challengeFacts, whoToChallenge } from "./challenge-facts.js";
import { ChallengePanel } from "./challenge-view.js";
import { Challenges, doubtsAbout } from "./challenges.js";
import { FAILURES, SUPPLIERS } from "./choices.js";
import { CLOUD_X, COMPANIES } from "./companies.js";
import { Drill } from "./drill.js";
import { firstDrill, LENGTHS } from "./first-drill.js";
import { Keeping } from "./keeping.js";
import "./own-fetch.js";
import { setResult } from "./result-store.js";
import { Shell } from "./shell.js";
import { View } from "./view.js";
import { proposalText } from "./words.js";

const names = Object.fromEntries([CLOUD_X, ...COMPANIES].map(({ host, name }) => [host, name]));

const shell = new Shell(document);
const keeping = new Keeping(
  () => sessionStorage,
  () => localStorage,
);
let recording = /** @type {import("./recording.js").Recording | null} */ (null);
let ownKey = /** @type {typeof import("./own-key.js") | null} */ (null);
const challenges = new Challenges({ onChange: showChallenges });
const assistant = new Assistant(document, { challenges, onChange: () => panel.show(drill.state) });
const panel = new ChallengePanel({ challenges, assistant, playRecording: () => recording?.play() });
let asking = /** @type {Promise<typeof import("./ask.js")> | null} */ (null);
const loadAsk = () => {
  asking ??= import("./ask.js").catch((error) => {
    asking = null;
    throw error;
  });
  return asking;
};
const drill = new Drill({
  ask: async (...request) => (await loadAsk()).ask(...request),
  setup: firstDrill({ CLOUD_X, COMPANIES }),
  names,
  asksWhatFails: true,
  today: () => new Date().toISOString().slice(0, 10),
  newId: () => crypto.randomUUID(),
  onChange: showDrill,
});
const view = new View(document, drill, {
  failures: FAILURES,
  suppliers: SUPPLIERS,
  panel: panel.element,
  doubtsAbout: (number) => doubtsAbout(challenges.state.entries, number),
  entriesAbout: (number) => challenges.state.entries.filter((entry) => entry.number === number),
  readList: (...request) => assistant.readList(...request),
  keeping: { isOn: () => keeping.isOn, choose: (isOn) => keeping.choose(isOn, work()) },
  startAgain() {
    keeping.forget();
    assistant.stop();
    challenges.clear();
    drill.reset();
    if (ownKey?.hasOwnKey()) ownKey.deleteOwnKey();
  },
  hasOwnKey: () => ownKey?.hasOwnKey() ?? false,
});
let suggestion = null;
view.show(drill.state);
shell.show(drill.state, challenges.state);
bringBack();

window.addEventListener("hashchange", () => view.showKeeping());
window.addEventListener("pagehide", keep);
if (document.readyState === "complete") loadTheRest();
else window.addEventListener("load", loadTheRest, { once: true });

function showDrill(state) {
  const { running } = challenges.state;
  if (running && (state.phase !== "done" || state.finished.number !== running.number)) assistant.stop();
  panel.show(state);
  view.show(state);
  suggestion?.show(state);
  afterAnyChange();
}

async function loadSuggestions() {
  try {
    const [{ SuggestionCard }, { onSuggestion }, { busy, notOffered, readProposal, refused, shown }] =
      await Promise.all([import("./suggestion-view.js"), import("./suggestions.js"), import("./proposal.js")]);
    suggestion = new SuggestionCard(document, {
      nameOf,
      accept() {
        shell.open("stage");
        drill.acceptProposal();
      },
      decline: () => drill.declineProposal(),
    });
    onSuggestion((request) => {
      if (drill.isBusy || challenges.state.running) return busy();
      const read = readProposal(request, { failures: FAILURES, suppliers: SUPPLIERS, lengths: LENGTHS });
      if ("unknown" in read) return notOffered(read);
      const problem = drill.propose(read.change, read.asked);
      return problem ? refused(problem) : shown(proposalText(drill.state.proposal, drill.state.setup, nameOf).drill);
    });
  } catch (error) {
    console.error(error);
  }
}

function nameOf(setup, field) {
  return field === "failure" ? setup.failure_name : (names[setup[field]] ?? setup[field]);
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

function tellAgents() {
  const { phase, finished } = drill.state;
  if (phase !== "done") return setResult(null);
  const { running, note, entries } = challenges.state;
  const companies = running && whoToChallenge(finished, running.supplier);
  const noted = { ...finished, userNote: note };
  setResult(challengeFacts(noted, companies, Boolean(running), doubtsAbout(entries, finished.number)));
}

function work() {
  const { finished, earlier, known } = drill.state;
  const { note, alsoAsk, entries } = challenges.state;
  return { finished, earlier, known, note, alsoAsk, entries };
}

function keep() {
  keeping.keep(work());
}

async function bringBack() {
  try {
    const saved = await keeping.bringBack(async (...kept) => (await loadAsk()).recheck(...kept));
    if (!saved || drill.state.phase !== "setup") return;
    challenges.restore(saved);
    drill.restore(saved);
  } catch (error) {
    console.error(error);
  } finally {
    keep();
  }
}

for (const button of document.querySelectorAll("[data-register]")) {
  button.addEventListener("click", async () => (await import("./register-view.js")).openRegister());
}

document.addEventListener("click", async (event) => {
  if (!(event.target instanceof Element && event.target.closest("[data-lists]"))) return;
  const { openTwoLists } = await import("./two-lists-view.js");
  openTwoLists((...request) => assistant.readList(...request));
});

function loadTheRest() {
  loadAsk().catch(console.error);
  document.fonts.load('1em "Kerf Mono"').catch(console.error);
  import("./reading-view.js").catch(console.error);
  import("./own-key.js")
    .then((loaded) => {
      ownKey = loaded;
      view.showKeeping();
    })
    .catch(console.error);
  startAssistant();
}

async function startAssistant() {
  const address = location.hash;
  const [hasRecording] = await Promise.all([loadRecording(), assistant.load(), loadSuggestions()]);
  if (location.hash !== address) shell.followAddress();
  panel.hasRecording = hasRecording;
  panel.show(drill.state);
}

/** @returns {Promise<boolean>} */
async function loadRecording() {
  try {
    const { Recording } = await import("./recording.js");
    recording = new Recording(document);
    return await recording.load();
  } catch (error) {
    console.error(error);
    return false;
  }
}
