// @ts-check
// Whether something an assistant told us is also in its company's published facts. Code compares the two, and no
// model takes part. "Not published" is a claim about a company, so when in doubt the page makes none (FR-101).

import { keyWords, measuresIn, sentencesOf } from "./terms.js";

// Kept from before any challenge, because the runtime's turns run behind a guard that replaces it.
const ownFetch = globalThis.fetch.bind(globalThis);
const TIME_LIMIT_MS = 3000;
const MAX_FACTS = 60;

/**
 * Whether a company's sentence says something that its published facts don't. It must have an amount, a length of
 * time, a day or an hour that is neither published nor from our own question. A sentence that mostly has the words
 * of one published fact counts as that fact in other words: "within a day" for "the same day".
 * @param {string} quote @param {string[]} published @param {string} asked
 */
export function isUnpublished(quote, published, asked) {
  const known = new Set(published.flatMap(measuresIn));
  const echoed = new Set(measuresIn(asked));
  const own = measuresIn(quote).filter((measure) => !echoed.has(measure));
  if (own.length === 0 || own.some((measure) => known.has(measure))) return false;
  const words = new Set(sentencesOf(quote).flatMap(keyWords));
  const isReworded = (fact) => {
    const shared = keyWords(fact).filter((word, index, all) => words.has(word) && all.indexOf(word) === index);
    return words.size > 0 && shared.length * 3 >= words.size * 2;
  };
  return !published.some(isReworded);
}

/**
 * Marks the needs whose quoted sentence isn't in the published facts of the company that said it. Only a company
 * that the visitor let us ask has one. If its facts can't be read, nothing is marked.
 * @param {import("./needs.js").Need[]} needs
 * @param {{ host: string, question: string }[]} replies
 * @param {(host: string) => string} originOf
 * @param {AbortSignal} signal
 * @returns {Promise<import("./needs.js").Need[]>}
 */
export async function markUnpublished(needs, replies, originOf, signal) {
  const hosts = [...new Set(needs.filter(({ quote }) => quote !== "").map(({ by }) => by))];
  const limit = AbortSignal.any([signal, AbortSignal.timeout(TIME_LIMIT_MS)]);
  const read = hosts.map(async (host) => [host, host && (await publishedFacts(originOf(host), limit))]);
  const factsOf = new Map(/** @type {[string, string[] | null][]} */ (await Promise.all(read)));
  return needs.map((need) => {
    const facts = need.by === null ? null : factsOf.get(need.by);
    const asked = replies.find(({ host }) => host === need.by)?.question ?? "";
    return facts && isUnpublished(need.quote, facts, asked) ? { ...need, isUnpublished: true } : need;
  });
}

/**
 * The facts that a company publishes for its own assistant, or none when they can't be read in time. Only for a
 * company that the visitor let us ask.
 * @param {string} origin @param {AbortSignal} signal @returns {Promise<string[]>}
 */
export async function agentFacts(origin, signal) {
  const facts = await factsAt(origin, AbortSignal.any([signal, AbortSignal.timeout(TIME_LIMIT_MS)]));
  return (facts?.agent_facts ?? []).filter((fact) => typeof fact === "string").slice(0, MAX_FACTS);
}

/** Everything in a company's facts.json, or null when it has none in the kit's shape. @returns {Promise<string[] | null>} */
async function publishedFacts(origin, signal) {
  const facts = await factsAt(origin, signal);
  return facts && textsIn(facts);
}

/** @returns {Promise<{ agent_facts: unknown[] } | null>} */
async function factsAt(origin, signal) {
  try {
    const response = await ownFetch(`${origin}/facts.json`, { credentials: "omit", redirect: "error", signal });
    const facts = response.ok ? await response.json() : null;
    return Array.isArray(facts?.agent_facts) ? facts : null;
  } catch {
    return null; // Not reachable, not JSON or too slow. The page then says nothing about what is published.
  }
}

/** @param {unknown} value @returns {string[]} Every text, and every number of minutes as one. */
function textsIn(value, key = "") {
  if (typeof value === "string") return [value];
  if (typeof value === "number") return [key.endsWith("_minutes") ? `${value} minutes` : String(value)];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([name, item]) => textsIn(item, name));
}
