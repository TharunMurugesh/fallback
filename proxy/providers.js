// @ts-check

const UNITS_A_TOKEN = 9091 / 1_000_000;
const DAY_OF_TOKENS = Math.floor(200_000 * UNITS_A_TOKEN);
const HOUR = 3_600_000;

/**
 * @typedef {object} Provider
 * @property {string} id
 * @property {string} company
 * @property {string} model
 * @property {string} pool
 * @property {number} startsAMinute
 * @property {number} unitsADay
 * @property {number} requestsADay
 * @property {number} dayStarts
 * @property {string} [address]
 * @property {string} [key]
 */

/** @type {Provider[]} */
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

export class ProviderError extends Error {
  /**
   * @param {"used up" | "busy" | "failed"} why
   * @param {string} message
   * @param {number} [wait]
   */
  constructor(why, message, wait = 0) {
    super(message);
    this.why = why;
    this.wait = wait;
  }
}

/** @typedef {(input: object, signal: AbortSignal) => Promise<ReadableStream<Uint8Array>>} Ask */

/**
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
    return await ai.run(model, { ...input, chat_template_kwargs: { enable_thinking: false } }, { signal });
  } catch (/** @type {any} */ error) {
    throw new ProviderError(isOutOfUnits(error) ? "used up" : "failed", String(error?.message ?? error));
  }
}

function isOutOfUnits(error) {
  return /\b(?:3036|4006): |used up your daily free allocation/i.test(String(error?.message ?? error));
}

async function askByHttp(fetch, { address = "", model }, key, input, signal) {
  const response = await fetch(address, {
    method: "POST",
    signal,
    redirect: "manual",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, ...input, reasoning_effort: "none", stream_options: { include_usage: true } }),
  });
  if (response.ok && response.body) return response.body;
  const { error = {} } = await response.json().catch(() => ({}));
  const message = `${response.status} ${String(error?.code ?? error?.type ?? "").slice(0, 60)}`;
  if (response.status !== 429) throw new ProviderError("failed", message);
  const seconds = Number(response.headers.get("Retry-After") ?? Number.NaN);
  const wait = Number.isFinite(seconds) ? seconds * 1000 : 60_000;
  throw new ProviderError(wait > 60_000 ? "used up" : "busy", message, wait);
}
