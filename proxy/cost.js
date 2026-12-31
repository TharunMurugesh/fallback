// @ts-check
// What a model call costs in units (Cloudflare's "Neurons"), at the published prices of 23 December 2026:
// https://developers.cloudflare.com/workers-ai/platform/pricing/

const GEMMA = { input: 9091, output: 27_273 };
/**
 * Units for a million tokens. A model that isn't here can't be offered. Vaaya and Groq don't charge us or count in
 * units. Their models have the price of Gemma here, so a challenge takes the same part of a visitor's day anywhere.
 */
const PRICES = {
  "@cf/google/gemma-4-26b-a4b-it": GEMMA,
  "google/gemma-4-26b-a4b-it:free": GEMMA,
  "qwen/qwen3.8-27b": GEMMA,
  "@cf/zai-org/glm-4.7-flash": { input: 5500, output: 36_400 },
};
const TAIL = 2000; // Enough for the last piece of a reply, which has its totals.

/**
 * The most a call can cost. A token is at least one byte, so the bytes are a ceiling for the tokens.
 * Ordinary text costs about a quarter of it, and `readCost` puts that right afterwards.
 * @param {string[]} models Every model that may answer.
 */
export function mostItCanCost(models, inputBytes, outputTokens) {
  return Math.max(...models.map((model) => unitsFor(model, inputBytes, outputTokens)));
}

function unitsFor(model, input, output) {
  if (!Object.hasOwn(PRICES, model)) throw new Error(`No price for ${model}. Add it from Cloudflare's price list`);
  return (input * PRICES[model].input + output * PRICES[model].output) / 1_000_000;
}

/** Reads what a call cost out of the model's own reply, while it goes past. */
export class CostReader {
  #decoder = new TextDecoder();
  #tail = "";

  constructor(model) {
    this.model = model;
  }

  /** @param {Uint8Array} piece */
  read(piece) {
    this.#tail = (this.#tail + this.#decoder.decode(piece, { stream: true })).slice(-TAIL);
  }

  /** The units, or null when the reply didn't say. */
  get units() {
    const last = (name) => this.#tail.match(new RegExp(`.*"${name}":\\s*([\\d.]+)`, "s"))?.[1];
    const units = last("neurons");
    if (units !== undefined) return Number(units);
    const [input, output] = [last("prompt_tokens"), last("completion_tokens")];
    return input === undefined || output === undefined ? null : unitsFor(this.model, Number(input), Number(output));
  }
}
