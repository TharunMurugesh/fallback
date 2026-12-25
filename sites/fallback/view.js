// Draws the drill, and passes the visitor's clicks on to it. It keeps no state of its own: every
// change goes through drill.js, and `show` draws whatever comes back.
//
// Text from a company is only ever set as text, never as markup (QR-31).

import { originOf } from "./core/host.js";
import { needsOf } from "./drill.js";
import { answerInShort, duration, explain, inWords, list, questionText } from "./words.js";

const LENGTHS = { lasts_minutes: [30, 240, 1440], accept_minutes: [15, 60, 240] }; // FR-02
const SVG = "http://www.w3.org/2000/svg";

export class View {
  #drill;
  #suppliers;
  #setup;
  #stage;
  #status;
  #shown = null;

  /**
   * @param {Document} page
   * @param {import("./drill.js").Drill} drill
   * @param {{ failures: { host: string, name: string }[], suppliers: { host: string, name: string }[] }} choices
   */
  constructor(page, drill, { failures, suppliers }) {
    this.#drill = drill;
    this.#suppliers = suppliers;
    this.#setup = page.querySelector("#setup");
    this.#stage = page.querySelector("#stage");
    this.#status = page.querySelector("#status");
    this.#buildSetup({ failure: failures, main: suppliers, backup: suppliers });
  }

  show(state) {
    const isNewStep = this.#shown !== null && (this.#shown.phase !== state.phase || this.#shown.card !== state.card);
    const wasFocused = document.activeElement;
    this.#showSetup(state);
    this.#stage.replaceChildren(...this.#stageFor(state));
    document.body.dataset.phase = state.phase;
    this.#announce(state);
    this.#shown = state;
    if (isNewStep || state.failed) this.#goToStage();
    else if (!wasFocused?.isConnected) this.#stage.querySelector("h2, button")?.focus({ preventScroll: true });
  }

  // --- Set-up ----------------------------------------------------------------------------------

  #buildSetup(options) {
    const form = this.#setup;
    for (const [name, companies] of Object.entries(options)) {
      const select = form.elements[name];
      select.append(...companies.map((company) => el("option", { value: company.host }, company.name)));
      select.addEventListener("change", () => this.#drill.change({ [name]: select.value }));
    }
    for (const [name, lengths] of Object.entries(LENGTHS)) {
      const buttons = lengths.map((minutes) =>
        el(
          "button",
          { type: "button", value: minutes, onclick: () => this.#drill.change({ [name]: minutes }) },
          inWords(minutes),
        ),
      );
      form.querySelector(`[data-setting="${name}"]`).append(...buttons);
    }
    form.querySelector("#change").addEventListener("click", ({ currentTarget }) => {
      const isOpen = form.toggleAttribute("data-open");
      currentTarget.setAttribute("aria-expanded", String(isOpen));
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.#drill.start();
    });
  }

  #showSetup({ setup, finished }) {
    const form = this.#setup;
    const name = (field) => form.elements[field].selectedOptions[0]?.textContent;
    for (const field of ["failure", "main", "backup"]) form.elements[field].value = setup[field];
    for (const field of Object.keys(LENGTHS)) {
      for (const button of form.querySelectorAll(`[data-setting="${field}"] button`)) {
        button.setAttribute("aria-pressed", String(Number(button.value) === setup[field]));
      }
    }
    form.querySelector("#summary").textContent =
      `${name("failure")} fails for ${inWords(setup.lasts_minutes)}. ${name("main")} is the main supplier and ` +
      `${name("backup")} is the backup. You can accept ${inWords(setup.accept_minutes)} of downtime.`;

    const isSameTwice = setup.main === setup.backup;
    form.elements.backup.setAttribute("aria-invalid", String(isSameTwice));
    form.querySelector("#setup-error").textContent = isSameTwice
      ? "The main supplier and the backup are the same. Choose two different companies."
      : "";
    form.querySelector("#fields").disabled = this.#drill.isBusy;
    const run = form.querySelector("#run");
    run.disabled = this.#drill.isBusy || isSameTwice;
    run.textContent = !finished
      ? "Run this drill"
      : isAbout(finished, setup)
        ? "Run it again"
        : "Run with these changes";
    if (this.#drill.isBusy) form.removeAttribute("data-open");
    form.querySelector("#change").setAttribute("aria-expanded", String(form.hasAttribute("data-open")));
  }

  // --- The stage: what happens now -------------------------------------------------------------

  #stageFor(state) {
    const problem = state.failed
      ? [
          el("div", { class: "tm-card tm-glass", role: "alert" }, [
            el("h2", { class: "tm-title", tabindex: -1 }, "Something went wrong on this page"),
            el("p", { class: "tm-body" }, "So there is no verdict for that run. Try running the drill again."),
          ]),
        ]
      : [];
    switch (state.phase) {
      case "setup":
        return [...problem, this.#waiting(state)];
      case "card":
        return [this.#card(state)];
      case "asking":
        return [this.#asking(state)];
      default:
        return [...problem, ...this.#result(state)];
    }
  }

  /** Before the first drill: what is known, and what isn't. */
  #waiting({ setup }) {
    const nameOf = (host) => this.#suppliers.find((supplier) => supplier.host === host)?.name ?? host;
    const unknown = (role, host) =>
      el("li", { class: "supplier" }, [
        el("p", { class: "tm-label" }, role),
        companyRow(nameOf(host), { text: "Not asked yet", state: "none" }),
        el("ul", { class: "needs" }, [
          el("li", {}, [companyRow("The companies it needs", { text: "Not known", state: "none" })]),
        ]),
      ]);
    return el("section", { class: "tm-panel tm-glass", "aria-labelledby": "waiting-title" }, [
      el("h2", { class: "tm-title", id: "waiting-title" }, "What we know so far"),
      el("ul", { class: "suppliers" }, [unknown("Main supplier", setup.main), unknown("Backup", setup.backup)]),
      el("p", { class: "tm-body" }, "You approve every company before it is asked. The verdict appears here."),
    ]);
  }

  /** Who would be asked, what, and why. Nobody has been contacted yet (FR-12). */
  #card({ card, working }) {
    const role = { [working.main]: "Your main supplier", [working.backup]: "Your backup" };
    const nameOf = (host) => working.names[host] ?? host;
    const why = ({ host, neededBy }) => {
      if (role[host]) return role[host];
      const names = list(neededBy.map(nameOf));
      return neededBy.length > 1 ? `Both ${names} say they need this company` : `${names} says it needs this company`;
    };
    const boxes = card.map(({ host }) => el("input", { type: "checkbox", value: host, checked: true }));
    const ask = el("button", { class: "tm-button", type: "submit", id: "ask" });
    const labelAsk = () => {
      const chosen = card.filter((_, index) => boxes[index].checked);
      ask.textContent =
        chosen.length === 0
          ? "Go on without asking"
          : chosen.length === 1
            ? `Ask ${chosen[0].name}`
            : `Ask ${chosen.length} companies`;
    };
    labelAsk();

    const form = el(
      "form",
      { class: "card tm-panel tm-glass", id: "card", "aria-labelledby": "card-title", onchange: labelAsk },
      [
        el(
          "h2",
          { class: "tm-title", id: "card-title", tabindex: -1 },
          `May we ask ${card.length === 1 ? "this company" : "these companies"}?`,
        ),
        el("blockquote", { class: "question", id: "card-question" }, questionText(working.question)),
        el(
          "ul",
          { class: "rows" },
          card.map((company, index) =>
            el("li", {}, [
              el("label", { class: "choice" }, [
                boxes[index],
                el("span", {}, [
                  el("strong", {}, [el("bdi", {}, company.name)]),
                  el("span", { class: "tm-code host" }, company.host),
                  el("span", { class: "tm-body" }, why(company)),
                ]),
              ]),
            ]),
          ),
        ),
        el(
          "p",
          { class: "tm-body" },
          `${card.length === 1 ? "It" : "Each one"} gets this question and a random drill number, and can see that this site is asking. We don't tell it who you are, who your other supplier is, who needs it, or how much downtime you accept.`,
        ),
        el("div", { class: "actions" }, [ask, this.#cancelButton()]),
        ...this.#soFar(working),
      ],
    );
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.#drill.approve(boxes.filter((box) => box.checked).map((box) => box.value));
    });
    return form;
  }

  #asking({ asking, working }) {
    const { answers, names, question } = working;
    const rows = [
      ...Object.keys(answers).map((host) =>
        companyRow(names[host] ?? host, answerInShort(answers[host], question, host)),
      ),
      ...asking.map((host) => companyRow(names[host] ?? host, { text: "Being asked now", state: "active" })),
    ];
    return el("section", { class: "tm-panel tm-glass", "aria-labelledby": "asking-title" }, [
      el("h2", { class: "tm-title", id: "asking-title", tabindex: -1 }, "Waiting for answers"),
      el("p", { class: "tm-body" }, "Each company has 20 seconds to answer. The verdict comes after the last one."),
      el(
        "ul",
        { class: "rows", id: "progress" },
        rows.map((row) => el("li", {}, [row])),
      ),
      el("div", { class: "actions" }, [this.#cancelButton()]),
    ]);
  }

  #soFar({ answers, names, question }) {
    const hosts = Object.keys(answers);
    if (hosts.length === 0) return [];
    return [
      el("h3", { class: "tm-label" }, "Answers so far"),
      el(
        "ul",
        { class: "rows", id: "so-far" },
        hosts.map((host) =>
          el("li", {}, [companyRow(names[host] ?? host, answerInShort(answers[host], question, host))]),
        ),
      ),
    ];
  }

  #cancelButton() {
    const cancel = () => this.#drill.cancel();
    return el(
      "button",
      { class: "tm-button tm-button-quiet", type: "button", id: "cancel", onclick: cancel },
      "Cancel",
    );
  }

  // --- The result ------------------------------------------------------------------------------

  #result({ setup, finished, earlier }) {
    const verdicts = [this.#verdict(finished, isAbout(finished, setup), earlier === null)];
    if (earlier) verdicts.push(this.#earlierVerdict(earlier));
    return [
      el("div", { class: "verdicts", "data-count": verdicts.length }, verdicts),
      whoNeedsWhom(finished),
      whoSaidWhat(finished, "said-title"),
    ];
  }

  #verdict(finished, isCurrent, canSuggest) {
    const { verdict, setting, headline, because, notes, askNext } = explain(finished);
    const another = this.#suppliers.find(({ host }) => host !== finished.main && host !== finished.backup);
    const tryAnother = () => {
      this.#drill.change({ backup: another.host });
      this.#drill.start();
    };
    const [title, condition] = splitHeadline(headline);
    return el(
      "section",
      {
        class: "verdict tm-panel tm-glass",
        id: "verdict",
        "data-verdict": verdict,
        "aria-labelledby": "verdict-title",
      },
      [
        ...(isCurrent
          ? []
          : [el("p", { class: "tm-tag stale" }, "You changed the drill. This verdict is about the one before")]),
        el("p", { class: "verdict-about" }, [shape(verdict), about(finished, setting)]),
        el("h2", { class: "tm-display", id: "verdict-title", tabindex: -1 }, title),
        ...(condition ? [el("p", { class: "tm-title" }, condition)] : []),
        ...because.map((reason) => el("p", { class: "tm-lead" }, reason)),
        ...(notes.length > 0 ? [listOf("notes", notes)] : []),
        ...(askNext.length > 0
          ? [el("h3", { class: "tm-label" }, "What to ask next"), listOf("ask-next", askNext)]
          : []),
        ...(canSuggest && another
          ? [
              el(
                "button",
                { class: "tm-button tm-button-quiet", type: "button", id: "try-another", onclick: tryAnother },
                `Try ${another.name} as the backup`,
              ),
            ]
          : []),
        el(
          "p",
          { class: "tm-body limits" },
          "This is based on what the companies say. It isn't a test of their systems. Fixed rules on this page worked it out, without an AI model.",
        ),
      ],
    );
  }

  /** The verdict on the backup before this one, to compare (FR-33). */
  #earlierVerdict(earlier) {
    const { verdict, setting, headline, because } = explain(earlier);
    const [title, condition] = splitHeadline(headline);
    return el(
      "section",
      {
        class: "verdict tm-panel tm-glass",
        id: "earlier",
        "data-verdict": verdict,
        "aria-labelledby": "earlier-title",
      },
      [
        el("p", { class: "verdict-about" }, [shape(verdict), about(earlier, setting)]),
        el("h2", { class: "tm-heading", id: "earlier-title" }, title),
        ...(condition ? [el("p", { class: "tm-title" }, condition)] : []),
        ...because.map((reason) => el("p", { class: "tm-lead" }, reason)),
        el(
          "p",
          { class: "tm-body limits" },
          "The verdict before this one. It is based on what the companies say, and isn't a test.",
        ),
      ],
    );
  }

  // --- Focus and announcements -----------------------------------------------------------------

  #announce({ phase, asking, working }) {
    if (phase !== "asking") {
      this.#status.textContent = "";
      return;
    }
    const names = asking.map((host) => working.names[host] ?? host);
    this.#status.textContent = names.length > 0 ? `Waiting for ${list(names)}.` : "Everyone has answered.";
  }

  /** Takes the visitor to the new step, unless they are busy with the assistant. */
  #goToStage() {
    if (document.activeElement?.closest("#assistant-section")) return;
    const title = this.#stage.querySelector("h2");
    title.focus({ preventScroll: true });
    const { top, bottom } = title.getBoundingClientRect();
    const barHeight = document.querySelector(".top").getBoundingClientRect().bottom;
    const isInView = top > barHeight && bottom < innerHeight * 0.6;
    if (!isInView) this.#stage.scrollIntoView({ block: "start" });
  }
}

/** Both suppliers with the companies each one needs, and what each of those said (FR-24). */
function whoNeedsWhom({ question, main, backup, answers, names, result }) {
  const said = (id) => {
    if (id === question.failure) return { text: "The company that fails", state: "bad" };
    return answerInShort(answers[id], question, id);
  };
  const group = ({ for: purpose, any_of }) =>
    el("li", {}, [
      el("p", { class: "tm-body" }, any_of.length > 1 ? `One of these, for ${purpose}` : `For ${purpose}`),
      ...needsOf({ needs: [{ any_of }] }).map(({ id, name }) => companyRow(names[id] ?? name, said(id))),
    ]);
  const supplier = (role, id) => {
    const groups = answers[id]?.needs ?? [];
    return el("li", { class: "supplier" }, [
      el("p", { class: "tm-label" }, role),
      companyRow(names[id] ?? id, said(id)),
      groups.length > 0
        ? el("ul", { class: "needs" }, groups.map(group))
        : el("p", { class: "tm-body" }, "We don't know which companies it needs."),
    ]);
  };
  const shared = result.shared.map((id) => (id === question.failure ? question.failure_name : (names[id] ?? id)));
  return el("section", { class: "tm-panel tm-glass", "aria-labelledby": "needs-title" }, [
    el("h2", { class: "tm-title", id: "needs-title" }, "Who needs whom"),
    ...(shared.length > 0 ? [el("p", { class: "tm-body" }, `${list(shared)} is behind both suppliers.`)] : []),
    el("ul", { class: "suppliers", id: "needs" }, [supplier("Main supplier", main), supplier("Backup", backup)]),
  ]);
}

/** Every answer, with its source, basis and date (FR-23). */
function whoSaidWhat({ question, answers, names }, titleId) {
  const entry = ([host, answer]) => {
    const { applies_to, basis, reviewed_on, note, detail } = answer;
    const facts = [
      ["Asked at", el("a", { href: originOf(host), rel: "noreferrer", class: "tm-code host" }, host)],
      ...(applies_to ? [["Covers", el("bdi", {}, `${applies_to.service}, plan: ${applies_to.plan}`)]] : []),
      ...(basis ? [["Based on", basis.type === "test" ? `A test on ${basis.tested_on}` : "Its own statement"]] : []),
      ...(reviewed_on ? [["Last reviewed", el("span", { class: "tm-num" }, reviewed_on)]] : []),
      ...(note ? [["Its note", el("bdi", { dir: "auto" }, note)]] : []),
      ...(detail ? [["What was wrong", el("bdi", {}, detail)]] : []),
    ];
    return el("li", {}, [
      companyRow(names[host] ?? host, answerInShort(answer, question, host)),
      el(
        "dl",
        { class: "facts tm-body" },
        facts.map(([term, value]) => el("div", {}, [el("dt", {}, term), el("dd", {}, [value].flat())])),
      ),
    ]);
  };
  return el("section", { class: "tm-panel tm-glass", "aria-labelledby": titleId }, [
    el("h2", { class: "tm-title", id: titleId }, "Who said what"),
    el("blockquote", { class: "question" }, questionText(question)),
    el("ul", { class: "rows", id: "evidence" }, Object.entries(answers).map(entry)),
    el(
      "p",
      { class: "tm-body" },
      `The failure lasts ${duration(question.lasts_minutes)}. Times are counted from its start.`,
    ),
  ]);
}

function companyRow(name, { text, state }) {
  return el("div", { class: "company" }, [
    el("strong", {}, [el("bdi", {}, name)]),
    el("span", { class: "tm-tag", "data-state": state === "none" ? "" : state }, text),
  ]);
}

const listOf = (id, items) =>
  el(
    "ul",
    { class: "tm-body points", id },
    items.map((item) => el("li", {}, item)),
  );

/** A finished drill still answers the set-up on screen when nothing in it has changed since. */
function isAbout({ question, main, backup }, setup) {
  return (
    question.failure === setup.failure &&
    question.lasts_minutes === setup.lasts_minutes &&
    question.accept_minutes === setup.accept_minutes &&
    main === setup.main &&
    backup === setup.backup
  );
}

/** Which backup a verdict is about, so two side by side can't be mixed up. */
function about({ backup, names }, setting) {
  return el("span", {}, [`${setting}, with `, el("bdi", {}, names[backup] ?? backup), " as the backup"]);
}

/** "Not known. Holds if Cloud Y stays up." is a headline and a line under it. */
function splitHeadline(headline) {
  const end = headline.indexOf(". ");
  return end === -1 ? [headline, ""] : [headline.slice(0, end), headline.slice(end + 2)];
}

/** Each verdict has its own shape, so it never rests on colour (QR-22). */
function shape(verdict) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "tm-icon shape");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG, "use");
  use.setAttribute("href", `#shape-${verdict}`);
  svg.append(use);
  return svg;
}

/** Makes an element. Strings become text, never markup. `on…` and `checked` are set as properties. */
function el(tag, attributes = {}, children = []) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith("on") || name === "checked") element[name] = value;
    else if (value !== "") element.setAttribute(name, String(value));
  }
  element.append(...[children].flat());
  return element;
}
