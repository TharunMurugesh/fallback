// @ts-check
// Who is on both suppliers' public lists (FR-106). Our reader agent takes the companies out of each text, and this
// matches them. It says nothing about what would stop: a list shows use, and never that (BR-19).

import { comparableName } from "./core/host.js";
import { acceptedCompanies } from "./pasted-list.js";

/** @typedef {import("./pasted-list.js").Suggested} Suggested */
/** @typedef {{ name: string, host: string, otherName: string, main: string, backup: string }} Shared `otherName` is how the backup's list writes it, when that differs. The last two say what each list uses it for. */

/**
 * @param {{ text: string, companies: unknown }} main What was pasted, and what the model took out of it.
 * @param {{ text: string, companies: unknown }} backup
 * @returns {{ shared: Shared[], counts: [number, number] }}
 */
export function compareLists(main, backup) {
  const [first, second] = [main, backup].map(({ text, companies }) => acceptedCompanies(text, companies, [], null));
  const shared = first.flatMap((one) => {
    const other = second.find((company) => isSame(one, company));
    if (!other) return [];
    const isWrittenAlike = comparableName(one.name) === comparableName(other.name);
    const otherName = isWrittenAlike ? "" : other.name;
    return [{ name: one.name, host: one.host || other.host, otherName, main: one.for, backup: other.for }];
  });
  return { shared, counts: [first.length, second.length] };
}

/** The address alone can be the model's guess, so the page shows both names when they differ. */
const isSame = (one, other) =>
  comparableName(one.name) === comparableName(other.name) || (one.host !== "" && one.host === other.host);

const table = (rows) => rows.map((row) => row.join("\t")).join("\n");
const MAIN = [
  ["Tolverne Telecom", "Delivers texts"],
  ["Cloud X", "Hosting"],
  ["Pennywhistle Pay", "Card payments"],
  ["Hollowbrook Mail", "Support tickets"],
];
const BACKUP = [
  ["Cloud X Ltd", "Backups"],
  ["Tolverne Telecom", "Phone routes"],
  ["Larkspur Logs", "Error logs"],
];
const madeUp = (rows) => ({
  text: table(rows),
  companies: rows.map(([name, used_for]) => ({ name, used_for, web_address: "" })),
});
/** Two made-up lists, already read, so that trying this needs no AI. */
export const SAMPLE = { main: madeUp(MAIN), backup: madeUp(BACKUP) };
