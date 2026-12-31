// Draws what a visitor can take away: the report, and a message for each company that didn't answer.
// Copying and printing happen on their computer. Nothing is sent.

import { el, stepMark } from "./dom.js";
import { messageTo, reportText, silentCompanies } from "./report.js";

const guide = () => new URL("./format/", import.meta.url).href;

/**
 * @param {any} finished
 * @param {{ doubts: any, entries: any[] }} challenged
 * @param {HTMLInputElement} keepBox Whether the work stays on this computer (FR-73).
 */
export function takeAway(finished, { doubts, entries }, keepBox) {
  const text = () => reportText(finished, { doubts, entries, madeOn: new Date().toISOString() });
  const report = el("pre", { class: "report-text", id: "report-text", tabindex: 0 });
  const details = el("details", { ontoggle: () => fill() }, [
    el("summary", { class: "tm-label" }, "Read the report"),
    report,
  ]);
  const fill = () => {
    report.textContent = text();
  };
  const print = () => {
    fill();
    details.open = true;
    window.print();
  };
  const silent = silentCompanies(finished);
  return el("section", { class: "take-away tm-panel tm-glass", "aria-labelledby": "report-title" }, [
    stepMark(6, "Report"),
    el("h2", { class: "tm-title", id: "report-title" }, "Take it with you, or keep it here"),
    el(
      "p",
      { class: "tm-body" },
      "The report has the drill, the date, every answer and whose word it is. It names your suppliers, so choose who gets it.",
    ),
    el("div", { class: "actions" }, [
      copyButton("Copy the report", "copy-report", text, () => {
        fill();
        details.open = true;
        return report;
      }),
      el(
        "button",
        { class: "tm-button tm-button-quiet", type: "button", id: "print-report", onclick: print },
        "Print it",
      ),
    ]),
    details,
    ...(silent.length > 0 ? [messages(finished, silent)] : []),
    el("label", { class: "choice tm-body", id: "keeping" }, [
      keepBox,
      el("span", {}, [
        el("strong", {}, "Keep my suppliers on this computer"),
        "What you entered, your notes and your last results stay in this browser, so don't use it on a shared one.",
      ]),
    ]),
  ]);
}

function messages(finished, silent) {
  const one = (host) => {
    const text = el("pre", { class: "report-text", tabindex: 0 }, messageTo(host, finished, guide()));
    const details = el("details", {}, [
      el("summary", { class: "tm-label" }, [`To `, el("bdi", {}, finished.names[host] ?? host)]),
      text,
      copyButton(
        "Copy this message",
        "",
        () => text.textContent,
        () => text,
      ),
    ]);
    return el("li", { "data-message": host }, [details]);
  };
  return el("div", { class: "messages" }, [
    el("h3", { class: "tm-label" }, "A message for each company that didn't answer"),
    el(
      "p",
      { class: "tm-body" },
      "You send it, not us. It names no other supplier of yours. If a company publishes its answer, your next drill uses that instead of your reading.",
    ),
    el("ul", { class: "rows", id: "messages" }, silent.map(one)),
  ]);
}

/** @param {() => HTMLElement} showInstead Where the visitor can select the text when the browser won't copy it. */
function copyButton(label, id, text, showInstead) {
  const said = el("span", { class: "tm-body", role: "status" });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      said.textContent = "Copied";
    } catch {
      getSelection()?.selectAllChildren(showInstead());
      said.textContent = "Your browser didn't allow that. The text is selected, so you can copy it yourself.";
    }
  };
  return el("span", { class: "copy" }, [
    el("button", { class: "tm-button tm-button-quiet", type: "button", id, onclick: copy }, label),
    said,
  ]);
}
