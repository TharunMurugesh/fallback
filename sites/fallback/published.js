// @ts-check

import { keyWords, measuresIn, sentencesOf } from "./terms.js";

const ownFetch = globalThis.fetch.bind(globalThis);
const TIME_LIMIT_MS = 3000;
const MAX_FACTS = 60;

/**
 * @param {string} quote
 * @param {string[]} published
 * @param {string} asked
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
 * @param {string} origin
 * @param {AbortSignal} signal
 * @returns {Promise<string[]>}
 */
export async function agentFacts(origin, signal) {
  const facts = await factsAt(origin, AbortSignal.any([signal, AbortSignal.timeout(TIME_LIMIT_MS)]));
  return (facts?.agent_facts ?? []).filter((fact) => typeof fact === "string").slice(0, MAX_FACTS);
}

/** @returns {Promise<string[] | null>} */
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
    return null;
  }
}

/**
 * @param {unknown} value
 * @returns {string[]}
 */
function textsIn(value, key = "") {
  if (typeof value === "string") return [value];
  if (typeof value === "number") return [key.endsWith("_minutes") ? `${value} minutes` : String(value)];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([name, item]) => textsIn(item, name));
}
