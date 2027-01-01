import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { COMPANIES } from "./hosts.js";

export function factsChecksum(site, root) {
  return checksum(readFacts(site, root));
}

const readFacts = (site, root) => JSON.parse(readFileSync(join(root, "sites", site, "facts.json"), "utf8"));
const checksum = (facts) => createHash("sha256").update(JSON.stringify(facts)).digest("hex");

function stillSays(recorded, facts) {
  const { on_request = [], ...others } = facts;
  const { agent_facts = [] } = others;
  const starts = (list) => Array.from({ length: list.length + 1 }, (_, count) => list.slice(0, count));
  return starts(agent_facts).some((known) =>
    starts(on_request).some((told) => {
      const then = { ...others, agent_facts: known, ...(told.length > 0 && { on_request: told }) };
      return checksum(then) === recorded;
    }),
  );
}

/**
 * @param {string} path
 * @param {string} root
 * @returns {object | null}
 */
export function checkedRecording(path, root) {
  if (!existsSync(path)) return null;
  const { facts, drill, challenge } = JSON.parse(readFileSync(path, "utf8"));
  const asked = Object.keys(facts);
  if (asked.length !== 2 || !asked.every((site) => COMPANIES.includes(site))) {
    throw new Error("The recorded challenge must have the facts of two of our companies");
  }
  for (const site of asked) {
    if (!stillSays(facts[site], readFacts(site, root))) {
      throw new Error(`${site}'s facts have changed since the challenge was recorded. Record it again: npm run record`);
    }
  }
  return { drill, challenge };
}

/**
 * @param {{ finished: any, entries: any[] }} saved
 * @param {Record<string, string>} hosts
 * @param {string} root
 */
export function recordingFrom({ finished, entries }, hosts, root) {
  const [challenge] = entries;
  const problem = whyNotWorthKeeping(finished, challenge);
  if (problem) throw new Error(`This challenge can't be the recording: ${problem}`);
  const siteOf = (host) => COMPANIES.find((site) => hosts[site] === host);
  const facts = challenge.replies.map(({ host }) => [siteOf(host), factsChecksum(siteOf(host), root)]);
  return { facts: Object.fromEntries(facts), drill: finished, challenge };
}

function whyNotWorthKeeping(drill, challenge) {
  if (!challenge) return "nobody was asked";
  if (challenge.number !== drill.number) return "it is about another drill";
  if (challenge.stopped) return `it was stopped (${challenge.stopped})`;
  if (challenge.replies.length !== 2) return "it must ask two companies";
  if (challenge.replies.some(({ reply }) => reply === null)) return "a company didn't reply";
  if (challenge.needs.some(({ status }) => status === "not worked out")) return "our agents didn't finish reading";
  if (challenge.needs.some(({ isMisquoted }) => isMisquoted)) return "our agents misquoted a company";
  return "";
}
