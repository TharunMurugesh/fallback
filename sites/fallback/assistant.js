// The only file that starts the challenge runtime, and the only one that starts a challenge in it.
// The runtime is large and drills don't need it, so it loads once the page is usable, and a failure
// here leaves the rest working (QR-03). It never edits the runtime's files.

import { suppliersToChallenge, whoToChallenge } from "./challenge-facts.js";
import { originOf } from "./core/host.js";
import { conclusion, whyItStopped } from "./words.js";

const EMPTY = {
  handover: "",
  replies: [],
  notAsked: [],
  needs: [],
  leftOut: [],
  modelCalls: 0,
  model: "",
};
/** How a challenge ends when its AI provider failed. The next provider then starts it again. */
const PROVIDER_FAILED = ["allowance", "model"];
/** What the challenge says when our proxy has no provider for it. */
const NO_PROVIDER = { visitor: "visitor", everyone: "allowance", failing: "model" };
// The runtime suggests a Google model that allows about 20 requests a day on a free key. A challenge needs 9.
const GOOGLE = { name: "Google AI Studio", model: "models/gemini-3.5-flash-lite" };

export class Assistant {
  /** @type {"loading" | "ready" | "failed"} */
  status = "loading";
  #page;
  #challenges;
  #onChange;
  #engine = /** @type {any} */ (null);
  /** What only a turn of our agents needs. It loads with the runtime, so it never delays a drill. */
  #parts = /** @type {any} */ (null);
  #challenger = /** @type {any} */ (null);
  /** The chat's own turns that are still going. */
  #chats = new Set();
  #isReading = false;
  #answerCard = null;
  /** What the free model's proxy set aside for the challenge that is running, and who answers it. */
  #place = /** @type {{ ticket: string, provider: string, company: string } | null} */ (null);
  /** Told when a stopped challenge has left the runtime. */
  #onIdle = () => {};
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
      const [{ boot }, { API_KEY_PROVIDERS }, keys, { Challenger }, { missingParts }, ...parts] = await Promise.all([
        import("./runtime/index.js"),
        import("./runtime/ui.js"),
        import("./runtime/byok.js"),
        import("./challenge.js"),
        import("./runtime-parts.js"),
        import("./guarded-turn.js"),
        import("./guard.js"),
        import("./list-desk.js"),
        import("./pasted-list.js"),
        import("./local-model.js"),
        import("./published.js"),
      ]);
      this.#parts = Object.assign({}, ...parts);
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
          this.#onIdle();
          this.#update();
        },
      });
      this.#offerToDelete(keys);
      this.#putPlainly();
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
      return "Neither supplier can be asked in this drill.";
    }
    if (this.status === "loading") return "The assistant is still loading.";
    if (this.status === "failed")
      return "The assistant couldn't load, so nobody can be asked. Loading the page again may help.";
    if (this.#isReading) return "The assistant is reading your list. Wait until it's done.";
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
    const about = { id: crypto.randomUUID(), number: finished.number, supplier: companies.supplier.host };
    const { note, alsoAsk } = this.#challenges.state;
    this.#checking = new AbortController();
    this.#challenges.begin(about);
    this.#update();

    const outcome = await this.#run(companies, note, alsoAsk ? finished.question.failure_name : "");
    const date = new Date().toISOString().slice(0, 10);
    const model = outcome.model || (outcome.modelCalls > 0 ? this.#ownModel() : "");
    const needs = outcome.stopped
      ? outcome.needs
      : await this.#parts.markUnpublished(outcome.needs, outcome.replies, originOf, this.#checking.signal);
    const entry = { ...about, note, date, ...outcome, needs, model };
    const isKept = this.#challenges.finish(entry);
    if (isKept && !outcome.stopped) this.#addToChat(conclusion(entry, (host) => finished.names[host] ?? host));
    this.#update();
  }

  /**
   * Lets our reader agent pick the companies out of a pasted list. No company can be reached while it works.
   * @param {string} text A long one is read in parts, one after the other.
   * @param {(part: number, parts: number) => void} [onPart]
   * @param {AbortSignal} [signal] Ends it, such as when the visitor closes the form.
   * @returns {Promise<{ companies: object[], problem: string }>} What it suggests, not yet checked. It never rejects.
   */
  async readList(text, onPart = () => {}, signal = new AbortController().signal) {
    const isBusy = this.#isReading || this.#challenges.state.running || this.#challenger?.busy || this.#chats.size > 0;
    if (this.status !== "ready" || isBusy) {
      const why = isBusy ? "The assistant is busy." : "The assistant isn't ready.";
      return { companies: [], problem: `${why} Try again in a moment, or add the companies yourself.` };
    }
    this.#isReading = true;
    this.#update();
    const companies = [];
    let problem = "";
    let ended = Promise.resolve();
    const parts = this.#parts.partsOf(this.#parts.withoutLongCells(text));
    for (const [index, part] of parts.entries()) {
      onPart(index + 1, parts.length);
      const read = await this.#readPart(part, signal);
      companies.push(...read.companies);
      ({ problem, ended } = read);
      if (problem) break; // Such as no allowance left. The next part would end the same way.
      await ended; // The runtime runs one turn at a time.
    }
    // A turn that was stopped can go on for a moment, and nothing else may start before it has ended.
    ended.then(() => {
      this.#isReading = false;
      this.#update();
    });
    return { companies, problem };
  }

  async #readPart(text, signal) {
    const close = this.#parts.openListDesk(text);
    // The name keeps all calls of this part with one provider. Only our own proxy may get it.
    const name = this.#engine.top.llm.publisherFunded ? crypto.randomUUID() : null;
    const turn = new this.#parts.GuardedTurn(this.#engine, name);
    let done = () => {};
    const ended = new Promise((resolve) => {
      done = () => {
        close();
        resolve(undefined);
      };
    });
    const stop = () => turn.guard.stop("user");
    signal.addEventListener("abort", stop, { once: true });
    const running = turn.run("Read the pasted list on the page.", undefined, done);
    if (signal.aborted) stop();
    await running;
    signal.removeEventListener("abort", stop);
    const stopped = turn.guard.stopped ?? (turn.error ? "error" : null);
    const { text: problem } = whyItStopped({ stopped, error: turn.error });
    return { companies: close(), problem, ended };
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

  /**
   * One challenge has one provider and one model from its first call to its last, because two of them can read the
   * same reply differently. So when a provider fails, the whole challenge starts again with the next one.
   */
  async #run(companies, note, failure) {
    const { signal } = this.#checking;
    const failed = /** @type {string[]} */ ([]);
    let last = /** @type {any} */ (null);
    for (;;) {
      let why;
      try {
        why = await this.#setAside(signal, failed);
      } catch (error) {
        if (!signal.aborted) console.error(error);
        why = signal.aborted ? "user" : "unreachable";
      }
      // What the companies said before the last provider failed is still true, so it is kept.
      if (why) return { ...EMPTY, ...last, stopped: why, error: null };
      const place = this.#place;
      if (last) this.#challenges.startAgain(last.company, place?.company ?? "");

      const idle = new Promise((resolve) => {
        this.#onIdle = () => resolve(undefined);
      });
      const outcome = await this.#challenger.run(companies, note, place?.ticket ?? null, failure);
      last = { ...outcome, company: place?.company ?? "" };
      // Given back only when its last call has ended, which can be after the result is on the page.
      const isOver = idle.then(() => this.#giveBack(place));
      // An error can be the provider's, such as a reply that broke off, or ours. So it gets one new start, not three.
      const mayGoOn = PROVIDER_FAILED.includes(outcome.stopped) || (outcome.stopped === "error" && failed.length === 0);
      if (!place || !mayGoOn || signal.aborted) return last;
      failed.push(place.provider);
      await isOver; // The runtime runs one turn at a time.
    }
  }

  /**
   * Sets aside all that a challenge can use, so that one that starts can't run out (FR-67). Only our own
   * proxy has a limit of ours. With the visitor's own key there is nothing to set aside.
   * @param {AbortSignal} signal
   * @param {string[]} failed The providers that already failed this challenge.
   * @returns {Promise<string>} Why it can't start, or "" when it can.
   */
  async #setAside(signal, failed) {
    const { publisherFunded, baseUrl } = this.#engine.top.llm;
    this.#place = null;
    if (!publisherFunded) return "";
    const url = `${baseUrl}/challenge${failed.length > 0 ? `?skip=${failed.join(",")}` : ""}`;
    const response = await fetch(url, { method: "POST", signal, cache: "no-store" });
    if (!response.ok) throw new Error(`The free model's proxy answered ${response.status}`);
    const { ticket, provider, company, why } = await response.json();
    if (!ticket) return NO_PROVIDER[why] ?? "allowance";
    this.#place = { ticket, provider, company };
    return "";
  }

  /** Lets the visitor use the rest today. If this doesn't arrive, the proxy does it after 10 minutes. */
  async #giveBack(place) {
    if (!place) return;
    const headers = { [this.#parts.TICKET_HEADER]: place.ticket };
    const { baseUrl } = this.#engine.top.llm;
    await fetch(`${baseUrl}/challenge`, { method: "DELETE", headers, keepalive: true }).catch(console.error);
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
      this.#challenges.progress({
        card: { ...card, isFree: this.#engine.top.llm.publisherFunded, company: this.#place?.company ?? "" },
      });
    });
  }

  #followChat({ kind, phase, id }) {
    if (kind !== "run" || this.#challenger.busy || this.#isReading) return;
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
    const isTaken = Boolean(this.#challenges.state.running) || Boolean(this.#challenger?.busy) || this.#isReading;
    if (this.status === "ready") {
      this.#page.querySelector("#assistant").inert = isTaken;
      this.#page.querySelector("#assistant-status").textContent = isTaken
        ? `The agents are ${this.#isReading ? "reading your list" : "working on a challenge"}. You can chat again when they are done.`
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
  /** The runtime's panel speaks to developers. Its technical parts go under "Technical details" (QR-29). */
  #putPlainly() {
    const panel = this.#page.querySelector("#assistant");
    const parts = panel.querySelectorAll(".ns-action-status, .ns-dev");
    panel.querySelector("#technical").append(...parts);
    const messages = panel.querySelector("#ns-msgs");
    messages.firstElementChild.textContent =
      'Hello. You could ask "What if our cloud provider fails for 24 hours?" or "Why did I get this result?"';
    // It scrolls, so it must be reachable with the keyboard.
    messages.tabIndex = 0;
    messages.setAttribute("role", "region");
    messages.setAttribute("aria-label", "Conversation");
    this.#parts.watchModelAddress(panel, panel.querySelector("#local-model"));
  }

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
