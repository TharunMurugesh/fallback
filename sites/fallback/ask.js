import { companyId, originOf } from "./core/host.js";
import { chooseNetwork } from "./network.js";
import { ownFetch } from "./own-fetch.js";
import { createReplyChecker } from "./reply.js";
import { ActionBridgeClient } from "./runtime/action-transport.js";
import { Validator } from "./vendor/json-schema/index.js";

export const TIME_LIMIT_MS = 20_000;

const ACTION = "answer_drill";
const noFormat = (detail) => ({ missing: "no format", detail });
const NO_ANSWER = { missing: "no answer" };

/**
 * @param {string} host
 * @param {{ drill: string, failure: string, lasts_minutes: number }} question
 * @param {string[]} approved
 * @param {(network: import("./network.js").Network) => void} [foundNetwork]
 * @returns {Promise<object>}
 */
export async function ask(host, question, approved, foundNetwork = () => {}) {
  if (companyId(host) !== host || !approved.includes(host)) {
    throw new Error(`${host} wasn't approved, so it can't be asked`);
  }
  const checkReply = await loadReplyChecker().catch(orOffline);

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

class OfflineError extends Error {
  name = "OfflineError";
}

async function orOffline(error = null) {
  try {
    await ownFetch(import.meta.url, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(3000) });
  } catch {
    throw new OfflineError("This page has no connection");
  }
  if (error) throw error;
}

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
  if (!bridge) return NO_ANSWER;
  try {
    const actions = await bridge.request("catalog");
    const canAnswer = Array.isArray(actions) && actions.some((action) => action?.name === ACTION);
    if (!canAnswer) return noFormat(`It has no action called ${ACTION}.`);

    const { drill, failure, lasts_minutes } = question;
    const args = { drill, failure, lasts_minutes };
    const reply = await bridge.request("execute", { name: ACTION, args, requestId: crypto.randomUUID() });
    return checkReply(reply, question, host);
  } catch (error) {
    if (signal.aborted) return NO_ANSWER;
    return { missing: "invalid", detail: `The company's own code failed: ${String(error.message).slice(0, 200)}` };
  }
}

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
  try {
    await ownFetch(url, { ...options, mode: "no-cors", referrerPolicy: "no-referrer" });
    return noFormat("The site answers, but doesn't let other sites read its agent-manifest.json.");
  } catch {
    return NO_ANSWER;
  }
}

function ownBridgeUrl(manifest, origin) {
  const path = manifest?.actions?.bridge;
  if (typeof path !== "string" || !URL.canParse(path, `${origin}/`)) return null;
  const url = new URL(path, `${origin}/`);
  return url.origin === origin && !url.username && !url.password ? url.href : null;
}

async function openBridge(url, signal) {
  for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
    const bridge = new ActionBridgeClient(url);
    const close = () => bridge.dispose();
    signal.addEventListener("abort", close, { once: true });
    try {
      await bridge.connect();
      return bridge;
    } catch {
      signal.removeEventListener("abort", close);
    }
  }
  return null;
}

let replyChecker;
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
