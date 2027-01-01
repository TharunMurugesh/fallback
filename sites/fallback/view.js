// Draws the drill, and passes the visitor's clicks on to it. It keeps no state of its own: every
// change goes through drill.js, and `show` draws whatever comes back.
//
// Text from a company is only ever set as text, never as markup (QR-31).

import { drawChain } from "./chain.js";
import { originOf } from "./core/host.js";
import { isOpenToReading, knownAnswers, onlyLists } from "./core/reading.js";
import { companiesOn } from "./core/witness.js";
import { el, goTo, shape, stepMark } from "./dom.js";
import { LENGTHS } from "./first-drill.js";
import { OwnCompany } from "./own-company.js";
import { nobodyJoined } from "./report.js";
import { takeAway } from "./report-view.js";
import {
  answerInShort,
  dateAndTime,
  duration,
  explain,
  FOR_YOU,
  inWords,
  list,
  nextFailureText,
  ownFault,
  questionText,
  SOURCES_IN_WORDS,
  setupProblemText,
  setupText,
  whyNobody,
} from "./words.js";

/** As long as a slow double-click. Cancel stands where "Ask" was, so the second click would end the drill. */
const DOUBLE_CLICK_MS = 600;

export class View {
  #drill;
  #suppliers;
  /** What can fail, for our made-up suppliers and for two of the visitor's own. */
  #failures;
  /** The names of our own made-up companies. Anyone else is one the visitor added. */
  #samples;
  #owns;
  #setup;
  #stage;
  #status;
  #panel;
  #doubtsAbout;
  #entriesAbout;
  #readList;
  #keeping;
  #hasOwnKey;
  #keepBox;
  #shown = null;
  /** When the companies were last approved. */
  #askedAt = 0;

  /**
   * @param {Document} page
   * @param {import("./drill.js").Drill} drill
   * @param {object} options
   * @param {{ host: string, name: string }[]} options.failures
   * @param {{ host: string, name: string }[]} options.suppliers
   * @param {HTMLElement} options.panel The challenge panel, which goes under the verdict.
   * @param {(number: number) => object} options.doubtsAbout What challenges left open about one verdict.
   * @param {(number: number) => any[]} options.entriesAbout The challenges about one verdict, for the report.
   * @param {(text: string) => Promise<any>} options.readList Lets our reader agent pick the companies out of a pasted list.
   * @param {{ isOn: () => boolean, choose: (isOn: boolean) => void }} options.keeping
   * @param {() => void} options.startAgain
   * @param {() => boolean} options.hasOwnKey Whether the visitor's own AI key is in this browser. Starting again deletes it.
   */
  constructor(
    page,
    drill,
    { failures, suppliers, panel, doubtsAbout, entriesAbout, readList, keeping, startAgain, hasOwnKey },
  ) {
    this.#drill = drill;
    this.#panel = panel;
    this.#doubtsAbout = doubtsAbout;
    this.#entriesAbout = entriesAbout;
    this.#readList = readList;
    this.#keeping = keeping;
    this.#hasOwnKey = hasOwnKey;
    this.#suppliers = suppliers;
    this.#failures = failures;
    this.#samples = new Map([...failures, ...suppliers].map(({ host, name }) => [host, name]));
    this.#setup = page.querySelector("#setup");
    this.#stage = page.querySelector("#stage");
    this.#status = page.querySelector("#status");
    this.#buildSetup({ failure: failures, main: suppliers, backup: suppliers });
    this.#setup.querySelector("#start-again").addEventListener("click", () => {
      for (const own of Object.values(this.#owns)) own.clear();
      startAgain();
    });
    // At the end of a result. In the set-up form it pushed the verdict down as it appeared.
    this.#keepBox = el("input", { type: "checkbox", name: "keep" });
    this.#keepBox.addEventListener("change", () => {
      this.#keeping.choose(this.#keepBox.checked);
      this.showKeeping();
    });
  }

  show(state) {
    // A reading can change the verdict without any step in between.
    const isNewStep =
      this.#shown !== null && ["phase", "card", "finished"].some((part) => this.#shown[part] !== state[part]);
    const wasFocused = document.activeElement;
    this.#showSetup(state);
    if (state.phase === "asking" && this.#shown?.phase !== "asking") this.#askedAt = Date.now();
    this.#stage.replaceChildren(...this.#stageFor(state));
    document.body.dataset.phase = state.phase;
    this.#announce(state);
    this.#shown = state;
    if (isNewStep || state.failed) this.#goToStage();
    else if (!wasFocused?.isConnected) this.#stage.querySelector("h2, button")?.focus({ preventScroll: true });
    else if (wasFocused !== document.activeElement) wasFocused.focus({ preventScroll: true }); // It was moved.
  }

  /** Draws the verdicts again after a doubt has changed, and leaves everything else alone. */
  showDoubts() {
    if (this.#shown?.phase !== "done") return;
    for (const verdict of this.#verdicts(this.#shown)) this.#stage.querySelector(`#${verdict.id}`).replaceWith(verdict);
    this.#stage.querySelector(".take-away").replaceWith(this.#takeAway(this.#shown.finished));
  }

  // --- Set-up ----------------------------------------------------------------------------------

  #buildSetup(options) {
    const form = this.#setup;
    for (const [name, companies] of Object.entries(options)) {
      const select = form.elements[name];
      select.append(...companies.map((company) => el("option", { value: company.host }, company.name)));
      select.addEventListener("change", () => {
        const own = this.#owns[name];
        own.toggle();
        if (own.isOpen) this.#showProblem(this.#drill.state);
        else if (name !== "failure") this.#drill.change({ [name]: select.value });
        else this.#drill.change({ failure: select.value, failure_name: select.selectedOptions[0].textContent });
      });
    }
    const moveOn = () => (Object.values(this.#owns).find((own) => own.isOpen) ?? form.querySelector("#run")).focus();
    const supplier = (name) =>
      new OwnCompany(form.elements[name], {
        choice: "Another supplier",
        use: "Use this supplier",
        hint: "Paste the address of any company's website. Nobody is contacted until you approve it.",
        onChoose: ({ host }) => this.#drill.change({ [name]: host }),
        moveOn,
      });
    this.#owns = {
      failure: new OwnCompany(form.elements.failure, {
        choice: "Another company",
        use: "Use this company",
        hint: "Such as the cloud that both suppliers use. It is never contacted. Suppliers are asked about it by this address.",
        hasName: true,
        onChoose: ({ host, name }) => this.#drill.change({ failure: host, failure_name: name }),
        moveOn,
      }),
      main: supplier("main"),
      backup: supplier("backup"),
    };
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
    form.querySelector("#use-own").addEventListener("click", () => this.#useOwnSuppliers());
    form.querySelector("#change").addEventListener("click", () => {
      this.#openFields(!form.hasAttribute("data-open"));
      form.querySelector("#fields").scrollIntoView({ block: "nearest" });
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      // What is typed but not used yet belongs to the drill that is about to start. The fields open
      // first, because a mistake in one of them gets the focus.
      const owns = Object.values(this.#owns);
      if (owns.some((own) => own.isOpen)) this.#openFields(true);
      const areTaken = () => owns.every((own) => own.commit());
      // A second supplier of the visitor's own opens the box for what fails. The second look finds it, and says so.
      if (areTaken() && areTaken()) this.#drill.start();
    });
  }

  /** Asks what fails, and for the addresses of the visitor's own suppliers (FR-88). */
  #useOwnSuppliers() {
    this.#openFields(true);
    for (const own of Object.values(this.#owns)) own.open();
    this.#showProblem(this.#drill.state);
    this.#owns.failure.focus();
  }

  /** Whether neither supplier is one of our made-up ones. */
  #areBothOwn({ main, backup }) {
    return ![main, backup].some((host) => this.#samples.has(host));
  }

  /** On a phone the fields are folded away until they are needed. */
  #openFields(isOpen) {
    this.#setup.toggleAttribute("data-open", isOpen);
    this.#setup.querySelector("#change").setAttribute("aria-expanded", String(isOpen));
  }

  #nameOf(host, { failure, failure_name }) {
    return this.#samples.get(host) ?? (host === failure ? failure_name : host);
  }

  #showProblem({ finished, setup }) {
    const form = this.#setup;
    const { problem, isBusy } = this.#drill;
    const isTyping = Object.values(this.#owns).some((own) => own.isOpen);
    const text = isTyping ? "" : setupProblemText(problem);
    const isOwn = (name) => this.#owns[name].isOpen || !this.#samples.has(setup[name]);
    form.querySelector("#own-note").hidden = !["main", "backup"].some(isOwn);
    form.elements.backup.setAttribute("aria-invalid", String(text !== ""));
    form.querySelector("#setup-error").textContent = text;
    const run = form.querySelector("#run");
    run.disabled = isBusy || text !== "";
    const isShown = Boolean(finished) && isAbout(finished, setup) && !isTyping;
    run.textContent = !finished ? "Run this drill" : isShown ? "Run it again" : "Run with these changes";
    run.classList.toggle("tm-button-quiet", isShown); // The next step is then to challenge the verdict.
  }

  #showSetup(state) {
    const { setup } = state;
    const form = this.#setup;
    const name = (field) => this.#nameOf(setup[field], setup);
    const areBothOwn = this.#areBothOwn(setup);
    form.querySelector("#use-own").hidden = areBothOwn;
    this.#owns.failure.offer(areBothOwn ? [] : this.#failures); // No real company is ever offered (QR-58).
    for (const [field, own] of Object.entries(this.#owns)) own.show(setup[field], name(field));
    for (const field of Object.keys(LENGTHS)) {
      for (const button of form.querySelectorAll(`[data-setting="${field}"] button`)) {
        button.setAttribute("aria-pressed", String(Number(button.value) === setup[field]));
      }
    }
    form.querySelector("#summary").textContent = setupText(setup, name);

    const isAllMadeUp = [setup.failure, setup.main, setup.backup].every((host) => this.#samples.has(host));
    form.querySelector("#made-up").hidden = !isAllMadeUp;
    this.#showProblem(state);
    form.querySelector("#fields").disabled = this.#drill.isBusy;
    form.querySelector("#use-own").disabled = this.#drill.isBusy;
    this.showKeeping(state);
    if (this.#drill.isBusy) this.#openFields(false);
  }

  /** Off until the visitor chooses it, because the list of a firm's suppliers is private (FR-73). */
  showKeeping({ finished } = this.#drill.state) {
    const isOn = this.#keeping.isOn();
    const isIdle = Boolean(finished) && !this.#drill.isBusy;
    this.#keepBox.checked = isOn;
    const startAgain = this.#setup.querySelector("#start-again");
    startAgain.hidden = !isIdle;
    const clear = this.#hasOwnKey() ? "Clear everything, your AI key too" : "Clear everything and start over";
    const forget = this.#hasOwnKey()
      ? "Forget everything here, your AI key too"
      : "Forget everything, on this computer too";
    startAgain.textContent = isOn ? forget : clear;
  }

  // --- The stage: what happens now -------------------------------------------------------------

  #stageFor(state) {
    const problem = state.failed
      ? [
          el("div", { class: "tm-card tm-glass", role: "alert" }, [
            el("h2", { class: "tm-title", tabindex: -1 }, ownFault(state.failed).title),
            el("p", { class: "tm-body" }, ownFault(state.failed).text),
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

  /** Before the first drill: the steps that follow, for someone who has never seen one. */
  #waiting({ setup }) {
    const [main, backup] = [setup.main, setup.backup].map((host) => this.#nameOf(host, setup));
    const steps = [
      [
        "Ask",
        `You approve every company before it is asked. First ${main} and ${backup}, then the companies they need.`,
      ],
      ["Verdict", "Fixed rules compare the answers, and say whether the backup stays up."],
      ["Challenge", "Tell our AI agents what you need. They ask the supplier's own assistant."],
      ["Evidence", "See who needs whom, and who said what."],
      ["Report", "Copy or print it, with what to ask next."],
    ];
    return el("section", { class: "tm-panel tm-glass", "aria-labelledby": "waiting-title" }, [
      el("h2", { class: "tm-title", id: "waiting-title" }, "What happens next"),
      el(
        "ol",
        { class: "ahead" },
        steps.map(([name, text], index) =>
          el("li", {}, [stepMark(index + 2, name), el("p", { class: "tm-body" }, text)]),
        ),
      ),
    ]);
  }

  /** Who would be asked, what, and why. Nobody has been contacted yet (FR-12). */
  #card({ card, working }) {
    const role = { [working.main]: "Your main supplier", [working.backup]: "Your backup" };
    const nameOf = (host) => working.names[host] ?? host;
    const why = ({ host, neededBy }) => {
      if (role[host]) {
        const isPasted = !this.#samples.has(host);
        return isPasted ? `${role[host]}, at the address you gave. Check that it is spelled right` : role[host];
      }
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
        stepMark(2, "Ask"),
        el(
          "h2",
          { class: "tm-title", id: "card-title", tabindex: -1 },
          `May we ask ${card.length === 1 ? "this company" : "these companies"}?`,
        ),
        el("blockquote", { class: "question", id: "card-question" }, questionText(working.question)),
        el(
          "ul",
          { class: "rows across" },
          card.map((company, index) =>
            el("li", {}, [
              el("label", { class: "choice" }, [
                boxes[index],
                el("span", {}, [
                  el("strong", {}, [el("bdi", {}, company.name)]),
                  // We know nothing about a pasted company but its address.
                  ...(company.name === company.host ? [] : [el("span", { class: "tm-code host" }, company.host)]),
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
    const { names, question } = working;
    const answers = knownAnswers(working);
    const rows = [
      ...Object.keys(answers).map((host) =>
        companyRow(names[host] ?? host, answerInShort(answers[host], question, host)),
      ),
      ...asking.map((host) => companyRow(names[host] ?? host, { text: "Being asked now", state: "active" })),
    ];
    return el("section", { class: "tm-panel tm-glass", "aria-labelledby": "asking-title" }, [
      stepMark(2, "Ask"),
      el("h2", { class: "tm-title", id: "asking-title", tabindex: -1 }, "Waiting for answers"),
      el("p", { class: "tm-body" }, "Each company has 20 seconds to answer. The verdict comes after the last one."),
      el(
        "ul",
        { class: "rows across", id: "progress" },
        rows.map((row) => el("li", {}, [row])),
      ),
      el("div", { class: "actions" }, [this.#cancelAfterADoubleClick()]),
    ]);
  }

  #soFar(working) {
    const { names, question } = working;
    const answers = knownAnswers(working);
    const hosts = Object.keys(answers);
    if (hosts.length === 0) return [];
    return [
      el("h3", { class: "tm-label" }, "Answers so far"),
      el(
        "ul",
        { class: "rows across", id: "so-far" },
        hosts.map((host) =>
          el("li", {}, [companyRow(names[host] ?? host, answerInShort(answers[host], question, host))]),
        ),
      ),
    ];
  }

  /** This step is drawn again after each answer, so the time counts from the approval. */
  #cancelAfterADoubleClick() {
    const button = this.#cancelButton();
    const left = this.#askedAt + DOUBLE_CLICK_MS - Date.now();
    button.disabled = left > 0;
    if (left > 0) setTimeout(() => Object.assign(button, { disabled: false }), left);
    return button;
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

  #result(state) {
    const { finished } = state;
    const verdicts = this.#verdicts(state);
    return [
      ...this.#hitsBoth(finished),
      ...(nobodyJoined(finished)
        ? // No challenge can start, so what still helps comes first.
          [
            el("div", { class: "verdicts", "data-count": verdicts.length }, verdicts),
            this.#nobodyJoined(finished),
            ...this.#nextFailures(finished),
            this.#panel,
          ]
        : [el("div", { class: "verdicts", "data-count": verdicts.length }, [...verdicts, this.#panel])]),
      whoNeedsWhom(finished),
      whoSaidWhat(finished, "said-title", (host) => this.#enterReading(finished, host)),
      ...(nobodyJoined(finished) ? [] : this.#nextFailures(finished)),
      this.#takeAway(finished),
    ];
  }

  #takeAway(finished) {
    const { number } = finished;
    return takeAway(
      finished,
      { doubts: this.#doubtsAbout(number), entries: this.#entriesAbout(number) },
      this.#keepBox,
    );
  }

  /**
   * Every real firm's drill ends here today, so it says so, and what the firm can still get (FR-74). A site that didn't
   * reply isn't one that doesn't take part, and trying again can help there (FR-53).
   */
  #nobodyJoined(finished) {
    const { main, backup, names, readings, answers } = finished;
    const silent = [main, backup].filter((host) => answers[host]?.missing === "no answer");
    // Our own suppliers do answer drills, so something between them and the visitor is in the way.
    if ([main, backup].some((host) => this.#samples.has(host))) return this.#demoIsBlocked();
    const button = (host) =>
      el(
        "button",
        {
          class: "tm-button tm-button-quiet",
          type: "button",
          "data-list": host,
          onclick: () => this.#enterReading(finished, host, true),
        },
        `${readings[host] ? "Change" : "List"} what ${names[host] ?? host} needs`,
      );
    const { title, why } = whyNobody(
      [main, backup].map((host) => names[host] ?? host),
      [main, backup].map((host) => silent.includes(host)),
    );
    const again = { class: "tm-button tm-button-quiet", type: "button", id: "try-again" };
    return el("section", { class: "tm-panel tm-glass", id: "nobody", "aria-labelledby": "nobody-title" }, [
      el("h2", { class: "tm-title", id: "nobody-title" }, title),
      el("p", { class: "tm-body" }, `${why} You can still find out what they share:`),
      el("ul", { class: "tm-body points" }, [
        el("li", {}, "Quickest: paste both suppliers' public lists, and see who is on both."),
        el("li", {}, "Or list what each one can't run without, and see which failures would hit both."),
        el("li", {}, "Then send each supplier the message at the bottom of this page."),
      ]),
      el("div", { class: "actions" }, [
        el("button", { class: "tm-button tm-button-quiet", type: "button", "data-lists": "" }, "Compare their lists"),
        button(main),
        button(backup),
        ...(silent.length > 0 ? [el("button", { ...again, onclick: () => this.#drill.start() }, "Ask again")] : []),
      ]),
    ]);
  }

  #demoIsBlocked() {
    const again = { class: "tm-button", type: "button", id: "try-again-demo", onclick: () => this.#drill.start() };
    return el("section", { class: "tm-panel tm-glass", id: "nobody", "aria-labelledby": "nobody-title" }, [
      el("h2", { class: "tm-title", id: "nobody-title" }, "Our demo suppliers can't be reached"),
      el(
        "p",
        { class: "tm-body" },
        "Each one has its own website, and your browser or network may be blocking them. Turn off a content blocker for this page, or try another network.",
      ),
      el("div", { class: "actions" }, [el("button", again, "Try again")]),
    ]);
  }

  /**
   * "Not known" is all that a drill can say about suppliers that don't answer. What their lists share is worth
   * more, so it comes first (FR-89). It is still no verdict.
   */
  #hitsBoth(finished) {
    const shared = sharedOnLists(finished);
    if (shared.length === 0) return [];
    return [
      el("section", { class: "tm-panel tm-glass", id: "hits-both", "aria-labelledby": "hits-both-title" }, [
        el(
          "h2",
          { class: "tm-title", id: "hits-both-title", tabindex: -1 },
          shared.length === 1 ? "Both of your suppliers need this company" : "Both of your suppliers need these",
        ),
        el(
          "p",
          { class: "tm-body" },
          "Worked out from the lists you entered, without contacting anyone. It isn't a verdict: they may have a way around it.",
        ),
        el("ul", { class: "rows across" }, this.#failureRows(finished, shared)),
      ]),
    ];
  }

  /** Other failures that the lists say would hit a supplier, each one a click away (FR-36). */
  #nextFailures(finished) {
    const first = sharedOnLists(finished);
    const next = finished.result.next_failures.filter((entry) => !first.includes(entry));
    if (next.length === 0) return []; // Never "nothing else can hit you": a list can't say that (BR-19).
    const isFromLists = Object.keys(onlyLists(finished)).length > 0;
    return [
      el("section", { class: "tm-panel tm-glass", "aria-labelledby": "next-title" }, [
        // Folded for the demo, where it isn't the next step. What the visitor typed a list for stays open.
        el("details", { class: "next", ...(isFromLists && { open: "open" }) }, [
          el("summary", {}, [
            el("h2", { class: "tm-title", id: "next-title" }, `Failures to check next: ${next.length}`),
          ]),
          el(
            "p",
            { class: "tm-body" },
            `From ${isFromLists ? "the lists you entered" : "the companies' own lists"}. A failure that isn't listed here can still hit you.`,
          ),
          el("ul", { class: "rows across", id: "next-failures" }, this.#failureRows(finished, next)),
        ]),
      ]),
    ];
  }

  #failureRows(finished, failures) {
    const lists = onlyLists(finished);
    const known = { ...knownAnswers(finished), ...lists };
    const nameOf = (host) => finished.names[host] ?? host;
    return failures.map((entry) => {
      const { effect, why } = nextFailureText(entry, nameOf, (host) => known[host]?.from === "user");
      const name = nameOf(entry.failure);
      const run = () => this.#drill.runNext(entry.failure);
      return el("li", {}, [
        companyRow(name, { text: effect, state: "bad" }),
        el("p", { class: "tm-body" }, why),
        entry.isThisDrill
          ? el("p", { class: "tm-body" }, "This is the failure in your drill.")
          : el(
              "button",
              {
                class: "in-text",
                type: "button",
                value: entry.failure,
                "aria-label": `Run this drill for ${name}`,
                onclick: run,
              },
              "Run this drill",
            ),
      ]);
    });
  }

  /** main.js has fetched the form by now, unless this is the visitor's first second on the page. */
  async #enterReading(finished, host, isOnlyList = false) {
    const { openReadingForm } = await import("./reading-view.js");
    openReadingForm(finished, host, {
      isOnlyList,
      readList: this.#readList,
      save: (reading) => this.#drill.enterReading(host, reading),
      remove: () => this.#drill.removeReading(host),
    });
  }

  #verdicts({ setup, finished, earlier }) {
    const verdict = this.#verdict(finished, isAbout(finished, setup), earlier === null);
    return earlier ? [verdict, this.#earlierVerdict(earlier)] : [verdict];
  }

  #verdict(finished, isCurrent, canSuggest) {
    const said = explain(finished, this.#doubtsAbout(finished.number));
    const { mark, setting, title, label, because, notes, askNext, models } = said;
    // Our made-up suppliers say nothing about a drill with the visitor's own.
    const isOwn = ![finished.main, finished.backup].every((host) => this.#samples.has(host));
    const another = isOwn
      ? null
      : this.#suppliers.find(({ host }) => host !== finished.main && host !== finished.backup);
    const gap = finished.result.ask_next
      .map(({ company }) => company)
      .find((host) => isOpenToReading(finished, host) && !finished.readings[host]?.answer);
    const button = (id, label, onclick, look = "tm-button") =>
      el("button", { class: look, type: "button", id, onclick }, label);
    const quiet = (id, label, onclick) => button(id, label, onclick, "tm-button tm-button-quiet");
    const tryAnother = () => {
      this.#drill.change({ backup: another.host });
      this.#drill.start();
    };
    return el(
      "section",
      {
        class: "verdict tm-panel tm-glass",
        id: "verdict",
        "data-mark": mark,
        "aria-labelledby": "verdict-title",
      },
      [
        ...(isCurrent
          ? []
          : [el("p", { class: "tm-tag stale" }, "You changed the drill. This verdict is about the one before")]),
        ...fromAnotherDay(finished),
        stepMark(3, "Verdict"),
        el("p", { class: "verdict-about" }, [shape(mark), about(finished, setting)]),
        el("h2", { class: "tm-display", id: "verdict-title", tabindex: -1 }, title),
        el("div", { class: "verdict-parts" }, [
          el("div", { class: "verdict-part" }, [...underTheHeadline(said, isCurrent), ...drawChain(finished)]),
          ...(because.length + notes.length > 0
            ? [
                el("div", { class: "verdict-part" }, [
                  el("h3", { class: "tm-label" }, "Why"),
                  ...because.map((reason) => el("p", { class: "tm-lead" }, reason)),
                  ...(notes.length > 0 ? [listOf("notes", notes)] : []),
                ]),
              ]
            : []),
          ...(askNext.length > 0
            ? [
                el("div", { class: "verdict-part" }, [
                  el("h3", { class: "tm-label" }, "What to ask next"),
                  listOf("ask-next", askNext),
                ]),
              ]
            : []),
        ]),
        el("div", { class: "actions" }, [
          ...(gap && isCurrent
            ? [
                quiet("fill-gap", `Enter what you know about ${finished.names[gap] ?? gap}`, () =>
                  this.#enterReading(finished, gap),
                ),
              ]
            : []),
          // After a "No" the next step is another backup. One main button at a time.
          ...(canSuggest && another
            ? [
                (label === "No" && isCurrent ? button : quiet)(
                  "try-another",
                  `Try ${another.name} as the backup`,
                  tryAnother,
                ),
              ]
            : []),
          ...(isOwn ? [] : [quiet("own-next", "Use my own suppliers", () => this.#useOwnSuppliers())]),
        ]),
        el(
          "p",
          { class: "tm-body limits" },
          `Fixed rules work this out from what the companies say${finished.result.readings_used.length > 0 ? " and what you entered" : ""}, without an AI model. It isn't a test of their systems.${models.length > 0 ? ` Our agents used ${list(models)}, and another model can find other things.` : ""}`,
        ),
      ],
    );
  }

  /** The verdict on the backup before this one, to compare (FR-33). */
  #earlierVerdict(earlier) {
    const said = explain(earlier, this.#doubtsAbout(earlier.number));
    const { mark, setting, title, because } = said;
    return el(
      "section",
      {
        class: "verdict tm-panel tm-glass",
        id: "earlier",
        "data-mark": mark,
        "aria-labelledby": "earlier-title",
      },
      [
        el("p", { class: "verdict-about" }, [shape(mark), about(earlier, setting)]),
        el("h2", { class: "tm-heading", id: "earlier-title" }, title),
        ...underTheHeadline(said),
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
    goTo(this.#stage.querySelector("h2"), this.#stage, this.#stage.querySelector("#card .actions") ?? undefined);
  }
}

/** The failures that would hit both suppliers by what the visitor entered, when that is all there is to say. */
function sharedOnLists({ readings, result }) {
  if (result.verdict !== "not_known" || Object.keys(readings).length === 0) return [];
  return result.next_failures.filter(({ hits }) => hits === "both");
}

/** A verdict that was kept is worked out again, but the answers under it are as old as the drill. */
function fromAnotherDay({ question }) {
  if (question.today === new Date().toISOString().slice(0, 10)) return [];
  return [el("p", { class: "tm-tag stale from-before" }, `From ${question.today}. Run it again for today's answers`)];
}

/** What the title depends on, the label with every cause of it (FR-99), and whose word it rests on (FR-27). */
function underTheHeadline({ condition, label, forYou, canCheck, causes, others, rests }, isCurrent = false) {
  const item = ({ label: leadsTo, text }) =>
    el("li", {}, [el("strong", { "data-label": leadsTo }, leadsTo), " ", el("span", {}, text)]);
  return [
    ...(condition ? [el("p", { class: "tm-title" }, condition)] : []),
    el("div", { class: "for-you", "data-label": label ?? "" }, [
      ...(label
        ? [el("p", { class: "tm-title answer" }, [`${FOR_YOU} `, el("strong", { "data-label": label }, label)])]
        : []),
      ...(forYou ? [el("p", { class: label ? "tm-body" : "tm-title", "data-part": "for-you" }, forYou)] : []),
      ...(canCheck && isCurrent
        ? [el("a", { class: "tm-button", id: "check-needs", href: "#challenge" }, "Let our agents check them")]
        : []),
      ...(causes.length > 0 ? [el("ul", { class: "causes", id: "causes" }, causes.map(item))] : []),
      ...(others.length > 0 ? [listOf("open-doubts", others)] : []),
    ]),
    ...(rests ? [el("p", { class: "tm-body rests" }, rests)] : []),
  ];
}

/** Both suppliers with the companies each one needs, and what each of those said (FR-24). */
function whoNeedsWhom(finished) {
  const { question, main, backup, names, result } = finished;
  const lists = onlyLists(finished);
  const answers = knownAnswers(finished);
  const said = (id) => {
    if (id === question.failure) return { text: "The company that fails", state: "bad" };
    return answerInShort(answers[id], question, id);
  };
  const needsTheFailed = (id) => companiesOn(answers[id]).some((listed) => listed.id === question.failure);
  const group = ({ for: purpose, any_of }) =>
    el("li", {}, [
      el("p", { class: "tm-body" }, any_of.length > 1 ? `One of these, for ${purpose}` : `For ${purpose}`),
      ...companiesOn({ needs: [{ any_of }] }).flatMap(({ id, name }) => [
        companyRow(names[id] ?? name, said(id)),
        ...(needsTheFailed(id)
          ? [el("p", { class: "tm-body" }, `It needs ${question.failure_name}, the company that fails.`)]
          : []),
      ]),
    ]);
  const supplier = (role, id) => {
    const groups = (answers[id]?.needs ?? lists[id]?.needs) || [];
    return el("li", { class: "supplier" }, [
      el("p", { class: "tm-label" }, role),
      companyRow(names[id] ?? id, said(id)),
      ...(lists[id] ? [el("p", { class: "tm-body" }, "You entered this list.")] : []),
      groups.length > 0
        ? el("ul", { class: "needs" }, groups.map(group))
        : el("p", { class: "tm-body" }, "We don't know which companies it needs."),
      ...(answers[id]?.needs_left_out
        ? [el("p", { class: "tm-body" }, "It says it needs others too, and doesn't name them here.")]
        : []),
    ]);
  };
  const shared = result.shared.map((id) => (id === question.failure ? question.failure_name : (names[id] ?? id)));
  return el("section", { class: "tm-panel tm-glass", "aria-labelledby": "needs-title" }, [
    stepMark(5, "Evidence"),
    el("h2", { class: "tm-title", id: "needs-title" }, "Who needs whom"),
    ...(shared.length > 0 ? [el("p", { class: "tm-body" }, `${list(shared)} is behind both suppliers.`)] : []),
    el("ul", { class: "suppliers", id: "needs" }, [supplier("Main supplier", main), supplier("Backup", backup)]),
  ]);
}

/**
 * Every answer, with its source, basis and date (FR-23). What the visitor entered stands beside what
 * the company said, and never in place of it.
 */
function whoSaidWhat(finished, titleId, enterReading) {
  const { question, answers, names, asked, readings } = finished;
  const known = knownAnswers(finished);
  const own = (host) => {
    if (!isOpenToReading(finished, host)) return [];
    const reading = readings[host];
    const name = names[host] ?? host;
    const button = (text, label) =>
      el("button", { class: "in-text", type: "button", "aria-label": label, onclick: () => enterReading(host) }, text);
    if (!reading) return [button("Enter what you know", `Enter what you know about ${name}`)];
    const said = reading.answer
      ? answerInShort(known[host], question, host).text.replace(", by your reading", "")
      : `It needs ${list(reading.needs.map((company) => company.name))}. Not what happens to it`;
    return [
      el("dl", { class: "facts tm-body", "data-reading": host }, [
        fact("You entered", el("strong", {}, said)),
        fact("Read", `${SOURCES_IN_WORDS[reading.source]}, ${reading.reviewed_on}`),
      ]),
      button("Change what you entered", `Change what you entered about ${name}`),
    ];
  };
  const entry = ([host, answer]) => {
    const { applies_to, basis, reviewed_on, note, detail } = answer;
    const wasAsked = Object.hasOwn(asked, host);
    const facts = [
      [
        wasAsked ? "Asked at" : "Address",
        el("a", { href: originOf(host), rel: "noreferrer", class: "tm-code host" }, host),
      ],
      ...(wasAsked ? [["Asked on", el("span", { class: "tm-num" }, dateAndTime(asked[host]))]] : []),
      ...(applies_to ? [["Covers", el("bdi", {}, `${applies_to.service}, plan: ${applies_to.plan}`)]] : []),
      ...(basis ? [["Based on", basis.type === "test" ? `A test on ${basis.tested_on}` : "Its own statement"]] : []),
      ...(reviewed_on ? [["Last reviewed", el("span", { class: "tm-num" }, reviewed_on)]] : []),
    ];
    // Why a site has no answers at all only helps the person who builds it. The checker tells them.
    const isBroken = detail && answer.missing !== "no format";
    // Folded, because every company has these. A company's note or a fault can be a warning, so it never is (FR-91).
    const open = [
      ...(note ? [["Its note", el("bdi", { dir: "auto" }, note)]] : []),
      ...(isBroken ? [["What was wrong", el("bdi", {}, detail)]] : []),
    ];
    const factsOf = (all) =>
      el(
        "dl",
        { class: "facts tm-body" },
        all.map(([term, value]) => fact(term, value)),
      );
    return el("li", {}, [
      companyRow(names[host] ?? host, answerInShort(answer, question, host)),
      ...(open.length > 0 ? [factsOf(open)] : []),
      el("details", { class: "source" }, [
        el("summary", { class: "tm-label" }, [
          "Source and date",
          el("span", { class: "tm-sr" }, ` of the answer from ${names[host] ?? host}`),
        ]),
        factsOf(facts),
      ]),
      ...own(host),
    ]);
  };
  return el("section", { class: "tm-panel tm-glass", "aria-labelledby": titleId }, [
    el("h2", { class: "tm-title", id: titleId }, "Who said what"),
    el("blockquote", { class: "question" }, questionText(question)),
    el("ul", { class: "rows across", id: "evidence" }, Object.entries(answers).map(entry)),
    el(
      "p",
      { class: "tm-body" },
      `The failure lasts ${duration(question.lasts_minutes)}. Times are counted from its start.`,
    ),
  ]);
}

const fact = (term, value) => el("div", {}, [el("dt", {}, term), el("dd", {}, [value].flat())]);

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
    question.failure_name === setup.failure_name &&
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
