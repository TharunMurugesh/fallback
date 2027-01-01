// @ts-check

import { comparableName } from "./core/host.js";
import { acceptedCompanies } from "./pasted-list.js";

/** @typedef {import("./pasted-list.js").Suggested} Suggested */
/** @typedef {{ name: string, host: string, otherName: string, main: string, backup: string }} Shared */

/**
 * @param {{ text: string, companies: unknown }} main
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
export const SAMPLE = { main: madeUp(MAIN), backup: madeUp(BACKUP) };
