// Draws the challenge panel under the verdict: the note, the approval cards, the replies and the
// doubts they leave open. It keeps no state of its own. The panel is one element that stays, so
// redrawing the drill around it never loses what the visitor is typing.

import { suppliersToChallenge } from "./challenge-facts.js";
import { hasQuestion } from "./challenges.js";
import { COMPANIES } from "./companies.js";
import { originOf } from "./core/host.js";
import { el, goTo, isInAssistant, stepMark } from "./dom.js";
import { networkText } from "./network.js";
import { aboutNeed, askYourself, dateAndTime, isNeed, modelName, shortConclusion, whyItStopped } from "./words.js";

const EXAMPLES = [
  "We must be switched on within an hour", // First, because only asking finds its answer.
  "We send about 60,000 codes an hour",
  "Our busiest time is Saturday night",
  "Codes must come from our own sender name",
];

const NOBODY_TO_ASK =
  "Here our AI agents would ask a supplier's own assistant whether it can really take over. They can question a company only once its site answers drills.";

export class ChallengePanel {
  element;
  #challenges;
  #assistant;
  #playRecording;
  #parts;
  #drill = /** @type {any} */ (null);
  #shown = { running: null, problem: null, entries: [] };

  /**
   * @param {{ challenges: import("./challenges.js").Challenges, assistant: import("./assistant.js").Assistant, playRecording: () => void }} options
   */
  constructor({ challenges, assistant, playRecording }) {
    this.#challenges = challenges;
    this.#assistant = assistant;
    this.#playRecording = playRecording;
    this.#build();
  }

  /** @param {{ finished: any, earlier: any } | null} drill The drill whose verdict is on the page. */
  show(drill) {
    this.#drill = drill;
    if (!drill?.finished) return;
    const state = this.#challenges.state;
    const { intro, note, alsoAsk, failure, ownNeeds, form, now, list, choice, supplier, whyNot, start, play } =
      this.#parts;

    const { finished } = drill;
    const names = (host) => finished.names[host] ?? host;
    const possible = suppliersToChallenge(finished);
    if (supplier.dataset.for !== possible.join()) {
      supplier.replaceChildren(...possible.map((host) => el("option", { value: host }, names(host))));
      supplier.dataset.for = possible.join();
    }
    choice.hidden = possible.length < 2;
    intro.textContent =
      possible.length === 0 ? NOBODY_TO_ASK : introduction(finished, names(supplier.value || finished.backup));
    if (note.value !== state.note) note.value = state.note;
    alsoAsk.checked = state.alsoAsk;
    failure.textContent = finished.question.failure_name;
    ownNeeds.hidden = possible.length === 0;

    form.hidden = state.running !== null;
    const reason = this.#assistant.whyNot(finished);
    start.disabled = reason !== "";
    whyNot.textContent = reason;
    play.hidden = !this.hasRecording;
    // Under such a verdict the next step is another backup, so this isn't the main button.
    start.classList.toggle("tm-button-quiet", hasFailed(finished));

    const wasFocused = this.element.contains(document.activeElement);
    const isNew = state.entries.length > 0 && state.entries[0].id !== this.#shown.entries[0]?.id && this.#shown.running;
    if (state.running !== this.#shown.running || state.problem !== this.#shown.problem) {
      now.replaceChildren(...this.#now(state, names, finished));
    }
    list.replaceChildren(...this.#entries(state.entries));
    this.#follow(state, { wasFocused, isNew });
    this.#shown = state;
  }

  /** The challenges whose full replies the visitor opened or closed. The list is drawn again after every change. @type {Map<string | number, boolean>} */
  #unfolded = new Map();

  /** Whether the site has a recorded challenge to play. */
  hasRecording = false;

  #build() {
    const note = el("input", {
      class: "tm-input",
      id: "note",
      maxlength: 200,
      autocomplete: "off",
      placeholder: "How much you send, when, or anything you can't do without",
      oninput: () => this.#challenges.setNote(note.value),
    });
    const supplier = el("select", { class: "tm-input", id: "challenged", onchange: () => this.show(this.#drill) });
    const choice = el("label", { class: "tm-field" }, ["Which supplier to ask", supplier]);
    const whyNot = el("p", { class: "tm-body", id: "why-not" });
    const start = el(
      "button",
      { class: "tm-button", type: "submit", id: "start-challenge", "aria-describedby": "why-not" },
      "Challenge this verdict",
    );
    const play = el(
      "button",
      {
        class: "tm-button tm-button-quiet",
        type: "button",
        id: "play-recording",
        onclick: () => this.#playRecording(),
      },
      "Play a recorded challenge",
    );
    const examples = EXAMPLES.map((text) =>
      el(
        "button",
        {
          class: "example",
          type: "button",
          onclick: () => {
            note.value = text;
            this.#challenges.setNote(text);
            note.focus();
          },
        },
        text,
      ),
    );
    const alsoAsk = el("input", {
      type: "checkbox",
      id: "also-ask",
      onchange: () => this.#challenges.setAlsoAsk(alsoAsk.checked),
    });
    const failure = el("bdi");
    const ownNeeds = el("div", { class: "own-needs" }, [
      el("label", { class: "tm-field" }, ["Anything about how you use them?", note]),
      el("div", { class: "examples" }, [el("span", { class: "tm-body" }, "For example"), ...examples]),
      el("label", { class: "choice tm-body" }, [
        alsoAsk,
        el("span", {}, [el("span", {}, ["Also ask if they can switch you on while ", failure, " is down"])]),
      ]),
    ]);
    const form = el("form", { class: "challenge-form", id: "challenge-form" }, [
      ownNeeds,
      el("div", { class: "send" }, [
        choice,
        el("div", { class: "actions" }, [start, play]),
        whyNot,
        el(
          "p",
          { class: "tm-body" },
          "This part uses an AI model. Our agents read your note, and a question can repeat part of it. You see every question before it is sent.",
        ),
      ]),
    ]);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.#assistant.challenge(this.#drill.finished, supplier.value);
    });

    const intro = el("p", { class: "tm-body" });
    const now = el("div", { class: "now", id: "challenge-now" });
    const list = el("div", { class: "doubts", id: "doubts" });
    const status = el("p", { class: "tm-sr", role: "status", id: "challenge-status" });
    this.element = el(
      "section",
      { class: "challenge tm-panel tm-glass", id: "challenge", "aria-labelledby": "challenge-title" },
      [
        stepMark(4, "Challenge"),
        el("h2", { class: "tm-title", id: "challenge-title", tabindex: -1 }, "Challenge this verdict"),
        intro,
        now,
        list,
        form,
        status,
      ],
    );
    this.#parts = {
      intro,
      note,
      alsoAsk,
      failure,
      ownNeeds,
      form,
      now,
      list,
      choice,
      supplier,
      whyNot,
      start,
      play,
      status,
    };
  }

  // --- What is happening now ---------------------------------------------------------------------

  #now({ running, problem }, names, finished) {
    if (running) return [this.#running(running, names, finished)];
    // A problem belongs to one verdict. After another drill it says nothing useful.
    if (!problem || problem.number !== finished.number) return [];
    return [this.#problem(problem, names, finished)];
  }

  #running({ card, replies, needs, leftOut, again }, names, finished) {
    const stop = el(
      "button",
      {
        class: "tm-button tm-button-quiet",
        type: "button",
        id: "stop-challenge",
        onclick: () => this.#assistant.stop(),
      },
      "Stop the challenge",
    );
    return el("div", { class: "running" }, [
      ...(again ? [el("p", { class: "tm-body", id: "started-again" }, startedAgain(again))] : []),
      ...needList(needs, leftOut, names),
      ...(replies.length > 0 ? [replyList(replies, names)] : []),
      card
        ? this.#card(card, replies.length > 0, names, networkText(finished.networks[card.host]))
        : el("p", { class: "tm-tag", "data-state": "active" }, doing(replies, names)),
      el("div", { class: "actions" }, [stop]),
    ]);
  }

  /** One company, one whole question. There is no "always" (FR-12). */
  #card({ host, question, isFree, company }, isSecond, names, whichAssistant) {
    const name = names(host);
    const answer = (approved) => () => this.#assistant.answerCard(approved);
    return el("section", { class: "tm-card tm-solid ask-card", id: "challenge-card", "aria-labelledby": "ask-title" }, [
      el("h3", { class: "tm-title", id: "ask-title", tabindex: -1 }, [
        `May we ask `,
        el("bdi", {}, name),
        "'s assistant?",
      ]),
      el("span", { class: "tm-code host" }, host),
      el("blockquote", { class: "question", id: "ask-question" }, question),
      el(
        "p",
        { class: "tm-body" },
        isSecond
          ? "The first reply depends on this company. It gets only this question, and we don't tell it which supplier relies on it."
          : "It gets only this question, and can see that this site is asking. We don't tell it who you are or who your other supplier is.",
      ),
      ...(whichAssistant ? [el("p", { class: "tm-body", id: "which-assistant" }, whichAssistant)] : []),
      el(
        "p",
        { class: "tm-body", id: "who-pays" },
        isFree
          ? `Its assistant runs on this site's free AI allowance${company ? `, at ${company}` : ""}. It costs you nothing.`
          : "Its assistant runs on your own AI key, so you pay for its answer.",
      ),
      el("div", { class: "actions" }, [
        el("button", { class: "tm-button", type: "button", id: "ask-yes", onclick: answer(true) }, `Ask ${name}`),
        el(
          "button",
          { class: "tm-button tm-button-quiet", type: "button", id: "ask-no", onclick: answer(false) },
          "Don't ask",
        ),
      ]),
    ]);
  }

  #problem(problem, names, finished) {
    const { text, help } = whyItStopped(problem);
    const supplier = suppliersToChallenge(finished)[0] ?? finished.backup;
    return el("div", { class: "tm-card tm-solid problem", id: "challenge-problem" }, [
      el("h3", { class: "tm-title", tabindex: -1 }, text || "Our agents asked nobody."),
      ...(help ? [this.#help(help)] : []),
      ...(help
        ? [
            el("h4", { class: "tm-label" }, "Ask these yourself"),
            el(
              "ul",
              { class: "tm-body points" },
              askYourself(names(supplier)).map((line) => el("li", {}, line)),
            ),
          ]
        : []),
    ]);
  }

  /** The two ways on when the free model can't be used: the visitor's own key, or the recording. */
  #help(help) {
    const settings = el(
      "a",
      { class: "in-text", href: "#ai-key" },
      help === "own key" ? "Check or delete your key" : "Use your own AI key",
    );
    return el("p", { class: "tm-body" }, [
      settings,
      ...(this.hasRecording
        ? [
            ", or ",
            el(
              "button",
              { class: "in-text", type: "button", onclick: () => this.#playRecording() },
              "play a recorded challenge",
            ),
          ]
        : []),
      ". Drills never need an AI model, so they still work.",
    ]);
  }

  // --- What challenges have found ----------------------------------------------------------------

  #entries(entries) {
    const { finished, earlier } = this.#drill;
    const onPage = [finished, earlier].filter(Boolean);
    const drillOf = (entry) => onPage.find((drill) => drill.number === entry.number);
    const current = entries.filter((entry) => entry.number === finished.number);
    const others = entries.filter((entry) => entry.number !== finished.number);
    const draw = (entry) =>
      this.#entry(entry, drillOf(entry) ?? finished, entry.number === finished.number, Boolean(drillOf(entry)));
    return [
      ...current.map(draw),
      ...(others.length > 0
        ? [
            el("details", { class: "others", id: "other-doubts", open: "" }, [
              el("summary", { class: "tm-label" }, "About an earlier verdict"),
              ...others.map(draw),
            ]),
          ]
        : []),
    ];
  }

  #entry(entry, { names: known }, isCurrent, isOnPage) {
    const names = (host) => known[host] ?? host;
    const isOpen = entry.status === "open";
    const { text: stopped, help } = whyItStopped(entry);
    return el(
      "article",
      { class: "tm-card tm-solid doubt", "data-status": entry.status, "aria-labelledby": `doubt-${entry.id}` },
      [
        el("h3", { class: "tm-title", id: `doubt-${entry.id}`, tabindex: -1 }, title(entry, names)),
        ...(isCurrent ? [] : [el("p", { class: "tm-tag" }, "About an earlier verdict")]),
        ...(entry.note ? [el("p", { class: "tm-body" }, `You said: "${entry.note}"`)] : []),
        ...needList(entry.needs, entry.leftOut, names),
        ...(entry.replies.length > 0 ? [this.#fullReplies(entry, names)] : []),
        ...entry.notAsked.map((refused) => notAsked(refused, names)),
        ...(stopped ? [el("p", { class: "tm-body stopped" }, stopped), ...(help ? [this.#help(help)] : [])] : []),
        ...whatItComesTo(entry, names),
        ...(hasQuestion(entry) && isOnPage ? [this.#closing(entry, isOpen)] : []),
      ],
    );
  }

  /** Folded, because the needs above already have each company's words. Open where the page says to read them. */
  #fullReplies({ id, needs, replies }, names) {
    const isToRead = needs.some(({ status, isMisquoted }) => isMisquoted || status === "says so");
    const count = { 1: "the full reply", 2: "both replies" }[replies.length] ?? `all ${replies.length} replies`;
    const details = el("details", { class: "full-replies" }, [
      el("summary", { class: "tm-label" }, `Read ${count}, word for word`),
      replyList(replies, names),
    ]);
    details.open = this.#unfolded.get(id) ?? isToRead;
    details.querySelector("summary").addEventListener("click", () => this.#unfolded.set(id, !details.open));
    return details;
  }

  /** Only these buttons can close a doubt (FR-62). */
  #closing({ id, status }, isOpen) {
    const button = (label, onclick) =>
      el("button", { class: "tm-button tm-button-quiet", type: "button", onclick }, label);
    const close = (as) => () => this.#challenges.close(id, as);
    if (!isOpen) {
      return el("div", { class: "actions closing" }, [
        el(
          "p",
          { class: "tm-body" },
          status === "settled" ? "You marked this as settled." : "You said this rules it out for you.",
        ),
        button("Open it again", () => this.#challenges.reopen(id)),
      ]);
    }
    return el("div", { class: "actions closing" }, [
      button("It's settled", close("settled")),
      button("It rules it out for us", close("ruled out")),
    ]);
  }

  // --- Focus and announcements -------------------------------------------------------------------

  #follow({ running, problem, entries }, { wasFocused, isNew }) {
    const { status, now, list } = this.#parts;
    const before = this.#shown;
    const say = (text) => {
      status.textContent = text;
    };
    if (running) {
      if (running.card && running.card !== before.running?.card) {
        say("");
        return goTo(now.querySelector("#ask-title"), now, now.querySelector(".actions"));
      }
      const isNewStart = running.again && running.again !== before.running?.again;
      const names = (host) => this.#drill.finished.names[host] ?? host;
      say(isNewStart ? startedAgain(running.again) : doing(running.replies, names));
      // The button that started it can be far below, under the doubts of an earlier challenge.
      if (!before.running) return goTo(now.querySelector("#stop-challenge"), now);
      if (running !== before.running && wasFocused && !document.activeElement?.closest("#challenge")) {
        now.querySelector("#stop-challenge")?.focus({ preventScroll: true });
      }
      return;
    }
    if (isNew) {
      say("The challenge is done. The verdict hasn't changed.");
      const newest = list.querySelector("article");
      return goTo(newest.querySelector("h3"), newest);
    }
    const title = problem !== before.problem && now.querySelector("#challenge-problem h3");
    if (title) {
      say(isInAssistant() ? title.textContent : ""); // Otherwise the focus moves there and reads it.
      return goTo(title, now);
    }
    const changed = entries.find((entry) =>
      before.entries.some((old) => old.id === entry.id && old.status !== entry.status),
    );
    if (changed && !isInAssistant())
      list.querySelector(`#doubt-${CSS.escape(changed.id)}`)?.focus({ preventScroll: true });
  }
}

function introduction({ result, backup }, name) {
  const isGoodNews = result.verdict === "holds" || result.verdict === "not_needed";
  const start = isGoodNews
    ? "Staying up isn't the same as being able to take over."
    : "A drill only covers whether they stay up.";
  const whose = result.verdict === "holds" && name === backup ? "the backup's" : `${name}'s`;
  const lowers = hasFailed({ result })
    ? "This backup already fails this drill, and our agents can't change that."
    : "What our agents find can lower this answer, but never raise it.";
  return `${start} Two AI agents of ours take each need in your note to ${whose} own assistant, and to the company behind it if the reply depends on one. ${lowers}`;
}

/** Whether the fixed rules alone say that this backup won't do. */
const hasFailed = ({ result }) => result.verdict === "dont_count" || result.verdict === "fails_too";

const startedAgain = ({ from, to }) =>
  `The free AI at ${from} stopped, so our agents are starting again with the one at ${to}. You approve each question again.`;

/** What the agents are doing, worked out from what has come back. */
function doing(replies, names) {
  const last = replies.at(-1);
  if (!last) return "Our agents are reading what you need";
  if (last.reply === null) return `Waiting for ${names(last.host)}'s assistant`;
  return `Our agents are reading what ${names(last.host)} said`;
}

function title({ status, supplier, replies, notAsked: refused }, names) {
  if (status === "settled") return "Settled";
  if (status === "ruled out") return `You ruled out ${names(supplier)}`;
  if (replies.some(({ reply }) => reply !== null)) return "Open doubt";
  return replies.length + refused.length > 0 ? "Still to ask" : "Nothing was asked";
}

/**
 * Each need of the visitor and how far it got. A yes or no has the company's own sentence, which code found
 * in its reply. Shown before anyone is asked too, so that a wrong split can be seen in time (FR-68).
 */
function needList(all, leftOut, names) {
  const needs = all.filter(isNeed);
  if (needs.length === 0) return [];
  const item = (need) => {
    const { label, said, quote, note } = aboutNeed(need, names);
    return el("li", { class: "need", "data-status": need.status }, [
      el("p", { class: "tm-lead" }, need.text),
      el("p", { class: "tm-tag" }, label),
      ...(need.by === null
        ? []
        : [el("p", { class: "tm-body" }, quote ? [`${said}: `, el("q", {}, quote)] : `${said}.`)]),
      ...(note ? [el("p", { class: "tm-body" }, note)] : []),
    ]);
  };
  return [
    el("h4", { class: "tm-label" }, needs.length === 1 ? "What you need" : "What you need, one by one"),
    el("ul", { class: "need-list" }, needs.map(item)),
    ...(leftOut.length > 0
      ? [el("p", { class: "tm-body" }, `Not taken for a need, so nobody is asked about it: "${leftOut.join('", "')}".`)]
      : []),
  ];
}

/** What each company said, word for word, with its name and what it can do to the answer (FR-62). */
export function replyList(replies, names) {
  return el(
    "ol",
    { class: "replies" },
    replies.map(({ host, question, asked_at, reply }) =>
      el("li", { class: "reply" }, [
        el("p", { class: "tm-body asked" }, [
          el("strong", {}, [el("bdi", {}, names(host))]),
          " was asked: ",
          el("q", {}, question),
        ]),
        el("p", { class: "tm-body asked-at" }, [
          `Asked${asked_at ? ` on ${dateAndTime(asked_at)}` : ""}, at `,
          el("span", { class: "tm-code host" }, host),
        ]),
        reply === null
          ? el("p", { class: "tm-body no-reply" }, "No reply.")
          : el("blockquote", { class: "said", dir: "auto" }, reply),
        ...(reply === null
          ? []
          : [
              el("p", { class: "tm-tag" }, "Said in chat. It can only lower the answer"),
              el("p", { class: "tm-body" }, [
                "Written by an AI model, not by a person there. It can know more than ",
                published(host, names),
                ".",
              ]),
            ]),
      ]),
    ),
  );
}

/** Where to check a reply. Only our own samples are sure to have their facts at one address. */
function published(host, names) {
  const hasFacts = COMPANIES.some((company) => company.host === host);
  return el(
    "a",
    {
      class: "in-text",
      href: `${originOf(host)}/${hasFacts ? "facts.json" : ""}`,
      target: "_blank",
      rel: "noopener noreferrer",
    },
    [el("bdi", {}, names(host)), hasFacts ? "'s published facts" : "'s own site"],
  );
}

function notAsked({ host, question, by, why }, names) {
  const reason = by === "visitor" ? "Not asked. You chose not to." : `Not asked, because ${why}.`;
  return el("div", { class: "reply" }, [
    el("p", { class: "tm-body asked" }, [el("strong", {}, [el("bdi", {}, names(host))]), ": ", el("q", {}, question)]),
    el("p", { class: "tm-body no-reply" }, reason),
  ]);
}

/** Written by code from the needs above, so it can't say more than the companies did. */
function whatItComesTo(entry, names) {
  if (entry.replies.length === 0) return [];
  return [
    el("div", { class: "comes-to" }, [
      el("h4", { class: "tm-label" }, "What it comes to"),
      el("p", { class: "tm-body words" }, shortConclusion(entry, names)),
      el("p", { class: "tm-body" }, [
        "This page wrote these lines from the needs above, without an AI model. AI agents asked the questions and read the replies.",
        ...(entry.model ? [" Model: ", el("span", { class: "tm-code" }, modelName(entry.model, entry.company))] : []),
      ]),
    ]),
  ];
}
