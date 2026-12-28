// @ts-check
// Reads a bank's own register of information, in the layout of Regulation (EU) 2024/2956: which companies are
// behind each contract (template B_05.02), and what they are called and who owns them (B_05.01). It then compares
// two contracts. No model, no page and no request: a register is confidential (FR-94).
//
// It can only give bad news. A company that isn't in the rows may still matter (BR-19).

/** The columns of each template that we use, by the last four digits of their official code. */
const CHAINS = { contract: "0010", service: "0020", company: "0030", rank: "0050", worksFor: "0060" };
const PROVIDERS = { company: "0010", name: "0050", latinName: "0060", parent: "0110" };
const TEMPLATES = {
  chains: { name: "B_05.02", columns: CHAINS, count: 7 },
  providers: { name: "B_05.01", columns: PROVIDERS, count: 12 },
};
const CODE = /^(?:B_05\.0([12])\.|c)?(\d{4})$/i;
/** The words of the official column names, for a row that has names and no codes. */
const COLUMN_NAME = /reference number|identification code|legal name|type of (?:code|person|ict)/i;

/**
 * @typedef {{ code: string, rank: number, worksFor: string, service: string }} Link A company's place in a contract.
 * @typedef {{ ref: string, links: Link[] }} Contract
 * @typedef {{ template: string, line: number, text: string, isCounted: boolean }} Problem A row that isn't clear.
 *   `isCounted` says whether it was used all the same, because leaving a company out could hide bad news.
 * @typedef {{ contracts: Contract[], companies: Map<string, { name: string, parent: string }>, problems: Problem[], wrong: string[] }} Register
 *   `wrong` says what is wrong with a whole table.
 */

/** @param {string} chains Rows of B_05.02. @param {string} providers Rows of B_05.01. @returns {Register} */
export function readRegister(chains, providers) {
  const problems = /** @type {Problem[]} */ ([]);
  const wrong = /** @type {string[]} */ ([]);
  const complain = (template) => (line, text, isCounted) => problems.push({ template, line, text, isCounted });

  const contracts = /** @type {Map<string, Contract & { lines: number[] }>} */ (new Map());
  const noteChain = complain(TEMPLATES.chains.name);
  for (const { line, cells } of rowsOf(chains, TEMPLATES.chains, wrong)) {
    const [ref, code, worksFor] = [cells.contract, codeOf(cells.company), codeOf(cells.worksFor)];
    const rank = Number(cells.rank);
    if (!ref || !code) {
      noteChain(line, `It has no ${ref ? "company" : "contract"}.`, false);
      continue;
    }
    if (!Number.isInteger(rank) || rank < 1) {
      noteChain(line, `Its rank is "${cells.rank}", not a whole number from 1.`, false);
      continue;
    }
    if (rank > 1 && !worksFor) noteChain(line, "It doesn't say which company it works for.", true);
    const contract = contracts.get(ref) ?? { ref, links: [], lines: [] };
    contract.links.push({ code, rank, worksFor, service: cells.service });
    contract.lines.push(line);
    contracts.set(ref, contract);
  }
  for (const { links, lines } of contracts.values()) {
    links.forEach(({ worksFor, rank }, index) => {
      if (rank > 1 && worksFor && !links.some(({ code }) => code === worksFor))
        noteChain(lines[index], `It works for ${worksFor}, which has no row in this contract.`, true);
    });
  }

  const companies = new Map();
  const noteProvider = complain(TEMPLATES.providers.name);
  for (const { line, cells } of rowsOf(providers, TEMPLATES.providers, wrong)) {
    const code = codeOf(cells.company);
    const name = cells.name || cells.latinName;
    if (code) companies.set(code, { name: name || code, parent: codeOf(cells.parent) || code });
    if (!code || !name) noteProvider(line, `It has no ${code ? "name" : "code"}.`, Boolean(code));
  }
  return {
    contracts: [...contracts.values()].map(({ ref, links }) => ({ ref, links })),
    ...{ companies, problems, wrong },
  };
}

/** The company that a contract is with, or the first one in it. @param {Contract} contract */
export const directProvider = ({ links }) => (links.find(({ rank }) => rank === 1) ?? links[0]).code;

/**
 * What two contracts have in common.
 * @param {Register} register
 * @param {string} main The reference of a contract. @param {string} backup
 * @returns {{ shared: { code: string, main: Link[], backup: Link[] }[], groups: { parent: string, main: string[], backup: string[] }[], alone: string[] }}
 *   `shared` are companies in both. `groups` are owners of one company in each, where the two aren't the same one.
 *   `alone` are contracts with no subcontractor in the rows, about which this can say next to nothing.
 */
export function compareContracts({ contracts, companies }, main, backup) {
  const linksOf = (ref) => contracts.find((contract) => contract.ref === ref)?.links ?? [];
  const [inMain, inBackup] = [linksOf(main), linksOf(backup)];
  const codesOf = (links) => [...new Set(links.map(({ code }) => code))];
  const of = (links, code) => links.filter((link) => link.code === code);
  const deepest = (code) => Math.max(...of([...inMain, ...inBackup], code).map(({ rank }) => rank));

  // The deepest first: a cloud behind a telecom that both use takes the telecom with it.
  const shared = codesOf(inMain)
    .filter((code) => of(inBackup, code).length > 0)
    .sort((one, other) => deepest(other) - deepest(one) || (one < other ? -1 : 1))
    .map((code) => ({ code, main: of(inMain, code), backup: of(inBackup, code) }));

  const ownerOf = (code) => companies.get(code)?.parent ?? code;
  const isShared = (code) => shared.some((one) => one.code === code);
  const members = (links, owner) => codesOf(links).filter((code) => ownerOf(code) === owner && !isShared(code));
  const groups = [...new Set(codesOf(inMain).map(ownerOf))]
    .map((parent) => ({ parent, main: members(inMain, parent), backup: members(inBackup, parent) }))
    .filter((group) => group.main.length > 0 && group.backup.length > 0);

  const alone = [main, backup].filter((ref) => linksOf(ref).every(({ rank }) => rank === 1));
  return { shared, groups, alone };
}

// --- The tables ------------------------------------------------------------------------------------

/** LEIs and other codes, however they were typed. */
const codeOf = (text) => text.replace(/\s+/g, "").toUpperCase();

/**
 * The rows of one template, with the cells that we use. A table can come with the official codes above it, with the
 * names of the columns, or with neither. Then it must have every column, in the official order.
 * @param {string} text
 * @param {{ name: string, columns: Record<string, string>, count: number }} template
 * @param {string[]} wrong Gets a sentence when the whole table can't be read.
 * @returns {{ line: number, cells: Record<string, string> }[]}
 */
function rowsOf(text, { name, columns, count }, wrong) {
  const table = tableOf(text);
  if (table.length === 0) return [];
  const isCodes = ({ cells }) => cells.filter((cell) => CODE.test(cell)).length >= 2;
  const header = table.findIndex(isCodes);
  let places = Array.from({ length: count }, (_, index) => String((index + 1) * 10).padStart(4, "0"));
  if (header >= 0) {
    const found = table[header].cells.map((cell) => CODE.exec(cell));
    const other = found.find((match) => match?.[1] && `B_05.0${match[1]}` !== name);
    if (other) {
      wrong.push(`The rows under "${name}" are from template B_05.0${other[1]}.`);
      return [];
    }
    places = found.map((match) => match?.[2] ?? "");
  } else if (table.every(({ cells }) => cells.length !== count)) {
    wrong.push(
      `The rows under "${name}" have ${table[0].cells.length} columns, and the official layout has ${count}. Copy the row with the column codes too.`,
    );
    return [];
  }
  const missing = Object.values(columns).filter((column) => !places.includes(column) && column !== "0060");
  if (missing.length > 0) {
    wrong.push(`The rows under "${name}" have no column ${missing.join(" or ")}.`);
    return [];
  }
  return table
    .slice(header + 1)
    .filter(({ cells }) => cells.filter((cell) => COLUMN_NAME.test(cell)).length < 2)
    .map(({ line, cells }) => ({
      line,
      cells: Object.fromEntries(
        Object.entries(columns).map(([use, column]) => [use, cells[places.indexOf(column)] ?? ""]),
      ),
    }));
}

/** Cells copied from a spreadsheet, or a CSV file. A cell in quotation marks may hold the separator or a new line. */
function tableOf(text) {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = clean.split("\n").find((line) => line.trim() !== "") ?? "";
  const separator = first.includes("\t") ? "\t" : first.split(";").length > first.split(",").length ? ";" : ",";
  const table = [];
  let [cells, cell, isQuoted, line, startedAt] = [/** @type {string[]} */ ([]), "", false, 1, 1];
  const endRow = () => {
    cells.push(cell.trim());
    if (cells.some((one) => one !== "")) table.push({ line: startedAt, cells });
    [cells, cell] = [[], ""];
  };
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (char === "\n") line += 1;
    if (isQuoted) {
      if (char !== '"') cell += char;
      else if (clean[i + 1] === '"') cell += clean[i++];
      else isQuoted = false;
    } else if (char === '"' && cell.trim() === "") [isQuoted, cell] = [true, ""];
    else if (char === separator) {
      cells.push(cell.trim());
      cell = "";
    } else if (char === "\n") {
      endRow();
      startedAt = line;
    } else cell += char;
  }
  endRow();
  return table;
}
