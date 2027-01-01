// @ts-check

import { setTimeout as sleep } from "node:timers/promises";
import { MODELS } from "../scripts/local-proxy.js";

const GOOGLE = {
  address: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  model: "gemma-4-26b-a4b-it",
};
const COMPUTER = { address: "http://localhost:11434/v1/chat/completions", model: "gemma4:12b-it-qat" };
const MINUTE = 60_000;
export const LIMITS = { tokens: 15_000, requests: 25 };
const IS_BUSY = [429, 500, 502, 503, 504];
const TRIES = 20;

/** @param {{ key: string | undefined, fetch?: typeof globalThis.fetch, now?: () => number, wait?: (ms: number) => Promise<unknown> }} options */
export function googleModel({ key, fetch = globalThis.fetch, now = Date.now, wait = sleep }) {
  if (!key) throw new Error("GEMINI_API_KEY isn't set. Put it in .env, and run with node --env-file=.env");
  /** @type {{ at: number, tokens: number }[]} */
  let recent = [];
  let turn = Promise.resolve();
  const counts = { calls: 0, busy: 0 };

  const takeTurn = (tokens) => {
    const mine = turn.then(async () => {
      for (;;) {
        recent = recent.filter(({ at }) => now() - at < MINUTE);
        const used = recent.reduce((sum, call) => sum + call.tokens, 0);
        const fits = used + tokens <= LIMITS.tokens && recent.length < LIMITS.requests;
        if (fits || recent.length === 0) break;
        await wait(MINUTE - (now() - recent[0].at));
      }
      recent.push({ at: now(), tokens });
    });
    turn = mine.catch(() => {});
    return mine;
  };

  return {
    name: `${GOOGLE.model}, at Google`,
    counts,
    /**
     * @param {string} model
     * @param {any} input
     */
    async run(model, input) {
      if (model !== MODELS.default) throw new Error("The test model stands in for the live model only");
      const body = bodyFor(GOOGLE.model, input);
      counts.calls += 1;
      for (let attempt = 1; ; attempt++) {
        await takeTurn(Math.ceil(body.length / 4));
        const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
        const response = await fetch(GOOGLE.address, { method: "POST", headers, body });
        if (response.ok) return response.body;
        const problem = (await response.text()).replaceAll(key, "[key]").replace(/\s+/g, " ").slice(0, 200);
        if (!IS_BUSY.includes(response.status) || attempt === TRIES) {
          throw new Error(`The test model answered ${response.status}: ${problem}`);
        }
        counts.busy += 1;
        await wait(Math.min(1000 * 2 ** (attempt - 1), 15_000));
      }
    },
  };
}

export const computerModel = ({ fetch = globalThis.fetch } = {}) => ({
  name: `${COMPUTER.model}, on a computer`,
  counts: { calls: 0, busy: 0 },
  async run(model, input) {
    if (model !== MODELS.default) throw new Error("The test model stands in for the live model only");
    this.counts.calls += 1;
    const headers = { "Content-Type": "application/json" };
    const body = bodyFor(COMPUTER.model, input);
    let response = await fetch(COMPUTER.address, { method: "POST", headers, body });
    if (response.status === 500) {
      this.counts.busy += 1;
      response = await fetch(COMPUTER.address, { method: "POST", headers, body });
    }
    if (!response.ok) throw new Error(`Ollama answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
    return response.body;
  },
});

const bodyFor = (model, { messages, tools, tool_choice, max_completion_tokens }) =>
  JSON.stringify({
    ...{ model, messages, ...(tools && { tools, tool_choice }), max_tokens: max_completion_tokens },
    ...{ reasoning_effort: "none", stream: true, stream_options: { include_usage: true } },
  });
