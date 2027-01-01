// Starts the page and connects its parts: the drill, its challenges, and the assistant, which loads
// once the page is usable. This is the only file that knows all of them.

import { Assistant } from "./assistant.js";
import { challengeFacts, whoToChallenge } from "./challenge-facts.js";
import { ChallengePanel } from "./challenge-view.js";
import { Challenges, doubtsAbout } from "./challenges.js";
import { FAILURES, SUPPLIERS } from "./choices.js";
import { CLOUD_X, COMPANIES } from "./companies.js";
import { Drill } from "./drill.js";
import { firstDrill, LENGTHS } from "./first-drill.js";
import { Keeping } from "./keeping.js";
import "./own-fetch.js"; // Before anything can replace the page's fetch.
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
/** Loaded after the drill can start, because a phone would wait for it (QR-10). */
let recording = /** @type {import("./recording.js").Recording | null} */ (null);
/** The same. The key can be there without the assistant, so it isn't asked for it. */
let ownKey = /** @type {typeof import("./own-key.js") | null} */ (null);
const challenges = new Challenges({ onChange: showChallenges });
const assistant = new Assistant(document, { challenges, onChange: () => panel.show(drill.state) });
const panel = new ChallengePanel({ challenges, assistant, playRecording: () => recording?.play() });
/**
 * What asks a company brings the challenge's runtime and the format's checker, a third of the page's code. Nobody
 * is asked before the first card, so the button doesn't wait for it (QR-10).
 */
let asking = /** @type {Promise<typeof import("./ask.js")> | null} */ (null);
const loadAsk = () => {
  asking ??= import("./ask.js").catch((error) => {
    asking = null; // So that the next drill tries again.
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
    assistant.stop(); // Before its record goes. Without one, nobody could answer its card, and it would never end.
    challenges.clear();
    drill.reset();
    if (ownKey?.hasOwnKey()) ownKey.deleteOwnKey(); // Last, because it loads the page again.
  },
  hasOwnKey: () => ownKey?.hasOwnKey() ?? false,
});
/** Draws what the assistant suggests. It loads with the assistant, because nobody else suggests a drill. */
let suggestion = null;
view.show(drill.state);
shell.show(drill.state, challenges.state);
bringBack();

window.addEventListener("hashchange", () => view.showKeeping()); // A key may have been saved in another tab of the page.
window.addEventListener("pagehide", keep); // For a note typed since the last change.
if (document.readyState === "complete") loadTheRest();
else window.addEventListener("load", loadTheRest, { once: true });

function showDrill(state) {
  // A challenge is about the verdict it started from. Another drill ends it, and so does a new reading.
  const { running } = challenges.state;
  if (running && (state.phase !== "done" || state.finished.number !== running.number)) assistant.stop();
  panel.show(state);
  view.show(state);
  suggestion?.show(state);
  afterAnyChange();
}

/** The assistant fills in a drill, and code checks it. Only the visitor's click starts it (FR-07). */
async function loadSuggestions() {
  try {
    const [{ SuggestionCard }, { onSuggestion }, { busy, notOffered, readProposal, refused, shown }] =
      await Promise.all([import("./suggestion-view.js"), import("./suggestions.js"), import("./proposal.js")]);
    suggestion = new SuggestionCard(document, {
      nameOf,
      accept() {
        shell.open("stage"); // First, so that the drill's own card can take the focus.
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
    console.error(error); // The assistant then says that it can't suggest one.
  }
}

/** What a set-up's failed company or supplier is called. A pasted supplier has only its address. */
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

/** The one place that says what our agents may read. The page decides whether a challenge is running. */
function tellAgents() {
  const { phase, finished } = drill.state;
  if (phase !== "done") return setResult(null);
  const { running, note, entries } = challenges.state;
  const companies = running && whoToChallenge(finished, running.supplier);
  const noted = { ...finished, userNote: note };
  setResult(challengeFacts(noted, companies, Boolean(running), doubtsAbout(entries, finished.number)));
}

/** All that a reload, or a visit on another day, brings back. */
function work() {
  const { finished, earlier, known } = drill.state;
  const { note, alsoAsk, entries } = challenges.state;
  return { finished, earlier, known, note, alsoAsk, entries };
}

function keep() {
  keeping.keep(work());
}

/** After a sign-in or a saved key, the page loads again with the same drill (FR-42). */
async function bringBack() {
  try {
    const saved = await keeping.bringBack(async (...kept) => (await loadAsk()).recheck(...kept));
    if (!saved || drill.state.phase !== "setup") return;
    challenges.restore(saved);
    drill.restore(saved);
  } catch (error) {
    console.error(error); // The page then starts afresh.
  } finally {
    keep(); // A drill that started meanwhile hasn't been kept yet.
  }
}

/** Few visitors have a register, so its form loads when somebody asks for it. */
for (const button of document.querySelectorAll("[data-register]")) {
  button.addEventListener("click", async () => (await import("./register-view.js")).openRegister());
}

/** The way in to both lists is also in a verdict, which is drawn later. */
document.addEventListener("click", async (event) => {
  if (!(event.target instanceof Element && event.target.closest("[data-lists]"))) return;
  const { openTwoLists } = await import("./two-lists-view.js");
  openTwoLists((...request) => assistant.readList(...request));
});

function loadTheRest() {
  loadAsk().catch(console.error); // First. The next click is likely to need it.
  // Every card shows web addresses in this font. If it came with the card, a long one could wrap again
  // and push the buttons away.
  document.fonts.load('1em "Kerf Mono"').catch(console.error);
  import("./reading-view.js").catch(console.error); // The form that view.js opens after a drill.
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
  if (location.hash !== address) shell.followAddress(); // A sign-in has just finished.
  panel.hasRecording = hasRecording;
  panel.show(drill.state);
}

/** @returns {Promise<boolean>} Whether there is one to play. */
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
