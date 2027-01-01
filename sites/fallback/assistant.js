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
const PROVIDER_FAILED = ["allowance", "model"];
const NO_PROVIDER = { visitor: "visitor", everyone: "allowance", failing: "model" };
const GOOGLE = { name: "Google AI Studio", model: "models/gemini-3.5-flash-lite" };

export class Assistant {
  /** @type {"loading" | "ready" | "failed"} */
  status = "loading";
  #page;
  #challenges;
  #onChange;
  #engine = /** @type {any} */ (null);
  #parts = /** @type {any} */ (null);
  #challenger = /** @type {any} */ (null);
  #chats = new Set();
  #isReading = false;
  #answerCard = null;
  #place = /** @type {{ ticket: string, provider: string, company: string } | null} */ (null);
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
        import("./own-key.js"),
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
   * @param {any} finished
   * @param {string} [chosen]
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
   * @param {string} text
   * @param {(part: number, parts: number) => void} [onPart]
   * @param {AbortSignal} [signal]
   * @returns {Promise<{ companies: object[], problem: string }>}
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
      if (problem) break;
      await ended;
    }
    ended.then(() => {
      this.#isReading = false;
      this.#update();
    });
    return { companies, problem };
  }

  async #readPart(text, signal) {
    const close = this.#parts.openListDesk(text);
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

  stop() {
    this.#checking.abort();
    this.#challenger?.stop();
    this.#answerCard?.(false);
  }

  answerCard(approved) {
    this.#answerCard?.(approved);
  }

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
      if (why) return { ...EMPTY, ...last, stopped: why, error: null };
      const place = this.#place;
      if (last) this.#challenges.startAgain(last.company, place?.company ?? "");

      const idle = new Promise((resolve) => {
        this.#onIdle = () => resolve(undefined);
      });
      const outcome = await this.#challenger.run(companies, note, place?.ticket ?? null, failure);
      last = { ...outcome, company: place?.company ?? "" };
      const isOver = idle.then(() => this.#giveBack(place));
      const mayGoOn = PROVIDER_FAILED.includes(outcome.stopped) || (outcome.stopped === "error" && failed.length === 0);
      if (!place || !mayGoOn || signal.aborted) return last;
      failed.push(place.provider);
      await isOver;
    }
  }

  /**
   * @param {AbortSignal} signal
   * @param {string[]} failed
   * @returns {Promise<string>}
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

  async #giveBack(place) {
    if (!place) return;
    const headers = { [this.#parts.TICKET_HEADER]: place.ticket };
    const { baseUrl } = this.#engine.top.llm;
    await fetch(`${baseUrl}/challenge`, { method: "DELETE", headers, keepalive: true }).catch(console.error);
  }

  #showCard(card) {
    return new Promise((resolve) => {
      this.#answerCard = (approved) => {
        this.#answerCard = null;
        this.#challenges.progress({ card: null });
        resolve(approved);
      };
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

  #addToChat(text) {
    const bubble = this.#page.createElement("div");
    bubble.className = "ns-msg bot";
    bubble.textContent = `About the challenge: ${text}`;
    this.#page.querySelector("#ns-msgs").append(bubble);
  }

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

  #putPlainly() {
    const panel = this.#page.querySelector("#assistant");
    const parts = panel.querySelectorAll(".ns-action-status, .ns-dev");
    panel.querySelector("#technical").append(...parts);
    const messages = panel.querySelector("#ns-msgs");
    messages.firstElementChild.textContent =
      'Hello. You could ask "What if our cloud provider fails for 24 hours?" or "Why did I get this result?"';
    messages.tabIndex = 0;
    messages.setAttribute("role", "region");
    messages.setAttribute("aria-label", "Conversation");
    this.#parts.watchModelAddress(panel, panel.querySelector("#local-model"));
  }

  #offerToDelete({ hasOwnKey, deleteOwnKey }) {
    const button = this.#page.querySelector("#delete-key");
    const show = () => {
      button.hidden = !hasOwnKey();
    };
    button.addEventListener("click", deleteOwnKey);
    this.#page.querySelector("#assistant").addEventListener("click", show);
    show();
  }
}
