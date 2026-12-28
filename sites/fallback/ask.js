// Asks one approved company one question, over the challenge runtime's action bridge. No model is
// involved. The steps are section 4.2 of docs/architecture.md.

import { companyId, originOf } from "./core/host.js";
import { chooseNetwork } from "./network.js";
import { createReplyChecker } from "./reply.js";
import { ActionBridgeClient } from "./runtime/action-transport.js";
import { Validator } from "./vendor/json-schema/index.js";

export const TIME_LIMIT_MS = 20_000;

const ACTION = "answer_drill";
// Kept from before the assistant loads. While our agents work, the page's fetch lets through only what they were
// approved for, and a drill that ran meanwhile said that companies didn't answer when nobody had asked them.
const ownFetch = globalThis.fetch.bind(globalThis);
/** The site is there, but doesn't answer drills. `detail` is for the person who builds it. */
const noFormat = (detail) => ({ missing: "no format", detail });
const NO_ANSWER = { missing: "no answer" }; // Nothing came back in time.

/**
 * @param {string} host A company ID.
 * @param {{ drill: string, failure: string, lasts_minutes: number }} question
 * @param {string[]} approved The company IDs the visitor approved for this question.
 * @param {(network: import("./network.js").Network) => void} [foundNetwork] Told which of the company's agent
 *   networks a later challenge would ask.
 * @returns {Promise<object>} The answer, or `{ missing: reason }`. It never rejects because of
 *   something the company did. It does when this page has no connection, because then nobody was asked.
 */
export async function ask(host, question, approved, foundNetwork = () => {}) {
  if (companyId(host) !== host || !approved.includes(host)) {
    throw new Error(`${host} wasn't approved, so it can't be asked`);
  }
  const checkReply = await loadReplyChecker().catch(orOffline);

  // One limit for the whole sequence. Whatever is still open is closed when it runs out.
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIME_LIMIT_MS);
  try {
    const outOfTime = new Promise((resolve) => {
      stop.signal.addEventListener("abort", () => resolve(NO_ANSWER), { once: true });
    });
    const answer = await Promise.race([outOfTime, askWithin(stop.signal, host, question, checkReply, foundNetwork)]);
    if (answer === NO_ANSWER) await orOffline();
    return answer;
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
}

/** This page can't reach even its own site, so it can't say anything about a company. */
class OfflineError extends Error {
  name = "OfflineError";
}

/** Throws that error if it is so, or else the one it was given. */
async function orOffline(error = null) {
  try {
    await ownFetch(import.meta.url, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(3000) });
  } catch {
    throw new OfflineError("This page has no connection");
  }
  if (error) throw error;
}

/** Checks an answer that was kept in this tab, as if the company had just sent it. */
export async function recheck(answer, question, host) {
  const checkReply = await loadReplyChecker();
  return checkReply(answer, question, host);
}

async function askWithin(signal, host, question, checkReply, foundNetwork) {
  const manifest = await readManifest(originOf(host), signal);
  if (manifest.missing) return manifest;

  const bridgeUrl = ownBridgeUrl(manifest.content, originOf(host));
  if (!bridgeUrl) return noFormat("agent-manifest.json names no actions.bridge on its own host.");

  const network = chooseNetwork(manifest.content.networks);
  if (network) foundNetwork(network);

  const bridge = await openBridge(bridgeUrl, signal);
  if (!bridge) return NO_ANSWER; // It closes when the signal stops, whatever happens next.
  try {
    const actions = await bridge.request("catalog");
    const canAnswer = Array.isArray(actions) && actions.some((action) => action?.name === ACTION);
    if (!canAnswer) return noFormat(`It has no action called ${ACTION}.`);

    // The accepted downtime stays here. Knowing it would let a supplier shape its answer.
    const { drill, failure, lasts_minutes } = question;
    const args = { drill, failure, lasts_minutes };
    const reply = await bridge.request("execute", { name: ACTION, args, requestId: crypto.randomUUID() });
    return checkReply(reply, question, host);
  } catch (error) {
    if (signal.aborted) return NO_ANSWER;
    return { missing: "invalid", detail: `The company's own code failed: ${String(error.message).slice(0, 200)}` };
  }
}

/** Reads the site's manifest, and says why when it can't. */
async function readManifest(origin, signal) {
  const url = `${origin}/agent-manifest.json`;
  const options = { signal, credentials: "omit", cache: "no-store" };
  try {
    const response = await ownFetch(url, { ...options, redirect: "manual" });
    if (response.type === "opaqueredirect")
      return noFormat("agent-manifest.json is a redirect, which is never followed.");
    if (!response.ok) return noFormat(`agent-manifest.json isn't there: the site answered ${response.status}.`);
    return { content: JSON.parse(await response.text()) };
  } catch (error) {
    if (signal.aborted) return NO_ANSWER;
    if (error instanceof SyntaxError) return noFormat("agent-manifest.json isn't JSON.");
  }
  // A browser reports a site that blocks reading and a site that is down as the same error. This
  // asks only whether anything responds, and can't read what. Browsers insist on following
  // redirects here, so it carries nothing that says who is asking or why.
  try {
    await ownFetch(url, { ...options, mode: "no-cors", referrerPolicy: "no-referrer" });
    return noFormat("The site answers, but doesn't let other sites read its agent-manifest.json.");
  } catch {
    return NO_ANSWER;
  }
}

/** The bridge's address, or null unless it is on the company's own origin. */
function ownBridgeUrl(manifest, origin) {
  const path = manifest?.actions?.bridge;
  if (typeof path !== "string" || !URL.canParse(path, `${origin}/`)) return null;
  const url = new URL(path, `${origin}/`);
  return url.origin === origin && !url.username && !url.password ? url.href : null;
}

/** Opens the bridge in a hidden frame, with one more try if there is time. Null if it never opens. */
async function openBridge(url, signal) {
  for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
    const bridge = new ActionBridgeClient(url);
    const close = () => bridge.dispose();
    signal.addEventListener("abort", close, { once: true });
    try {
      await bridge.connect(); // Never as a pop-up: that needs `true` here.
      return bridge;
    } catch {
      signal.removeEventListener("abort", close); // It gave up by itself after 10 seconds.
    }
  }
  return null;
}

let replyChecker;
/** Loads our own copy of the format once. A failure here is ours, so it isn't hidden, and the next drill tries again. */
function loadReplyChecker() {
  replyChecker ??= ownFetch(new URL("./format/fallback-answer-1.schema.json", import.meta.url)).then(
    async (response) => {
      if (!response.ok) throw new Error(`The answer format didn't load: ${response.status}`);
      return createReplyChecker(Validator, await response.json());
    },
  );
  replyChecker.catch(() => {
    replyChecker = undefined;
  });
  return replyChecker;
}
