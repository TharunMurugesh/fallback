// A bare page for Phase 3: one fixed drill, and a live challenge of its verdict. It records what the
// trial needs: the time, the model calls and the replies. Phases 4 and 5 replace it.

import { ask } from "./ask.js";
import { Challenger } from "./challenge.js";
import { challengeFacts, whoToChallenge } from "./challenge-facts.js";
import { CLOUD_X, COMPANIES } from "./companies.js";
import { judge } from "./core/judge.js";
import { nextToAsk } from "./core/plan.js";
import { setResult } from "./result-store.js";
import { boot } from "./runtime/index.js";

const find = (id) => document.querySelector(`#${id}`);
const names = Object.fromEntries([...COMPANIES, CLOUD_X].map(({ host, name }) => [host, name]));
const [main, , backup] = COMPANIES.map((company) => company.host);

const { engine } = await boot("#assistant");
const challenger = new Challenger(engine, showCard);
let drill = null;
find("drill").addEventListener("click", runDrill);
find("challenge").addEventListener("click", runChallenge);
find("stop").addEventListener("click", () => challenger.stop());
document.body.dataset.ready = "true";

async function runDrill() {
  find("drill").disabled = true;
  const question = {
    drill: crypto.randomUUID(),
    failure: CLOUD_X.host,
    failure_name: CLOUD_X.name,
    lasts_minutes: 240,
    accept_minutes: 60,
    today: new Date().toISOString().slice(0, 10),
  };
  const setup = { question, main, backup };
  const answers = {};
  const networks = {};
  for (let next = nextToAsk({ ...setup, answers }); next.length > 0; next = nextToAsk({ ...setup, answers })) {
    const askOne = async (host) => {
      answers[host] = await ask(host, question, next, (network) => {
        networks[host] = network;
      });
    };
    await Promise.all(next.map(askOne));
  }
  drill = { ...setup, answers, networks, names, result: judge({ ...setup, answers }) };
  find("verdict").textContent = `Verdict: ${drill.result.verdict}`;
  find("drill").disabled = false;
  find("challenge").disabled = whoToChallenge(drill) === null;
}

async function runChallenge() {
  find("challenge").disabled = true;
  for (const id of ["replies", "summary", "record"]) find(id).replaceChildren();
  const companies = whoToChallenge(drill);
  const noted = { ...drill, userNote: find("note").value.trim().slice(0, 200) };
  try {
    if (!(await hasEnoughCalls())) {
      find("progress").textContent = "Today's free allowance is too low for a challenge. No company was asked.";
      return;
    }
    setResult(challengeFacts(noted, companies, true));
    find("progress").textContent = "The agents are working.";
    find("stop").disabled = false;
    const started = performance.now();
    const outcome = await challenger.run(companies);
    show(outcome, (performance.now() - started) / 1000);
  } catch (error) {
    find("progress").textContent = `Something went wrong on our side. ${error.message}`;
  } finally {
    setResult(challengeFacts(noted, companies, false));
    closeCard?.(false);
    find("stop").disabled = true;
    find("challenge").disabled = false;
  }
}

/** Only our own proxy counts calls. With the visitor's own key there is nothing to check. */
async function hasEnoughCalls() {
  if (!engine.top.llm.publisherFunded) return true;
  const response = await fetch(`${engine.top.llm.baseUrl}/allowance`);
  if (!response.ok) throw new Error(`The free model's proxy answered ${response.status}.`);
  return (await response.json()).enough_for_a_challenge;
}

function show(outcome, seconds) {
  const askedNobody = outcome.replies.length === 0 && outcome.notAsked.length === 0;
  const ending = askedNobody ? "The agents asked nobody." : "Done.";
  find("progress").textContent = outcome.stopped ? `Stopped: ${outcome.stopped}` : ending;
  find("summary").textContent = outcome.summary;
  find("replies").replaceChildren(
    ...outcome.replies.map(({ host, question, reply }) => {
      const item = document.createElement("li");
      item.textContent = `${names[host]} was asked: "${question}" It said: "${reply ?? "No reply."}"`;
      return item;
    }),
  );
  find("record").textContent = JSON.stringify({ ...outcome, seconds: Math.round(seconds) }, null, 2);
}

let closeCard = null;
/** Every company gets its own card, with the whole question. There is no "always". */
function showCard({ host, question }) {
  find("card-host").textContent = `${names[host]} (${host})`;
  find("card-question").textContent = question;
  return new Promise((resolve) => {
    closeCard = (approved) => {
      closeCard = null;
      find("card").close();
      resolve(approved);
    };
    find("card-ask").onclick = () => closeCard?.(true);
    find("card-refuse").onclick = () => closeCard?.(false);
    find("card").oncancel = () => closeCard?.(false);
    find("card").showModal();
    find("card-title").focus();
  });
}
