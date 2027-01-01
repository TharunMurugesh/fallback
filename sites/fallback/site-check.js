// The check on the format's page: a supplier types its address, and sees what a visitor's drill would make of its
// answers. It needs no copy of our code. Nothing is asked until the button is pressed (FR-107).

import { askAll } from "./ask-all.js";
import { readAddress } from "./core/host.js";
import { el } from "./dom.js";
import { findingsIn, inLines } from "./findings.js";
import { addressProblem } from "./words.js";

const MAX_COMPANIES = 10; // Each one is asked about three times.

const form = document.querySelector("#site-check");
const site = form.querySelector("#check-site");
const about = form.querySelector("#check-about");
const button = form.querySelector("button");
const status = document.querySelector("#check-status");
const result = document.querySelector("#check-result");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  check();
});
button.disabled = false; // Before this file has loaded, the button could do nothing.

async function check() {
  result.replaceChildren();
  for (const field of [site, about]) field.setAttribute("aria-invalid", "false");
  const own = readAddress(site.value);
  if (!own.host) return complain(site, addressProblem(own.problem));
  const typed = about.value.split(/[\s,;]+/).filter(Boolean);
  if (typed.length === 0) return complain(about, "Name at least one company that you have an answer about.");
  if (typed.length > MAX_COMPANIES) return complain(about, `Name ${MAX_COMPANIES} companies at most.`);
  const failures = [];
  for (const text of typed) {
    const { host, problem } = readAddress(text);
    if (!host) return complain(about, `${text}: ${addressProblem(problem)}`);
    if (host !== own.host && !failures.includes(host)) failures.push(host);
  }
  if (failures.length === 0) return complain(about, "Name a company other than your own.");

  button.disabled = true;
  status.textContent = `Asking ${own.host}. This can take up to a minute.`;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const checked = await askAll({ host: own.host, failures, today });
    show(own.host, inLines({ checked, ...findingsIn(checked) }));
  } catch (error) {
    if (error.name !== "OfflineError") console.error(error);
    status.textContent =
      error.name === "OfflineError"
        ? "This page has no connection, so your site wasn't asked. Connect, and check again."
        : "The check stopped because of a fault on our page, not on your site. Reload the page, and check again.";
  } finally {
    button.disabled = false;
  }
}

function complain(field, text) {
  status.textContent = text;
  field.setAttribute("aria-invalid", "true");
  field.focus();
}

function show(host, { says, blocks, summary }) {
  status.textContent = `${host}: ${summary}`;
  result.replaceChildren(
    ...blocks.map(({ title, lines }) =>
      el("div", { class: "found" }, [
        el("h3", { class: "tm-label" }, title),
        ...lines.map((line) => el("p", { class: "tm-body" }, line)),
      ]),
    ),
    ...(says.length === 0
      ? []
      : [
          el("div", { class: "found" }, [
            el("h3", { class: "tm-label" }, "What your site says"),
            el(
              "ul",
              { class: "tm-body" },
              says.map((line) => el("li", {}, line)),
            ),
          ]),
        ]),
  );
}
