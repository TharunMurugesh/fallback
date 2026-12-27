// @ts-check
// Runs one challenge: our agents ask the supplier's own assistant, then the company behind it.
// It takes over the runtime's three prompts and never edits its files. Section 5 of docs/architecture.md.

import { originOf } from "./core/host.js";
import { Guard } from "./guard.js";
import { setActionWindowPrompt } from "./runtime/action-transport.js";

const SLOTS = ["supplier", "company_behind"]; // The names in fallback_assistant.hocon.
const MESSAGE = "Challenge the result on the page.";
const CHALLENGER = "challenger"; // Our own agent, in the same file.

/** @typedef {{ host: string, name: string, network: string }} Company */
/** @typedef {{ host: string, question: string, reply: string | null }} Reply */

/**
 * @typedef {object} Outcome
 * @property {string} handover What the lead asked the challenger for.
 * @property {string} opinion The challenger's own words, or "".
 * @property {string} summary The lead's own words, or "" when it was stopped.
 * @property {Reply[]} replies One for each company asked, in order. `reply` is null when none came.
 * @property {{ host: string, question: string, by: "visitor" | "page", why: string }[]} notAsked
 * @property {import("./guard.js").StopReason | "error" | null} stopped
 * @property {{ status?: number, message: string } | null} error What the model's provider answered, for example.
 * @property {number} modelCalls
 * @property {string} model
 */

export class Challenger {
  /** True until the runtime's turn has really ended, which can be later than the outcome. */
  busy = false;
  #engine;
  #showCard;
  #onProgress;
  #onIdle;
  #run = /** @type {any} */ (null);

  /**
   * @param {any} engine The runtime's engine, with its network loaded.
   * @param {object} page
   * @param {(card: { host: string, question: string }) => Promise<boolean>} page.showCard Asks the visitor.
   * @param {(replies: Reply[]) => void} [page.onProgress] Told when a company is asked, and when it replies.
   * @param {() => void} [page.onIdle] Told when another challenge can start.
   */
  constructor(engine, { showCard, onProgress = () => {}, onIdle = () => {} }) {
    this.#engine = engine;
    this.#showCard = showCard;
    this.#onProgress = onProgress;
    this.#onIdle = onIdle;
    engine.onConsent = (info) => this.#onConsent(info);
    engine.onLinkRequired = async () => null; // Never ask the visitor to type an address.
    // The runtime would write down whom it links to, and a tab closed during a challenge would leave the
    // visitor's suppliers in the browser. It reads the link from memory first, so nothing needs it.
    engine._persistLink = async () => {};
    setActionWindowPrompt(() => Promise.reject(new Error("Pop-ups aren't allowed here")));
    this.#emptySlots();
  }

  /**
   * @param {{ supplier: Company, behind: Company | null }} companies
   * @param {string | null} [ticket] What the free model's proxy set aside for it.
   * @returns {Promise<Outcome>} It settles as soon as the challenge is stopped, and never rejects.
   */
  run({ supplier, behind }, ticket = null) {
    if (this.busy) throw new Error("A challenge is still running");
    this.busy = true;
    const engine = this.#engine;
    const realFetch = globalThis.fetch;
    let stopNow = () => {};
    const stopped = new Promise((resolve) => {
      stopNow = () => resolve(undefined);
    });
    const guard = new Guard({
      fetch: realFetch.bind(globalThis),
      ownOrigin: location.origin,
      modelUrl: engine.top.llm.baseUrl,
      onStop: () => stopNow(),
      ticket,
    });
    const run = {
      supplier,
      behind,
      guard,
      replies: [],
      notAsked: [],
      calls: new Map(),
      handover: "",
      opinion: "",
      summary: "",
      error: /** @type {Outcome["error"]} */ (null),
    };
    this.#run = run;

    const chat = engine.history;
    engine.history = [];
    this.#fillSlots(supplier, behind);
    const listen = (event) => this.#onTrace(event.detail);
    engine.trace.addEventListener("event", listen);
    globalThis.fetch = guard.fetch;

    const turn = engine
      .runTurn(MESSAGE)
      .then((result) => {
        if (!guard.stopped) run.summary = result.text;
      })
      .catch((error) => {
        run.error = { status: error?.status, message: String(error?.message ?? error) };
      })
      .finally(() => {
        // Only now. An abandoned turn keeps going, and must stay blocked until it has ended.
        guard.finish();
        globalThis.fetch = realFetch;
        engine.trace.removeEventListener("event", listen);
        this.#emptySlots();
        engine.history = run.summary
          ? [...chat, { role: "user", content: MESSAGE }, { role: "assistant", content: run.summary }]
          : chat;
        this.#run = null;
        this.busy = false;
        this.#onIdle();
      });

    return Promise.race([turn, stopped]).then(() => ({
      handover: run.handover,
      opinion: run.opinion,
      summary: guard.stopped ? "" : run.summary,
      replies: structuredClone(run.replies),
      notAsked: structuredClone(run.notAsked),
      stopped: guard.stopped ?? (run.error ? "error" : null),
      error: guard.stopped ? null : run.error,
      modelCalls: guard.modelCalls,
      model: guard.model,
    }));
  }

  /** Stops the running challenge, for example because the visitor changed the drill. */
  stop() {
    this.#run?.guard.stop("user");
  }

  /** The runtime asks this before it contacts another site. Outside a challenge the answer is no. */
  async #onConsent({ kind, peerOrigin: host, requestText: question }) {
    const run = this.#run;
    if (!run || run.guard.stopped) return "decline";
    const why = kind === "network" ? refusal(run, host, question) : "it isn't a company in this drill";
    if (why) {
      run.notAsked.push({ host, question, by: "page", why });
      return "decline";
    }
    run.guard.pause();
    try {
      const approved = await this.#showCard({ host, question });
      if (run.guard.stopped) return "decline";
      if (!approved) {
        run.notAsked.push({ host, question, by: "visitor", why: "you chose not to" });
        return "decline";
      }
    } finally {
      run.guard.resume();
    }
    run.guard.approve(originOf(host));
    run.replies.push({ host, question, reply: null });
    this.#onProgress(structuredClone(run.replies));
    return "allow";
  }

  /**
   * Copies each reply from the runtime's record of the call, not from our agents' retelling. Only the
   * company's front agent counts, and that is the one the call itself started.
   */
  #onTrace(event) {
    const run = this.#run;
    if (!run || run.guard.stopped) return;
    if (event.kind === "remote_call" && event.phase === "start") run.calls.set(event.id, event.peerOrigin);
    // The runtime writes `origin`, so a company's network can't pass its text off as ours.
    const isOurs = event.origin === location.host;
    if (isOurs && event.kind === "tool" && event.phase === "start" && event.tool === CHALLENGER) {
      run.handover = String(event.args?.request ?? "");
    }
    if (event.kind !== "agent_result" || !event.text.trim()) return;
    if (isOurs && event.agent === CHALLENGER) run.opinion = event.text.trim();
    const pinned = run.replies.find((reply) => reply.host === run.calls.get(event.parent));
    if (!pinned) return;
    pinned.reply = event.text.trim();
    this.#onProgress(structuredClone(run.replies));
  }

  #fillSlots(supplier, behind) {
    const { network } = this.#engine.top;
    const address = (company) => `${originOf(company.host)}/${company.network}`;
    network.setLink("supplier", address(supplier));
    network.setLink("company_behind", behind ? address(behind) : null);
  }

  /** The runtime would use a link saved in the browser, such as one from an older version of this page. */
  #emptySlots() {
    const { base, network } = this.#engine.top;
    for (const slot of SLOTS) {
      network.setLink(slot, null);
      this.#engine._forgetLink(base, network.name, slot);
    }
  }
}

/** Why the page won't even show a card, or "" when it will. */
function refusal({ supplier, behind, replies }, host, question) {
  if (host === supplier.host) return "";
  if (host !== behind?.host) return "it isn't a company in this drill";
  // Asked at the same time, the second question couldn't follow from the first reply.
  if (!replies.some((entry) => entry.host === supplier.host && entry.reply)) return "the supplier hasn't replied yet";
  if (namesSupplier(question, supplier)) return "the question names your supplier";
  return "";
}

/** We don't tell a company who relies on it (QR-33). */
function namesSupplier(question, { host, name }) {
  const words = (text) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const label = host.split(".")[0];
  return [host, label, name].some((term) => words(question).includes(words(term)));
}
