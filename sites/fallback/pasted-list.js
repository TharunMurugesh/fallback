// @ts-check
// Checks what our reader agent took out of a pasted list, before the visitor sees it. The text can be
// anyone's, and a model can invent a company, so a name counts only if the text really has it (FR-72).

import { comparableName, readAddress } from "./core/host.js";

/** About what fits in one call to the free model beside the instructions. */
export const MAX_LIST_BYTES = 8000;
const MAX_COMPANIES = 40;
const MAX_NAME = 60;
const MAX_USE = 60;

/** @typedef {{ name: string, for: string, host: string }} Suggested `host` is "" when nobody knows it. */

/** Why a text can't be read, or "". @param {string} text */
export function listProblem(text) {
  if (text.trim() === "") return "Paste the list first.";
  const isTooLong = new TextEncoder().encode(text).length > MAX_LIST_BYTES;
  return isTooLong ? "That is too long for the free AI model. Paste only the part with the companies." : "";
}

/**
 * @param {string} text What the visitor pasted.
 * @param {unknown} suggested The model's list of `{ name, used_for, web_address }`.
 * @param {{ host: string, name: string }[]} known Companies this drill already has. The same one must get the same
 *   address on both suppliers' lists, or nobody could see that they share it.
 * @param {string} supplier Whose list it is. It can't need itself.
 * @returns {Suggested[]}
 */
export function acceptedCompanies(text, suggested, known, supplier) {
  const written = ` ${plain(text)} `;
  const accepted = new Map();
  for (const company of Array.isArray(suggested) ? suggested : []) {
    const name = typeof company?.name === "string" ? company.name.replace(/\s+/g, " ").trim() : "";
    const words = plain(name);
    if (words.length < 2 || name.length > MAX_NAME || !written.includes(` ${words} `)) continue;
    const key = comparableName(name);
    const same = known.find((other) => comparableName(other.name) === key);
    const host = same?.host ?? readAddress(String(company.web_address ?? "")).host ?? "";
    if (host === supplier || accepted.has(key)) continue;
    const use = typeof company.used_for === "string" ? company.used_for.replace(/\s+/g, " ").trim() : "";
    accepted.set(key, { name, for: use.slice(0, MAX_USE), host });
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
