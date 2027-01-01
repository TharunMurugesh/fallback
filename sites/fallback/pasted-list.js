// @ts-check
// Checks what our reader agent took out of a pasted list, before the visitor sees it. The text can be
// anyone's, and a model can invent a company, so a name counts only if the text really has it (FR-72).

import { knownAddress } from "./big-providers.js";
import { comparableName, readAddress } from "./core/host.js";

/** About what fits in one call to the free model beside the instructions. */
export const PART_BYTES = 8000;
/** Real suppliers' tables have 2,000 to 30,000. Each part costs the visitor some of the day's allowance. */
export const MAX_LIST_BYTES = 4 * PART_BYTES;
const MAX_COMPANIES = 80;
const MAX_NAME = 60;
const MAX_USE = 60;
const MAX_CELL = 90;
/** Tables mark names with these, as in "Example Inc.**". */
const FOOTNOTE = /[*†‡\s]+$/u;

/** @typedef {{ name: string, for: string, host: string }} Suggested `host` is "" when nobody knows it. */

/** Why a text can't be read, or "". @param {string} text */
export function listProblem(text) {
  if (text.trim() === "") return "Paste the list first.";
  if (bytesOf(text) <= MAX_LIST_BYTES) return "";
  return "That is too long for the free AI model. Paste only the companies behind the service you use.";
}

const bytesOf = (text) => new TextEncoder().encode(text).length;

/**
 * What the model needs of a pasted table. A company's name and use are short, and the long cells are legal text,
 * which would cost the visitor's allowance. Lines that aren't from a table stay whole, because prose can name many.
 * @param {string} text
 */
export function withoutLongCells(text) {
  const shorten = (cell) => (cell.length > MAX_CELL ? `${cell.slice(0, MAX_CELL)}…` : cell);
  return text
    .split("\n")
    .map((line) => (line.includes("\t") ? line.split("\t").map(shorten).join("\t") : line))
    .filter((line) => line.trim() !== "")
    .join("\n");
}

/**
 * Cuts a long list between lines, so that no company is cut in two.
 * @param {string} text
 * @returns {string[]}
 */
export function partsOf(text) {
  const parts = [""];
  for (const line of text.split("\n")) {
    // Page text without any line break. A company at a cut is then lost, which is rare and does no harm.
    const pieces = bytesOf(line) > PART_BYTES ? (line.match(/.{1,2000}/gsu) ?? []) : [line];
    for (const piece of pieces) {
      const longer = `${parts[parts.length - 1]}${piece}\n`;
      if (bytesOf(longer) > PART_BYTES && parts[parts.length - 1] !== "") parts.push(`${piece}\n`);
      else parts[parts.length - 1] = longer;
    }
  }
  return parts.filter((part) => part.trim() !== "");
}

/**
 * @param {string} text What the visitor pasted.
 * @param {unknown} suggested The model's list of `{ name, used_for, web_address }`.
 * @param {{ host: string, name: string }[]} known Companies this drill already has. The same one must get the same
 *   address on both suppliers' lists, or nobody could see that they share it.
 * @param {string | null} supplier The address of the one whose list it is, when it is known. It can't need itself.
 * @returns {Suggested[]}
 */
export function acceptedCompanies(text, suggested, known, supplier) {
  const written = ` ${plain(text)} `;
  const accepted = new Map();
  const branches = new Map();
  for (const company of Array.isArray(suggested) ? suggested : []) {
    const name =
      typeof company?.name === "string" ? company.name.replace(/\s+/g, " ").replace(FOOTNOTE, "").trim() : "";
    const words = plain(name);
    if (words.length < 2 || name.length > MAX_NAME || !written.includes(` ${words} `)) continue;
    const key = comparableName(name);
    const same = known.find((other) => comparableName(other.name) === key);
    const shared = knownAddress(name);
    const host = same?.host ?? (shared || (readAddress(String(company.web_address ?? "")).host ?? ""));
    if (host === supplier || accepted.has(key)) continue;
    const use = typeof company.used_for === "string" ? company.used_for.replace(/\s+/g, " ").trim() : "";
    // One table can have three branches of Amazon. They are one company here, so they get one line with every use.
    const branch = shared && branches.get(host);
    if (branch) {
      if (use && !branch.for.includes(use)) branch.for = [branch.for, use].filter(Boolean).join(", ").slice(0, MAX_USE);
      continue;
    }
    const entry = { name, for: use.slice(0, MAX_USE), host };
    accepted.set(key, entry);
    if (shared) branches.set(host, entry);
    if (accepted.size === MAX_COMPANIES) break;
  }
  return [...accepted.values()];
}

/** The words alone, so that a line break, a bullet or a cell border in a table makes no difference. */
const plain = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
