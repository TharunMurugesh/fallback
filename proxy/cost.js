// @ts-check

const GEMMA = { input: 9091, output: 27_273 };
const PRICES = {
  "@cf/google/gemma-4-26b-a4b-it": GEMMA,
  "google/gemma-4-26b-a4b-it:free": GEMMA,
  "qwen/qwen3.8-27b": GEMMA,
  "@cf/zai-org/glm-4.7-flash": { input: 5500, output: 36_400 },
};
const TAIL = 2000;

/** @param {string[]} models */
export function mostItCanCost(models, inputBytes, outputTokens) {
  return Math.max(...models.map((model) => unitsFor(model, inputBytes, outputTokens)));
}

function unitsFor(model, input, output) {
  if (!Object.hasOwn(PRICES, model)) throw new Error(`No price for ${model}. Add it from Cloudflare's price list`);
  return (input * PRICES[model].input + output * PRICES[model].output) / 1_000_000;
}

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

  get units() {
    const last = (name) => this.#tail.match(new RegExp(`.*"${name}":\\s*([\\d.]+)`, "s"))?.[1];
    const units = last("neurons");
    if (units !== undefined) return Number(units);
    const [input, output] = [last("prompt_tokens"), last("completion_tokens")];
    return input === undefined || output === undefined ? null : unitsFor(this.model, Number(input), Number(output));
  }
}
