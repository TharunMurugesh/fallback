// The frame around the page: which tab is open, the side bar, and the verdict in the top bar. It
// knows nothing about how a drill works, and only repeats what the drill's state says.

import { doubtsAbout } from "./challenges.js";
import { explain, splitHeadline } from "./words.js";

const TITLE = "Fallback: will your backup fail too?";
const MARK = { holds: "good", not_needed: "good", fails_too: "bad", dont_count: "bad", not_known: "" };

export class Shell {
  #page;
  #panel;
  #views;
  #tabs;
  #open = null;
  /** How far down each tab was, so coming back to one doesn't lose the place. */
  #places = new Map();

  constructor(page) {
    this.#page = page;
    this.#panel = page.querySelector("#panel");
    this.#views = [...page.querySelectorAll("[data-view]")];
    this.#tabs = [...page.querySelectorAll("#tabs a")];
    page.defaultView.addEventListener("hashchange", () => this.#follow());
    this.#follow();
    this.#startSidebar();
  }

  /** Repeats what happens on the drill's tab in the bar, because that is hidden behind another tab. */
  show({ phase, finished }, { running, entries }) {
    const chip = this.#page.querySelector("#bar-verdict");
    const [text, mark] = {
      setup: () => ["", ""],
      card: () => ["Drill: waiting for your approval", "active"],
      asking: () => ["Drill: asking the companies", "active"],
      done: () => {
        if (running)
          return [running.card ? "Challenge: waiting for your approval" : "Challenge: agents at work", "active"];
        const said = explain(finished, doubtsAbout(entries, finished.number));
        const { verdict, isRuledOut, isUnsettled, headline, doubtCount } = said;
        const text = [splitHeadline(headline)[0], doubtCount].filter(Boolean).join(", ");
        return [`Verdict: ${text}`, isRuledOut || (isUnsettled && MARK[verdict] === "good") ? "" : MARK[verdict]];
      },
    }[phase]();
    chip.hash = phase === "done" && running ? "#challenge" : "#stage";
    chip.textContent = text;
    chip.dataset.state = mark;
    chip.hidden = text === "";
  }

  /** Opens the tab that holds an element, at once. A link would only do it after the click has been handled. */
  open(id) {
    this.#page.location.hash = id;
    this.#follow();
  }

  /** The runtime puts the address back after a sign-in, and the browser doesn't tell the page about that. */
  followAddress() {
    this.#follow();
  }

  /** Opens the tab that holds the element in the address, such as #how or #verdict. */
  #follow() {
    const id = this.#page.location.hash.slice(1);
    const target = this.#page.getElementById(id);
    const view = target?.closest("[data-view]") ?? this.#views[0];
    if (view !== this.#open) this.#show(view);
    if (target && target !== view) {
      target.querySelector("details")?.setAttribute("open", "");
      target.scrollIntoView({ block: "start" });
    }
  }

  #show(view) {
    const isFirst = this.#open === null;
    if (!isFirst) this.#places.set(this.#open, this.#panel.scrollTop);
    for (const other of this.#views) other.hidden = other !== view;
    for (const tab of this.#tabs) {
      if (tab.hash === `#${view.id}`) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }
    const { view: name } = view.dataset;
    this.#page.querySelector("#bar-title").textContent = name;
    this.#page.title = view === this.#views[0] ? TITLE : `${name} | Fallback`;
    this.#page.body.dataset.tab = view.id;
    this.#open = view;
    this.#panel.scrollTop = this.#places.get(view) ?? 0;
    if (!isFirst) view.querySelector("h1, h2").focus({ preventScroll: true });
  }

  #startSidebar() {
    const root = this.#page.documentElement;
    const button = this.#page.querySelector("#collapse");
    const describe = () => {
      const isOpen = root.dataset.sidebar !== "closed";
      button.querySelector(".label").textContent = isOpen ? "Collapse" : "Expand";
      button.title = button.textContent.trim();
      // With the words gone, a pointer still gets each icon's name.
      for (const tab of this.#tabs) tab.title = isOpen ? "" : tab.textContent.trim();
    };
    button.addEventListener("click", () => {
      root.dataset.sidebar = root.dataset.sidebar === "closed" ? "open" : "closed";
      describe();
      try {
        localStorage.setItem("sidebar", root.dataset.sidebar);
      } catch {
        // Storage is blocked. The choice lasts until the page is loaded again.
      }
    });
    describe();
  }
}
