// @ts-check
// Turns an address into a company ID, and compares company names.
// Rules: docs/architecture.md, section 6.3.

import { LOCAL_HOSTS } from "./local-hosts.js";

const PRIVATE_ENDINGS = /\.(local|internal|lan|home|arpa|localhost)$/;
const LEGAL_ENDINGS = new Set(["ltd", "limited", "inc", "llc", "plc", "gmbh", "corp", "co", "pvt"]);

/**
 * The company ID for a host name, or null when it can't be one.
 * @param {unknown} host
 * @returns {string | null}
 */
export function companyId(host) {
  if (typeof host !== "string") return null;
  if (LOCAL_HOSTS.includes(host.toLowerCase())) return host.toLowerCase();

  let url;
  try {
    url = new URL(`https://${host}`);
  } catch {
    return null; // Not an address at all, which is an expected input here.
  }
  const hasMoreThanAHost = url.pathname !== "/" || url.search || url.hash || url.username || url.password || url.port;
  if (hasMoreThanAHost) return null;

  const name = url.hostname.replace(/\.$/, "");
  const isIpAddress = /^[\d.]+$/.test(name) || name.startsWith("[");
  if (isIpAddress || !name.includes(".") || PRIVATE_ENDINGS.test(name)) return null;
  return name;
}

/**
 * The company ID in an address that a user typed or pasted. A company answers from the root of its site,
 * so one in a folder, such as "name.github.io/shop", can't be asked. The root's owner may be someone else,
 * so the host then comes with a problem, for the user to agree to first (FR-18).
 * @param {string} text Such as "https://supplier.example" or "supplier.example".
 * @returns {{ host: string, problem: null | "has a folder" } | { host: null, problem: "empty" | "not an address" | "not https" | "not public" }}
 */
export function readAddress(text) {
  const failed = (problem) => ({ host: null, problem });
  const typed = text.trim();
  if (typed === "") return failed("empty");
  // "supplier.example:8443" has a port and no scheme, so only "://" counts as one.
  const url = URL.parse(typed.includes("://") ? typed : `https://${typed}`);
  if (!url || /\s/.test(typed)) return failed("not an address");
  const found = (host) => ({ host, problem: url.pathname === "/" ? null : /** @type {const} */ ("has a folder") });
  if (LOCAL_HOSTS.includes(url.host)) return found(url.host);
  if (url.protocol === "http:") return failed("not https");
  if (url.protocol !== "https:" || url.username || url.password) return failed("not an address");
  const host = companyId(url.host);
  return host ? found(host) : failed("not public");
}

/** The origin of a company ID. Always https on the live site. */
export function originOf(id) {
  return `${LOCAL_HOSTS.includes(id) ? "http" : "https"}://${id}`;
}

/**
 * Whether two names look like the same company, ignoring case, punctuation, word order and
 * endings such as Ltd. Names are only labels, so this can raise a doubt but never prove a match.
 * @param {string} a
 * @param {string} b
 */
export function namesAlike(a, b) {
  return comparableName(a) === comparableName(b);
}

/** What two names have in common when they are alike. */
export function comparableName(name) {
  return String(name ?? "")
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "") // Characters that nobody can see.
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N} ]/gu, " ")
    .split(/\s+/)
    .filter((word) => word && !LEGAL_ENDINGS.has(word))
    .sort()
    .join(" ");
}
