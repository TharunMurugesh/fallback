// @ts-check

import { LOCAL_HOSTS } from "./local-hosts.js";

const PRIVATE_ENDINGS = /\.(local|internal|lan|home|arpa|localhost)$/;
const LEGAL_ENDINGS = new Set(["ltd", "limited", "inc", "llc", "plc", "gmbh", "corp", "co", "pvt"]);

/**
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
    return null;
  }
  const hasMoreThanAHost = url.pathname !== "/" || url.search || url.hash || url.username || url.password || url.port;
  if (hasMoreThanAHost) return null;

  const name = url.hostname.replace(/\.$/, "");
  const isIpAddress = /^[\d.]+$/.test(name) || name.startsWith("[");
  if (isIpAddress || !name.includes(".") || PRIVATE_ENDINGS.test(name)) return null;
  return name;
}

/**
 * @param {string} text
 * @returns {{ host: string, problem: null | "has a folder" } | { host: null, problem: "empty" | "not an address" | "not https" | "not public" }}
 */
export function readAddress(text) {
  const failed = (problem) => ({ host: null, problem });
  const typed = text.trim();
  if (typed === "") return failed("empty");
  const url = URL.parse(typed.includes("://") ? typed : `https://${typed}`);
  if (!url || /\s/.test(typed)) return failed("not an address");
  const found = (host) => ({ host, problem: url.pathname === "/" ? null : /** @type {const} */ ("has a folder") });
  if (LOCAL_HOSTS.includes(url.host)) return found(url.host);
  if (url.protocol === "http:") return failed("not https");
  if (url.protocol !== "https:" || url.username || url.password) return failed("not an address");
  const host = companyId(url.host);
  return host ? found(host) : failed("not public");
}

export function originOf(id) {
  return `${LOCAL_HOSTS.includes(id) ? "http" : "https"}://${id}`;
}

/**
 * @param {string} a
 * @param {string} b
 */
export function namesAlike(a, b) {
  return lookOf(a) === lookOf(b);
}

export function lookOf(name) {
  const plain = String(name ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
  const looks = (word) => [...word].map((letter) => LOOKS_LIKE.get(letter) ?? letter).join("");
  return comparableName(plain).split(" ").map(looks).sort().join(" ");
}

const LOOKS_LIKE = new Map(
  Object.entries({
    ...{ a: "аαɑ", b: "вβ", c: "сϲ", d: "ԁ", e: "еε", g: "ɡց", h: "нһηհ", j: "ј", k: "кκ", l: "iı1|іιӏ", m: "мμ" },
    ...{ n: "ոп", o: "0оοօ", p: "рρ", q: "ԛ", s: "ѕ", t: "тτ", u: "υս", v: "νѵ", w: "ԝω", x: "хχ", y: "у", z: "ζ" },
  }).flatMap(([latin, others]) => [...others].map((other) => [other, latin])),
);

export function mixesAlphabets(name) {
  const scripts = [/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u, /\p{Script=Armenian}/u];
  const words = String(name ?? "")
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "")
    .split(/[^\p{L}\p{M}\p{N}]+/u);
  return words.some((word) => scripts.filter((script) => script.test(word)).length > 1);
}

export function comparableName(name) {
  return String(name ?? "")
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N} ]/gu, " ")
    .split(/\s+/)
    .filter((word) => word && !LEGAL_ENDINGS.has(word))
    .sort()
    .join(" ");
}
