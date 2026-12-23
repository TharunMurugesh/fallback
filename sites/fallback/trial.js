// A bare page for Phase 1: shows that exact answers cross between sites. Phase 4 replaces it.

import { ask } from "./ask.js";
import { CLOUD_X, COMPANIES } from "./companies.js";

const button = document.querySelector("#ask");
const list = document.querySelector("#answers");

button.addEventListener("click", async () => {
  button.disabled = true;
  const question = {
    drill: crypto.randomUUID(),
    failure: CLOUD_X.host,
    failure_name: CLOUD_X.name,
    lasts_minutes: 240,
    today: new Date().toISOString().slice(0, 10),
  };
  const approved = COMPANIES.map((company) => company.host); // The click on "Ask all five".
  list.replaceChildren(...COMPANIES.map((company) => askAndShow(company, question, approved)));
});

function askAndShow({ host, name }, question, approved) {
  const item = document.createElement("li");
  const started = performance.now();
  item.textContent = `${name} (${host}): asking`;
  ask(host, question, approved).then(
    (answer) => {
      const seconds = ((performance.now() - started) / 1000).toFixed(1);
      const back = answer.back_after_minutes ? ` after ${answer.back_after_minutes} minutes` : "";
      item.textContent = `${name} (${host}): ${answer.answer ?? answer.missing}${back}, in ${seconds} s`;
      item.dataset.result = answer.answer ?? answer.missing;
    },
    (error) => {
      item.textContent = `${name} (${host}): something went wrong on our side. ${error.message}`;
      item.dataset.result = "error";
    },
  );
  return item;
}
