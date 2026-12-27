// @ts-check
// One turn of the runtime that stands apart from the chat and behind the guard. A challenge is one, and so is
// reading a pasted list. The order in which things are put back matters, so it is written down once, here.

import { Guard } from "./guard.js";

export class GuardedTurn {
  /** What the model's provider answered when the turn broke. @type {{ status?: number, message: string } | null} */
  error = null;
  /** The turn ended by itself. */
  isDone = false;
  /** @type {Guard} */
  guard;
  #engine;
  #realFetch = globalThis.fetch;
  #stopNow = () => {};
  #stopped;

  /** @param {any} engine The runtime's engine. @param {string | null} ticket What our proxy set aside for it. */
  constructor(engine, ticket) {
    this.#engine = engine;
    this.#stopped = new Promise((resolve) => {
      this.#stopNow = () => resolve(undefined);
    });
    this.guard = new Guard({
      fetch: this.#realFetch.bind(globalThis),
      ownOrigin: location.origin,
      modelUrl: engine.top.llm.baseUrl,
      onStop: () => this.#stopNow(),
      ticket,
    });
  }

  /**
   * @param {string} message
   * @param {() => string} [closingWords] What the chat remembers of it. Without this, it remembers nothing.
   * @param {() => void} [onEnd] Told when the turn has really ended, which can be later than the promise.
   * @returns {Promise<void>} Settles as soon as the turn has ended or was stopped. It never rejects.
   */
  run(message, closingWords, onEnd = () => {}) {
    const engine = this.#engine;
    const chat = engine.history;
    engine.history = [];
    globalThis.fetch = this.guard.fetch;
    const turn = engine
      .runTurn(message)
      .then(() => {
        this.isDone = !this.guard.stopped;
      })
      .catch((error) => {
        this.error = { status: error?.status, message: String(error?.message ?? error) };
      })
      .finally(() => {
        // Only now. An abandoned turn keeps going, and must stay blocked until it has ended.
        this.guard.finish();
        globalThis.fetch = this.#realFetch;
        engine.history =
          this.isDone && closingWords
            ? [...chat, { role: "user", content: message }, { role: "assistant", content: closingWords() }]
            : chat;
        onEnd();
      });
    return Promise.race([turn, this.#stopped]);
  }
}
