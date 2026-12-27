// The only file that starts the challenge runtime, and the only one that starts a challenge in it.
// The runtime is large and drills don't need it, so it loads once the page is usable, and a failure
// here leaves the rest working (QR-03). It never edits the runtime's files.

import { Challenger } from "./challenge.js";
import { suppliersToChallenge, whoToChallenge } from "./challenge-facts.js";
import { TICKET_HEADER } from "./guard.js";
import { missingParts } from "./runtime-parts.js";
import { conclusion } from "./words.js";

const EMPTY = {
  handover: "",
  replies: [],
  notAsked: [],
  needs: [],
  leftOut: [],
  modelCalls: 0,
  model: "",
};
// The runtime suggests a Google model that allows about 20 requests a day on a free key. A challenge needs 9.
const GOOGLE = { name: "Google AI Studio", model: "models/gemini-3.5-flash-lite" };

export class Assistant {
  /** @type {"loading" | "ready" | "failed"} */
  status = "loading";
  #page;
  #challenges;
  #onChange;
  #engine = /** @type {any} */ (null);
  #challenger = /** @type {any} */ (null);
  /** The chat's own turns that are still going. */
  #chats = new Set();
  #answerCard = null;
  /** What the free model's proxy set aside for the challenge that is running. */
  #ticket = /** @type {string | null} */ (null);
  #checking = new AbortController();

  /**
   * @param {Document} page
   * @param {{ challenges: import("./challenges.js").Challenges, onChange: () => void }} options
   */
  constructor(page, { challenges, onChange }) {
    this.#page = page;
    this.#challenges = challenges;
    this.#onChange = onChange;
  }

  async load() {
    const line = this.#page.querySelector("#assistant-status");
    try {
      const [{ boot }, { API_KEY_PROVIDERS }, keys] = await Promise.all([
        import("./runtime/index.js"),
        import("./runtime/ui.js"),
        import("./runtime/byok.js"),
      ]);
      const google = API_KEY_PROVIDERS.find(({ name }) => name === GOOGLE.name);
      if (google) google.model = GOOGLE.model;

      const { engine, trace } = await boot("#assistant");
      const missing = missingParts(engine);
      if (missing.length > 0) {
        this.#page.querySelector("#assistant").inert = true;
        throw new Error(`The runtime has no ${missing.join(", ")}, so the assistant stays off`);
      }
      this.#engine = engine;
      trace.addEventListener("event", ({ detail }) => this.#followChat(detail));
      this.#challenger = new Challenger(engine, {
        showCard: (card) => this.#showCard(card),
        onProgress: (progress) => this.#challenges.progress(progress),
        onIdle: () => {
          this.#giveBack();
          this.#update();
        },
      });
      this.#offerToDelete(keys);
      this.status = "ready";
      line.textContent = "";
    } catch (error) {
      console.error(error);
      this.status = "failed";
      line.textContent = "The assistant couldn't load. Drills work without it.";
    }
    this.#update();
  }

  /** Why no challenge can start now, or "" when one can. */
  whyNot(finished) {
    if (suppliersToChallenge(finished).length === 0) {
      return "Neither supplier answered this drill and has an assistant, so there is nobody to ask.";
    }
    if (this.status === "loading") return "The assistant is still loading.";
    if (this.status === "failed")
      return "The assistant couldn't load, so nobody can be asked. Loading the page again may help.";
    if (this.#challenger.busy) return "The last challenge is still ending. This takes a few seconds.";
    if (this.#chats.size > 0) return "The assistant is answering you in its own tab. Wait until it's done.";
    return "";
  }

  /**
   * Runs one challenge of a verdict. What it finds goes to challenges.js. It never rejects.
   * @param {any} finished The drill it is about.
   * @param {string} [chosen] The supplier to ask.
   */
  async challenge(finished, chosen) {
    if (this.#challenges.state.running || this.whyNot(finished)) return;
    const companies = whoToChallenge(finished, chosen);
    const about = { number: finished.number, supplier: companies.supplier.host };
    const { note } = this.#challenges.state;
    this.#checking = new AbortController();
    this.#challenges.begin(about);
    this.#update();

    const outcome = await this.#run(companies, note);
    const date = new Date().toISOString().slice(0, 10);
    const model = outcome.model || (outcome.modelCalls > 0 ? this.#ownModel() : "");
    const entry = { id: crypto.randomUUID(), ...about, note, date, ...outcome, model };
    this.#challenges.finish(entry);
    if (!outcome.stopped) this.#addToChat(conclusion(entry, (host) => finished.names[host] ?? host));
    this.#update();
  }

  /** Ends the challenge at once, for the visitor or because the drill has changed. */
  stop() {
    this.#checking.abort();
    this.#challenger?.stop();
    this.#answerCard?.(false);
  }

  /** The visitor's answer to the card. */
  answerCard(approved) {
    this.#answerCard?.(approved);
  }

  async #run(companies, note) {
    const { signal } = this.#checking;
    try {
      if (!(await this.#setAside(signal))) return { ...EMPTY, stopped: "too few calls", error: null };
    } catch (error) {
      if (!signal.aborted) console.error(error);
      return { ...EMPTY, stopped: signal.aborted ? "user" : "unreachable", error: null };
    }
    return this.#challenger.run(companies, note, this.#ticket);
  }

  /**
   * Sets aside all that a challenge can use, so that one that starts can't run out (FR-67). Only our own
   * proxy has a limit of ours. With the visitor's own key there is nothing to set aside.
   */
  async #setAside(signal) {
    const { publisherFunded, baseUrl } = this.#engine.top.llm;
    if (!publisherFunded) return true;
    const response = await fetch(`${baseUrl}/challenge`, { method: "POST", signal, cache: "no-store" });
    if (!response.ok) throw new Error(`The free model's proxy answered ${response.status}`);
    this.#ticket = (await response.json()).ticket ?? null;
    return this.#ticket !== null;
  }

  /** Lets the visitor use the rest today. If this doesn't arrive, the proxy does it after 10 minutes. */
  #giveBack() {
    if (!this.#ticket) return;
    const headers = { [TICKET_HEADER]: this.#ticket };
    this.#ticket = null;
    const { baseUrl } = this.#engine.top.llm;
    fetch(`${baseUrl}/challenge`, { method: "DELETE", headers, keepalive: true }).catch(console.error);
  }

  /** Every company gets its own card, with the whole question. There is no "always". */
  #showCard(card) {
    return new Promise((resolve) => {
      this.#answerCard = (approved) => {
        this.#answerCard = null;
        this.#challenges.progress({ card: null });
        resolve(approved);
      };
      // With the visitor's own key, the asked company's agent runs on it too (FR-75).
      this.#challenges.progress({ card: { ...card, isFree: this.#engine.top.llm.publisherFunded } });
    });
  }

  #followChat({ kind, phase, id }) {
    if (kind !== "run" || this.#challenger.busy) return;
    if (phase === "start") this.#chats.add(id);
    if (phase === "end") this.#chats.delete(id);
    this.#update();
  }

  /** Repeats it in the chat, where the visitor can ask more. The runtime already has it in its history. */
  #addToChat(text) {
    const bubble = this.#page.createElement("div");
    bubble.className = "ns-msg bot";
    bubble.textContent = `About the challenge: ${text}`;
    this.#page.querySelector("#ns-msgs").append(bubble);
  }

  /** The chat is off until an ended challenge has really left the runtime. */
  #update() {
    const isTaken = Boolean(this.#challenges.state.running) || Boolean(this.#challenger?.busy);
    if (this.status === "ready") {
      this.#page.querySelector("#assistant").inert = isTaken;
      this.#page.querySelector("#assistant-status").textContent = isTaken
        ? "The agents are working on a challenge. You can chat again when it ends."
        : "";
    }
    this.#onChange();
  }

  #ownModel() {
    return this.#engine.modelOverride || this.#engine.top.network.config?.llm_config?.model_name || "";
  }

  /**
   * The runtime's own "Delete setup" leaves the key working in this tab, so the page has its own
   * button, which removes every copy (FR-42).
   */
  #offerToDelete({ loadByokStore, deleteByokProfile, saveTabByokSetup, loadTabByokSetup }) {
    const button = this.#page.querySelector("#delete-key");
    const show = () => {
      button.hidden = loadByokStore().profiles.length === 0 && loadTabByokSetup().key === "";
    };
    button.addEventListener("click", () => {
      for (const { id } of loadByokStore().profiles) deleteByokProfile(id);
      saveTabByokSetup(null);
      location.reload(); // The runtime also holds the key in memory.
    });
    this.#page.querySelector("#assistant").addEventListener("click", show); // "Save setup" doesn't load the page again.
    show();
  }
}
