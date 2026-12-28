// @ts-check
// A made-up register, in the official layout, so that anyone can try the comparison without a real one.
// The first two contracts are the page's own demo: their suppliers share a telecom, and a cloud behind it.

const [MOTTLECODE, BRINDLETEXT, QUILLPING] = ["MOTTLECODE", "BRINDLETEXT", "QUILLPING"].map(madeUpCode);
const [TOLVERNE, CLOUD_X, UMBERFELL, UMBERFELL_WEST] = ["TOLVERNE", "CLOUDX", "UMBERFELL", "UMBERFELLWEST"].map(
  madeUpCode,
);

function madeUpCode(name) {
  return `XX${name}`.padEnd(18, "0").concat("01"); // As long as a real LEI, and no company has it.
}

const table = (rows) => rows.map((row) => row.join("\t")).join("\n");

export const SAMPLE_CHAINS = table([
  ["c0010", "c0020", "c0030", "c0040", "c0050", "c0060", "c0070"],
  ["CA-101", "S15", MOTTLECODE, "LEI", 1, "", ""],
  ["CA-101", "S15", TOLVERNE, "LEI", 2, MOTTLECODE, "LEI"],
  ["CA-101", "S15", UMBERFELL, "LEI", 2, MOTTLECODE, "LEI"],
  ["CA-101", "S17", CLOUD_X, "LEI", 2, MOTTLECODE, "LEI"],
  ["CA-101", "S17", CLOUD_X, "LEI", 3, TOLVERNE, "LEI"],
  ["CA-202", "S15", BRINDLETEXT, "LEI", 1, "", ""],
  ["CA-202", "S15", TOLVERNE, "LEI", 2, BRINDLETEXT, "LEI"],
  ["CA-202", "S17", CLOUD_X, "LEI", 3, TOLVERNE, "LEI"],
  ["CA-303", "S15", QUILLPING, "LEI", 1, "", ""],
  ["CA-303", "S15", UMBERFELL_WEST, "LEI", 2, QUILLPING, "LEI"],
]);

export const SAMPLE_PROVIDERS = table([
  ["c0010", "c0050", "c0110"],
  [MOTTLECODE, "Mottlecode", MOTTLECODE],
  [BRINDLETEXT, "Brindletext", BRINDLETEXT],
  [QUILLPING, "Quillping", QUILLPING],
  [TOLVERNE, "Tolverne Telecom", TOLVERNE],
  [CLOUD_X, "Cloud X", CLOUD_X],
  [UMBERFELL, "Umberfell Telecom", UMBERFELL],
  [UMBERFELL_WEST, "Umberfell Telecom West", UMBERFELL],
]);
