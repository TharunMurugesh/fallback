// @ts-check

import { Guard } from "./guard.js";

export class GuardedTurn {
  /** @type {{ status?: number, message: string } | null} */
  error = null;
  isDone = false;
  /** @type {Guard} */
  guard;
  #engine;
  #realFetch = globalThis.fetch;
  #stopNow = () => {};
  #stopped;

  /**
   * @param {any} engine
   * @param {string | null} ticket
   */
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
   * @param {() => string} [closingWords]
   * @param {() => void} [onEnd]
   * @returns {Promise<void>}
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
