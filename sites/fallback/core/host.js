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
 * Whether two names look like the same company, ignoring case, punctuation, word order, endings
 * such as Ltd and letters of another alphabet that look the same. Names are only labels, so this can raise a doubt but never prove a match.
 * @param {string} a
 * @param {string} b
 */
export function namesAlike(a, b) {
  return lookOf(a) === lookOf(b);
}

/**
 * What a name looks like to a person. Only for raising a doubt: "Cloud 1" and "Cloud I" look the same too, so
 * two lists are compared with `comparableName`.
 */
export function lookOf(name) {
  const plain = String(name ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, ""); // Accents. The marks of Indian scripts are letters, and stay.
  const looks = (word) => [...word].map((letter) => LOOKS_LIKE.get(letter) ?? letter).join("");
  return comparableName(plain).split(" ").map(looks).sort().join(" "); // Endings go first: "Inc" would become "lnc".
}

/** Letters and digits that look like a Latin one, as capitals or as small letters. */
const LOOKS_LIKE = new Map(
  Object.entries({
    ...{ a: "аαɑ", b: "вβ", c: "сϲ", d: "ԁ", e: "еε", g: "ɡց", h: "нһηհ", j: "ј", k: "кκ", l: "iı1|іιӏ", m: "мμ" },
    ...{ n: "ոп", o: "0оοօ", p: "рρ", q: "ԛ", s: "ѕ", t: "тτ", u: "υս", v: "νѵ", w: "ԝω", x: "хχ", y: "у", z: "ζ" },
  }).flatMap(([latin, others]) => [...others].map((other) => [other, latin])),
);

/** Whether one word has letters of two alphabets that look alike. "Яндекс Cloud" and "NTTドコモ" are honest names. */
export function mixesAlphabets(name) {
  const scripts = [/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u, /\p{Script=Armenian}/u];
  const words = String(name ?? "")
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "")
    .split(/[^\p{L}\p{M}\p{N}]+/u);
  return words.some((word) => scripts.filter((script) => script.test(word)).length > 1);
}

/** What two names have in common when they are the same but for case, punctuation, word order and endings. */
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
