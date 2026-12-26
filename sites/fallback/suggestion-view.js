// Draws the drill that the assistant suggests, with the button that starts it. It sits above the chat,
// because that is where the visitor is.

import { el } from "./dom.js";
import { proposalText } from "./words.js";

export class SuggestionCard {
  #page;
  #box;
  #nameOf;
  #accept;
  #decline;
  #shown = null;

  /**
   * @param {Document} page
   * @param {{ nameOf: (setup: import("./drill.js").Setup, field: string) => string, accept: () => void, decline: () => void }} options
   *   `accept` and `decline` are what the two buttons do.
   */
  constructor(page, { nameOf, accept, decline }) {
    this.#page = page;
    this.#box = page.querySelector("#suggestion");
    this.#nameOf = nameOf;
    this.#accept = accept;
    this.#decline = decline;
  }

  /** @param {{ proposal: object | null, setup: import("./drill.js").Setup }} state The drill's. */
  show({ proposal, setup }) {
    if (proposal === this.#shown) return;
    this.#shown = proposal;
    this.#box.replaceChildren(...(proposal ? [this.#card(proposalText(proposal, setup, this.#nameOf))] : []));
    const title = this.#box.querySelector("h3");
    title?.focus({ preventScroll: true });
    if (title) this.#box.scrollIntoView({ block: "start" }); // Its button must fit on a phone as well.
  }

  #card({ drill, changes, notes }) {
    const decline = () => {
      this.#decline();
      this.#page.querySelector("#ns-input")?.focus();
    };
    const points = (id, items) =>
      items.length === 0
        ? []
        : [
            el(
              "ul",
              { class: "tm-body points", id },
              items.map((item) => el("li", {}, item)),
            ),
          ];
    return el("section", { class: "suggestion tm-panel tm-glass", "aria-labelledby": "suggestion-title" }, [
      el("h3", { class: "tm-title", id: "suggestion-title", tabindex: -1 }, "Run this drill?"),
      el("p", { class: "tm-lead", id: "suggested-drill" }, drill),
      ...(changes.length > 0 ? [el("p", { class: "tm-label" }, "What changes"), ...points("changes", changes)] : []),
      ...points("rounded", notes),
      el(
        "p",
        { class: "tm-body" },
        "The assistant suggested this, and may have misread you. Nothing has changed yet, and you still approve every company before it is asked.",
      ),
      el("div", { class: "actions" }, [
        el(
          "button",
          { class: "tm-button", type: "button", id: "suggestion-yes", onclick: this.#accept },
          "Run this drill",
        ),
        el(
          "button",
          { class: "tm-button tm-button-quiet", type: "button", id: "suggestion-no", onclick: decline },
          "No, leave it",
        ),
      ]),
    ]);
  }
}
