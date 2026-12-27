// The recorded challenge (FR-66). It is one real run on the live sites, saved by
// scripts/live.js and never edited. A company's facts can change after it was recorded, and it
// would then show an answer the company no longer gives, so the build stops. A fact added at the end
// changes no answer that was given, so that is allowed.

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { COMPANIES } from "./hosts.js";

/** A checksum of a company's facts. Spacing in the file makes no difference. */
export function factsChecksum(site, root) {
  return checksum(readFacts(site, root));
}

const readFacts = (site, root) => JSON.parse(readFileSync(join(root, "sites", site, "facts.json"), "utf8"));
const checksum = (facts) => createHash("sha256").update(JSON.stringify(facts)).digest("hex");

/** Whether the company still says all that it said then: the same facts, or the same with more at the end. */
function stillSays(recorded, facts) {
  const { agent_facts = [] } = facts;
  return Array.from({ length: agent_facts.length + 1 }, (_, added) =>
    checksum({ ...facts, agent_facts: agent_facts.slice(0, agent_facts.length - added) }),
  ).includes(recorded);
}

/**
 * @param {string} path
 * @param {string} root The folder with `sites/` in it.
 * @returns {object | null} What the page needs of it, or null when nothing has been recorded yet.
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
 * Turns what the page keeps about a finished challenge into the file that the build checks.
 * @param {{ finished: any, entries: any[] }} saved What the page has in this tab's storage.
 * @param {Record<string, string>} hosts Which host each site had.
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

/** The recording stands in for a live run, so it has to show a whole one. */
function whyNotWorthKeeping(drill, challenge) {
  if (!challenge) return "nobody was asked";
  if (challenge.number !== drill.number) return "it is about another drill";
  if (challenge.stopped) return `it was stopped (${challenge.stopped})`;
  if (challenge.replies.length !== 2) return "it must ask two companies";
  if (challenge.replies.some(({ reply }) => reply === null)) return "a company didn't reply";
  if (challenge.needs.some(({ status }) => status === "not worked out")) return "our agents didn't finish reading";
  return "";
}
