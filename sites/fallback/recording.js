import { doubtsAbout } from "./challenges.js";
import { judge } from "./core/judge.js";
import { el } from "./dom.js";
import { aboutNeed, conclusion, explain, labelLines, modelName } from "./words.js";

export class Recording {
  #page;
  #recording = null;

  constructor(page) {
    this.#page = page;
  }

  /** @returns {Promise<boolean>} */
  async load() {
    try {
      const response = await fetch(new URL("./recording.json", import.meta.url));
      if (response.ok) this.#recording = await response.json();
    } catch (error) {
      console.error(error);
    }
    return this.#recording !== null;
  }

  play() {
    if (!this.#recording) return;
    const dialog = this.#draw(this.#recording);
    this.#page.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    dialog.showModal();
  }

  #draw({ drill, challenge }) {
    const names = (host) => drill.names[host] ?? host;
    const finished = { ...drill, result: judge(drill) };
    const { setting, headline } = explain(finished);
    const after = explain(finished, doubtsAbout([challenge], challenge.number));
    const steps = stepsOf(challenge, names, labelLines(after)).map(({ who, text, isCompany }) =>
      el("li", { class: "step", "data-company": isCompany ? "true" : "", hidden: "hidden" }, [
        el("p", { class: "tm-label" }, who),
        el(isCompany ? "blockquote" : "p", { class: "words" }, text),
      ]),
    );
    let shown = 0;
    const next = el("button", { class: "tm-button", type: "button", id: "next-step" });
    const all = el(
      "button",
      { class: "tm-button tm-button-quiet", type: "button", id: "all-steps" },
      "Show everything",
    );
    const showUpTo = (count) => {
      for (const step of steps.slice(shown, count)) step.hidden = false;
      shown = count;
      next.textContent = `Next (${shown} of ${steps.length})`;
      const isDone = shown === steps.length;
      if (isDone) close.focus();
      next.hidden = isDone;
      all.hidden = isDone;
      if (shown > 1) steps[shown - 1].scrollIntoView({ block: "nearest" });
    };
    next.addEventListener("click", () => showUpTo(shown + 1));
    all.addEventListener("click", () => showUpTo(steps.length));

    const close = el("button", { class: "tm-button tm-button-quiet", type: "button", id: "close-recording" }, "Close");
    const dialog = el(
      "dialog",
      {
        class: "tm-dialog tm-glass recording",
        id: "recording",
        "aria-labelledby": "recording-title",
        "aria-describedby": "recording-note",
      },
      [
        el("header", {}, [
          el("h2", { class: "tm-title", id: "recording-title", tabindex: -1 }, [
            "A real challenge from this site",
            el("span", { "aria-hidden": "true" }, "*"),
          ]),
        ]),
        el("div", { class: "played", tabindex: 0, role: "group", "aria-label": "The recorded challenge" }, [
          el("dl", { class: "facts tm-body" }, [
            fact(
              "The drill",
              `${setting}. ${names(drill.main)} is the main supplier and ${names(drill.backup)} is the backup.`,
            ),
            fact("Before the challenge", headline),
            fact("AI model", el("span", { class: "tm-code" }, modelName(challenge.model))),
          ]),
          el(
            "p",
            { class: "tm-body" },
            "This is about that drill, not the one on your page. What our agents find can lower an answer, but never raise it.",
          ),
          el("ol", { class: "steps-played", "aria-live": "polite" }, steps),
        ]),
        el("p", { class: "tm-body footnote", id: "recording-note", role: "note" }, [
          el("span", { "aria-hidden": "true" }, "* "),
          "Recorded on ",
          el("span", { class: "tm-num" }, challenge.date),
          ", so you can see one even when the free AI is used up. To run a live one, close this and write your own note.",
        ]),
        el("div", { class: "actions" }, [next, all, close]),
      ],
    );
    close.addEventListener("click", () => dialog.close());
    showUpTo(1);
    return dialog;
  }
}

const fact = (term, value) => el("div", {}, [el("dt", {}, term), el("dd", {}, value)]);

/** @param {string[]} [label] */
export function stepsOf(challenge, names, label = []) {
  const { note, handover, replies, needs = [] } = challenge;
  const spoken = (who, text, isCompany = false) => (text ? [{ who, text, isCompany }] : []);
  return [
    ...spoken("The visitor's note", note),
    ...spoken("Our lead agent, to our challenger", handover),
    ...replies.flatMap(({ host, question, reply }) => [
      ...spoken(`Our challenger, to ${names(host)}`, question),
      ...spoken(`${names(host)}'s assistant`, reply ?? "No reply.", true),
    ]),
    ...needs.map((need) => {
      const { said, quote, note } = aboutNeed(need, names);
      return {
        who: `What our challenger found on "${need.text}"`,
        text: `${quote ? `${said}: "${quote}"` : `${said}.`}${note && ` ${note}`}`,
        isCompany: false,
      };
    }),
    ...spoken("The page, to the visitor", needs.length > 0 ? conclusion(challenge, names) : ""),
    ...spoken("The answer on the page after that", label.join(" ")),
  ];
}
