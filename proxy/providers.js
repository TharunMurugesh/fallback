// @ts-check
// Who can answer when the first model can't: the companies in order, how much each gives away, and how to ask them.
// Which one gets a challenge or a message is decided in counter.js.

/** Units for a million tokens of this Gemma, from Cloudflare's price list (cost.js). */
const UNITS_A_TOKEN = 9091 / 1_000_000;
/**
 * A free plan of 200,000 tokens a day, in units. Every token counts here at the price of input, the cheaper kind.
 * So we stop before the plan does, never after it.
 */
const DAY_OF_TOKENS = Math.floor(200_000 * UNITS_A_TOKEN);
const HOUR = 3_600_000;

/**
 * @typedef {object} Provider
 * @property {string} id
 * @property {string} company As the page names it.
 * @property {string} model
 * @property {string} pool Providers with the same pool share one day's allowance.
 * @property {number} startsAMinute How many challenges or messages may start here in a minute.
 * @property {number} unitsADay
 * @property {number} requestsADay
 * @property {number} dayStarts When its day starts, in milliseconds after 00:00 UTC.
 * @property {string} [address] Without one, it is Cloudflare's own binding.
 * @property {string} [key] The name of the secret. Without the secret, this provider is off.
 */

/**
 * In the order they are tried. Cloudflare says itself when its units are gone, so we don't guess that. The other
 * limits are the providers' own, read on 30 December 2026. A challenge takes about 10 requests and 11,000 tokens.
 *
 *   https://vaaya.ai/terms, section 11       30 requests a minute, 200,000 tokens a day, from midnight in India
 *   https://console.groq.com/docs/rate-limits   10 requests and 8,000 tokens a minute, 100 requests and 200,000 tokens a day
 *
 * @type {Provider[]}
 */
export const PROVIDERS = [
  {
    ...{ id: "gemma", company: "Cloudflare", pool: "cloudflare", model: "@cf/google/gemma-4-26b-a4b-it" },
    ...{ startsAMinute: Infinity, unitsADay: Infinity, requestsADay: Infinity, dayStarts: 0 },
  },
  {
    ...{ id: "vaaya", company: "Vaaya", pool: "vaaya", model: "google/gemma-4-26b-a4b-it:free" },
    ...{ startsAMinute: 3, unitsADay: DAY_OF_TOKENS, requestsADay: Infinity, dayStarts: 18.5 * HOUR },
    ...{ address: "https://vaaya.ai/api/llm/v1/chat/completions", key: "VAAYA_API_KEY" },
  },
  {
    ...{ id: "groq", company: "Groq", pool: "groq", model: "qwen/qwen3.8-27b" },
    ...{ startsAMinute: 1, unitsADay: DAY_OF_TOKENS, requestsADay: 100, dayStarts: 0 },
    ...{ address: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY" },
  },
  {
    ...{ id: "glm", company: "Cloudflare", pool: "cloudflare", model: "@cf/zai-org/glm-4.7-flash" },
    ...{ startsAMinute: Infinity, unitsADay: Infinity, requestsADay: Infinity, dayStarts: 0 },
  },
];

/**
 * Why a provider didn't answer.
 *   used up   its allowance is gone. Everything in its pool rests.
 *   busy      too much at once. `wait` says for how long.
 *   failed    anything else, such as a retired model or a key that isn't accepted.
 */
export class ProviderError extends Error {
  /** @param {"used up" | "busy" | "failed"} why @param {string} message @param {number} [wait] In milliseconds. */
  constructor(why, message, wait = 0) {
    super(message);
    this.why = why;
    this.wait = wait;
  }
}

/** @typedef {(input: object, signal: AbortSignal) => Promise<ReadableStream<Uint8Array>>} Ask */

/**
 * The providers that can be used here, by ID, each as one function.
 * @param {{ AI: { run: (model: string, input: object, options?: { signal?: AbortSignal }) => Promise<any> } } & Record<string, any>} env
 * @param {typeof globalThis.fetch} [fetch]
 * @returns {Map<string, Ask>}
 */
export function connect(env, fetch = globalThis.fetch.bind(globalThis)) {
  const asks = new Map();
  for (const provider of PROVIDERS) {
    if (!provider.address) asks.set(provider.id, (input, signal) => askCloudflare(env.AI, provider, input, signal));
    else if (env[provider.key ?? ""]) {
      const key = env[provider.key ?? ""];
      asks.set(provider.id, (input, signal) => askByHttp(fetch, provider, key, input, signal));
    }
  }
  return asks;
}

async function askCloudflare(ai, { model }, input, signal) {
  try {
    // Reasoning first would use about twice the units.
    return await ai.run(model, { ...input, chat_template_kwargs: { enable_thinking: false } }, { signal });
  } catch (/** @type {any} */ error) {
    throw new ProviderError(isOutOfUnits(error) ? "used up" : "failed", String(error?.message ?? error));
  }
}

/** Cloudflare's errors 3036 and 4006: the plan's units are gone. Another error must not switch the free model off. */
function isOutOfUnits(error) {
  return /\b(?:3036|4006): |used up your daily free allocation/i.test(String(error?.message ?? error));
}

async function askByHttp(fetch, { address = "", model }, key, input, signal) {
  const response = await fetch(address, {
    method: "POST",
    signal,
    // The key must not follow a redirect to another site. A redirect then counts as a failure, because it isn't "ok".
    redirect: "manual", // Cloudflare's runtime refuses "error", and Node doesn't (T9.75).
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, ...input, reasoning_effort: "none", stream_options: { include_usage: true } }),
  });
  if (response.ok && response.body) return response.body;
  // This goes to the log. The rest of the reply can repeat the key or what a visitor wrote, so it isn't kept.
  const { error = {} } = await response.json().catch(() => ({}));
  const message = `${response.status} ${String(error?.code ?? error?.type ?? "").slice(0, 60)}`;
  if (response.status !== 429) throw new ProviderError("failed", message);
  const seconds = Number(response.headers.get("Retry-After") ?? Number.NaN);
  const wait = Number.isFinite(seconds) ? seconds * 1000 : 60_000;
  throw new ProviderError(wait > 60_000 ? "used up" : "busy", message, wait);
}
