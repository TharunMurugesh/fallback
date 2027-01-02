import { doubtsAbout } from "./challenges.js";
import { explain } from "./words.js";

const TITLE = "Fallback: will your backup fail too?";
const WITHIN_REACH = {
  setup: ["setup"],
  card: ["setup", "ask"],
  asking: ["setup", "ask"],
  done: ["setup", "verdict", "challenge", "evidence", "report"],
};
const MARK = { holds: "good", not_needed: "good", fails_too: "bad", dont_count: "bad" };

export class Shell {
  #page;
  #panel;
  #views;
  #tabs;
  #steps;
  /** @type {Map<any, string>} */
  #targets;
  #open = null;
  #places = new Map();

  constructor(page) {
    this.#page = page;
    this.#panel = page.querySelector("#panel");
    this.#views = [...page.querySelectorAll("[data-view]")];
    this.#tabs = [...page.querySelectorAll("#tabs a")];
    this.#steps = [...page.querySelectorAll("[data-step]")];
    this.#targets = new Map(this.#steps.map((step) => [step, step.hash.slice(1)]));
    let isDue = false;
    this.#panel.addEventListener(
      "scroll",
      () => {
        if (isDue) return;
        isDue = true;
        requestAnimationFrame(() => {
          isDue = false;
          this.#markStep();
        });
      },
      { passive: true },
    );
    page.defaultView.addEventListener("hashchange", () => this.#follow());
    this.#follow();
    this.#startSidebar();
  }

  show({ phase, finished }, { running, entries }) {
    this.#showSteps(phase);
    const chip = this.#page.querySelector("#bar-verdict");
    const [text, mark] = {
      setup: () => ["", ""],
      card: () => ["Drill: waiting for your approval", "active"],
      asking: () => ["Drill: asking the companies", "active"],
      done: () => {
        if (running)
          return [running.card ? "Challenge: waiting for your approval" : "Challenge: agents at work", "active"];
        const { mark, label, verdict } = explain(finished, doubtsAbout(entries, finished.number));
        const text = label ? `Works for you? ${label}` : verdict === "holds" ? "Stays up" : "Backup not needed";
        return [text, MARK[mark] ?? ""];
      },
    }[phase]();
    chip.hash = phase === "done" && running ? "#challenge" : "#stage";
    chip.textContent = text;
    chip.dataset.state = mark;
    chip.hidden = text === "";
  }

  #showSteps(phase) {
    const reach = WITHIN_REACH[phase];
    const furthest = this.#steps.findIndex(({ dataset }) => dataset.step === reach.at(phase === "done" ? 1 : -1));
    for (const [index, step] of this.#steps.entries()) {
      const isWithinReach = reach.includes(step.dataset.step);
      if (isWithinReach) step.setAttribute("href", `#${this.#targets.get(step)}`);
      else step.removeAttribute("href");
      step.toggleAttribute("data-done", index < furthest);
    }
    this.#markStep();
  }

  #markStep() {
    const shown = this.#steps.filter((step) => step.hasAttribute("href"));
    const now = shown.length > 1 ? this.#stepOnScreen(shown) : shown[0];
    if (now?.hasAttribute("aria-current")) return;
    for (const step of this.#steps) step.removeAttribute("aria-current");
    now?.setAttribute("aria-current", "step");
  }

  #stepOnScreen(shown) {
    const { scrollTop, scrollHeight, clientHeight } = this.#panel;
    const line = this.#panel.getBoundingClientRect().top + clientHeight * 0.4;
    const isAtEnd = scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 2;
    const passed = shown.filter(
      (step) => this.#page.getElementById(this.#targets.get(step))?.getBoundingClientRect().top <= line,
    );
    return isAtEnd ? shown.at(-1) : (passed.at(-1) ?? shown[0]);
  }

  open(id) {
    this.#page.location.hash = id;
    this.#follow();
  }

  followAddress() {
    this.#follow();
  }

  #follow() {
    const id = this.#page.location.hash.slice(1);
    const target = this.#page.getElementById(id);
    const view = target?.closest("[data-view]") ?? this.#views[0];
    const isNewTab = view !== this.#open;
    if (isNewTab) this.#show(view);
    if (target && target !== view) {
      target.querySelector("details")?.setAttribute("open", "");
      target.scrollIntoView({ block: "start", behavior: isNewTab ? "instant" : "auto" });
    }
  }

  #show(view) {
    const isFirst = this.#open === null;
    if (!isFirst) this.#places.set(this.#open, this.#panel.scrollTop);
    for (const other of this.#views) other.toggleAttribute("data-open", other === view);
    const own = `#${view.dataset.tab ?? view.id}`;
    for (const tab of this.#tabs) {
      if (tab.hash === own) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }
    const { view: name } = view.dataset;
    this.#page.querySelector("#bar-title").textContent = name;
    this.#page.title = view === this.#views[0] ? TITLE : `${name} | Fallback`;
    this.#page.body.dataset.tab = view.id;
    this.#open = view;
    this.#panel.scrollTo({ top: this.#places.get(view) ?? 0, behavior: "instant" });
    if (!isFirst) this.#markStep();
    if (!isFirst) view.querySelector("h1, h2").focus({ preventScroll: true });
  }

  #startSidebar() {
    const root = this.#page.documentElement;
    const button = this.#page.querySelector("#collapse");
    const describe = () => {
      const isOpen = root.dataset.sidebar !== "closed";
      button.querySelector(".turn").textContent = isOpen ? "Collapse" : "Expand";
      button.title = button.textContent.trim();
      const named = [...this.#tabs, ...this.#page.querySelectorAll(".tools > *")];
      for (const entry of named) entry.title = isOpen ? "" : entry.textContent.trim();
    };
    button.addEventListener("click", () => {
      root.dataset.sidebar = root.dataset.sidebar === "closed" ? "open" : "closed";
      describe();
      try {
        localStorage.setItem("sidebar", root.dataset.sidebar);
      } catch {}
    });
    describe();
  }
}
