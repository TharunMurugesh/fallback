// The form where a visitor pastes what two suppliers publish, and sees who is on both lists (FR-106). It needs no
// web address, no drill and no tick. Closing it forgets everything.

import { el } from "./dom.js";
import { listProblem } from "./pasted-list.js";
import { messageAbout } from "./report.js";
import { copyButton } from "./report-view.js";
import { compareLists, SAMPLE } from "./two-lists.js";

const guide = () => new URL("./format/", import.meta.url).href;

/**
 * @param {(text: string, onPart: (part: number, parts: number) => void, signal: AbortSignal) => Promise<{ companies: object[], problem: string }>} readList
 */
export function openTwoLists(readList) {
  const box = (id) => el("textarea", { class: "tm-input", id, rows: 5, spellcheck: "false", autocomplete: "off" });
  const boxes = [box("list-main"), box("list-backup")];
  const status = el("p", { class: "tm-body", id: "lists-status", role: "status" });
  const result = el("div", { class: "register-result", id: "lists-result" });
  const closed = new AbortController(); // Closing the form also stops the agent that reads for it.

  const show = (main, backup, before = "") => {
    const { shared, counts } = compareLists(main, backup);
    status.textContent = `${before}${counts[0]} companies found on the main supplier's list, and ${counts[1]} on the backup's.`;
    result.replaceChildren(...resultOf(shared, counts));
    result.scrollIntoView({ block: "nearest" });
  };
  const compare = async () => {
    for (const input of boxes) {
      const problem = listProblem(input.value);
      if (!problem) continue;
      status.textContent = problem;
      input.focus();
      return;
    }
    result.replaceChildren();
    start.disabled = true;
    const read = [];
    const stops = [];
    for (const [index, { value: text }] of boxes.entries()) {
      const tell = (part, parts) => {
        status.textContent = `Our reader agent is going through list ${index + 1} of 2${parts > 1 ? `, part ${part} of ${parts}` : ""}.`;
      };
      const { companies, problem } = await readList(text, tell, closed.signal);
      read.push({ text, companies });
      if (problem) stops.push(problem);
    }
    start.disabled = false;
    if (closed.signal.aborted) return;
    const isEmpty = read.some(({ companies }) => companies.length === 0);
    if (isEmpty && stops.length > 0) status.textContent = stops[0];
    else show(read[0], read[1], stops.length > 0 ? `${stops[0]} So this may not be all. ` : "");
  };
  const sample = () => {
    boxes[0].value = SAMPLE.main.text;
    boxes[1].value = SAMPLE.backup.text;
    show(SAMPLE.main, SAMPLE.backup, "These companies are made up. ");
  };
  const quiet = { class: "tm-button tm-button-quiet", type: "button" };
  const start = el("button", { class: "tm-button", type: "button", id: "lists-compare", onclick: compare }, "Compare");
  const dialog = el("dialog", { class: "tm-dialog tm-glass reading", id: "lists", "aria-labelledby": "lists-title" }, [
    el("div", { class: "reading-form" }, [
      el("header", {}, [
        el("h2", { class: "tm-title", id: "lists-title", tabindex: -1 }, "Who is on both suppliers' lists?"),
        el(
          "p",
          { class: "tm-body" },
          'Many companies publish who they use, often as "subprocessors". Paste both lists. An AI model reads them, and no company is contacted.',
        ),
      ]),
      el("div", { class: "reading-fields", tabindex: -1 }, [
        el("label", { class: "tm-field" }, ["Main supplier's list", boxes[0]]),
        el("label", { class: "tm-field" }, ["Backup's list", boxes[1]]),
        status,
        result,
      ]),
      el("div", { class: "actions" }, [
        start,
        el("button", { ...quiet, id: "lists-sample", onclick: sample }, "Try two made-up lists"),
        el("button", { ...quiet, id: "lists-close", onclick: () => dialog.close() }, "Close"),
      ]),
    ]),
  ]);
  const leave = () => {
    closed.abort();
    dialog.remove();
  };
  dialog.addEventListener("close", leave, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function resultOf(shared, [main, backup]) {
  if (main === 0 || backup === 0) {
    const text = `No company was found on ${main === 0 ? "the main supplier's" : "the backup's"} list. Paste the part with the names.`;
    return [el("p", { class: "tm-title" }, text)];
  }
  const limits = el(
    "p",
    { class: "tm-body limits" },
    "A list shows who a supplier uses, not what would stop. A company that isn't on a list may still be behind both.",
  );
  if (shared.length === 0) return [el("h3", { class: "tm-title" }, "No company is on both lists"), limits];
  const isOne = shared.length === 1;
  const message = messageAbout({
    failures: shared.map(({ name, host }) => ({ name, host })),
    length: "a few hours",
    isSupplier: true,
    guide: guide(),
  });
  const text = el("pre", { class: "report-text", tabindex: 0 }, message);
  const details = el("details", {}, [el("summary", { class: "tm-label" }, "Read the message"), text]);
  return [
    el(
      "h3",
      { class: "tm-title" },
      isOne ? "One company is on both lists" : `${shared.length} companies are on both lists`,
    ),
    el("ul", { class: "rows" }, shared.map(rowOf)),
    el(
      "p",
      { class: "tm-body" },
      `Ask each supplier what happens to it if ${isOne ? "this one fails" : "one of these fails"}. The message doesn't say that you have another supplier.`,
    ),
    copyButton(
      "Copy the message",
      "copy-lists",
      () => message,
      () => {
        details.open = true;
        return text;
      },
    ),
    details,
    limits,
  ];
}

function rowOf({ name, otherName, main, backup }) {
  const use = (whose, what) => `${whose} uses it for: ${what || "not said"}.`;
  return el("li", {}, [
    el("div", { class: "company" }, [
      el("strong", {}, [el("bdi", {}, name)]),
      el("span", { class: "tm-tag", "data-state": "bad" }, "On both lists"),
    ]),
    el(
      "p",
      { class: "tm-body" },
      `${use("The main supplier", main)} ${use("The backup", backup)}${otherName ? ` The backup's list calls it "${otherName}".` : ""}`,
    ),
  ]);
}
