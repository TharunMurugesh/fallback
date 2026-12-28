// A bank's own register of information, pasted (FR-94). Every company and code here is made up. The layout is that of
// Commission Implementing Regulation (EU) 2024/2956, templates B_05.01 and B_05.02.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { compareContracts, readRegister } from "../../sites/fallback/core/register.js";
import { SAMPLE_CHAINS, SAMPLE_PROVIDERS } from "../../sites/fallback/register-sample.js";
import { openPage } from "../support/page.js";
import { launchBrowser, startSites } from "../support/sites.js";

const OFFICIAL = "B_05.02.0010,B_05.02.0020,B_05.02.0030,B_05.02.0040,B_05.02.0050,B_05.02.0060,B_05.02.0070";
const namesOf = ({ companies }, codes) => codes.map((code) => companies.get(code)?.name);
const summary = (register, main, backup) => {
  const { shared, groups, alone } = compareContracts(register, main, backup);
  return {
    shared: namesOf(
      register,
      shared.map(({ code }) => code),
    ),
    owners: namesOf(
      register,
      groups.map(({ parent }) => parent),
    ),
    alone,
  };
};

describe("T9.62 what two contracts share", () => {
  const sample = readRegister(SAMPLE_CHAINS, SAMPLE_PROVIDERS);

  test("a company at any depth of both, the deepest first", () => {
    assert.deepEqual([sample.problems, sample.wrong], [[], []]);
    assert.deepEqual(summary(sample, "CA-101", "CA-202"), {
      ...{ shared: ["Cloud X", "Tolverne Telecom"], owners: [], alone: [] },
    });
  });
  test("two companies of one owner, which no list of names would show", () => {
    assert.deepEqual(summary(sample, "CA-101", "CA-303"), { shared: [], owners: ["Umberfell Telecom"], alone: [] });
  });
  test("nothing shared is no good news, and a contract without subcontractors is named", () => {
    const register = readRegister("A,S15,ONE,LEI,1,,\nB,S15,TWO,LEI,1,,\nB,S17,CLOUD,LEI,2,TWO,LEI", "");
    assert.deepEqual(summary(register, "A", "B"), { shared: [], owners: [], alone: ["A"] });
  });
  test("a code counts as the same one however it was typed, also without any names", () => {
    const register = readRegister(
      "A,S1,one,LEI,1,,\nA,S1,clo ud,LEI,2,ONE,LEI\nB,S1,TWO,LEI,1,,\nB,S1,CLOUD,LEI,2,two,LEI",
      "",
    );
    assert.deepEqual(
      compareContracts(register, "A", "B").shared.map(({ code }) => code),
      ["CLOUD"],
    );
    assert.deepEqual(register.problems, []);
  });
});

describe("T9.62 the layouts that a register comes in", () => {
  const rows = [
    ["A", "S15", "ONE", "LEI", "1", "", ""],
    ["A", "S17", "CLOUD", "LEI", "2", "ONE", "LEI"],
  ];
  const wanted = [
    { code: "ONE", rank: 1, worksFor: "", service: "S15" },
    { code: "CLOUD", rank: 2, worksFor: "ONE", service: "S17" },
  ];
  const names =
    "Contractual arrangement reference number\tType of ICT services\tIdentification code\tType of code\tRank\tIdentification code of the recipient\tType of code";
  const text = (separator) => rows.map((row) => row.join(separator)).join("\n");
  for (const [name, pasted] of Object.entries({
    "official codes, with commas": `${OFFICIAL}\n${text(",")}`,
    "the reporting file's codes, with semicolons": `c0010;c0020;c0030;c0040;c0050;c0060;c0070\r\n${text(";")}\r\n`,
    "a spreadsheet, with names above the codes": `${names}\n${OFFICIAL.replaceAll(",", "\t")}\n${text("\t")}`,
    "a spreadsheet, with codes above the names": `${OFFICIAL.replaceAll(",", "\t")}\n${names}\n${text("\t")}`,
    "names alone": `${names}\n${text("\t")}`,
    "every column and nothing above": text("\t"),
    "a byte order mark and quotation marks": `\uFEFF"c0010","c0020","c0030","c0040","c0050","c0060","c0070"\n${text(",").replaceAll("CLOUD", '"CLOUD"')}`,
  })) {
    test(name, () => {
      const { contracts, problems, wrong } = readRegister(pasted, "");
      assert.deepEqual([problems, wrong], [[], []]);
      assert.deepEqual(contracts, [{ ref: "A", links: wanted }]);
    });
  }
  test("columns in another order, and fewer of them", () => {
    const { contracts } = readRegister("c0050\tc0030\tc0010\tc0060\tc0020\n2\tCLOUD\tA\tONE\tS17", "");
    assert.deepEqual(contracts[0].links, [wanted[1]]);
  });
  test("a name with a comma, quotation marks and a new line in it", () => {
    const { companies } = readRegister("", 'c0010,c0050,c0110\nONE,"One, ""Uno""\nLtd",PARENT\nTWO,Legal Name Ltd,');
    assert.deepEqual(companies.get("ONE"), { name: 'One, "Uno"\nLtd', parent: "PARENT" });
    assert.deepEqual(companies.get("TWO"), { name: "Legal Name Ltd", parent: "TWO" });
  });
});

describe("T9.62 no row is left out in silence", () => {
  const problemsOf = (rows) =>
    readRegister(`${OFFICIAL}\n${rows}`, "").problems.map(({ line, text, isCounted }) => [line, text, isCounted]);

  test("one without a contract, a company or a rank is named with its line", () => {
    assert.deepEqual(problemsOf("A,S1,ONE,LEI,1,,\n,S1,X,LEI,2,ONE,LEI\nA,S1,,LEI,2,ONE,LEI\nA,S1,X,LEI,two,ONE,LEI"), [
      [3, "It has no contract.", false],
      [4, "It has no company.", false],
      [5, 'Its rank is "two", not a whole number from 1.', false],
    ]);
  });
  test("one that says too little about its place is counted all the same, because it may be the shared one", () => {
    assert.deepEqual(problemsOf("A,S1,ONE,LEI,1,,\nA,S1,X,LEI,2,,\nA,S1,Y,LEI,3,GONE,LEI"), [
      [3, "It doesn't say which company it works for.", true],
      [4, "It works for GONE, which has no row in this contract.", true],
    ]);
    const { contracts } = readRegister(`${OFFICIAL}\nA,S1,X,LEI,2,,`, "");
    assert.equal(contracts[0].links.length, 1);
  });
  test("a table that isn't this one says so, and gives nothing", () => {
    const { contracts, wrong } = readRegister("B_05.01.0010\tB_05.01.0050\nONE\tOne", "a,b\n1,2");
    assert.deepEqual(contracts, []);
    assert.deepEqual(wrong, [
      'The rows under "B_05.02" are from template B_05.01.',
      'The rows under "B_05.01" have 2 columns, and the official layout has 12. Copy the row with the column codes too.',
    ]);
    assert.match(readRegister("c0010\tc0030\nA\tONE", "").wrong[0], /no column 0020 or 0050/);
  });
  test("a register of 20,000 rows is read in under a second", () => {
    const many = Array.from({ length: 20_000 }, (_, i) => `C${i % 4000},S1,X${i},LEI,${(i % 5) + 1},,`).join("\n");
    const start = performance.now();
    assert.equal(readRegister(many, "").contracts.length, 4000);
    assert.ok(performance.now() - start < 1000);
  });
});

describe("T9.63 the register on the page", () => {
  let browser;
  let sites;
  before(async () => {
    [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
  });
  after(async () => {
    await browser?.close();
    await sites?.close();
  });
  async function open(t, viewport = { width: 1280, height: 800 }) {
    const page = await openPage(browser, sites.url("fallback"), { viewport });
    t.after(() => page.context().close());
    await page.waitForLoadState("networkidle");
    await page.locator("#drill [data-register]").click();
    await page.locator("#register").waitFor();
    return page;
  }

  test("the made-up one shows the shared cloud, and nothing is sent or kept", async (t) => {
    const page = await open(t);
    const [requests, before] = [
      [],
      await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])),
    ];
    page.on("request", (request) => requests.push(request.url()));
    await page.click("#register-sample");
    const text = await page.innerText("#register-result");
    assert.match(text, /^2 companies are behind both suppliers/);
    assert.match(text, /Cloud X\s+Behind both\s+Under the main contract it works for Mottlecode and Tolverne Telecom/i);
    assert.match(text, /isn't in these rows may still be behind both\. This is no verdict/);
    await page.selectOption("#register-backup", "CA-303");
    assert.match(
      await page.innerText("#register-result"),
      /two have the same owner[\s\S]*It owns Umberfell Telecom under the main contract, and Umberfell Telecom West/,
    );
    await page.selectOption("#register-backup", "CA-101");
    assert.match(await page.innerText("#register-result"), /two different contracts/);
    assert.deepEqual(requests, []);
    assert.equal(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])), before);

    await page.keyboard.press("Escape");
    await page.locator("#register").waitFor({ state: "detached" });
    await page.locator("#drill [data-register]").click();
    assert.equal(await page.inputValue("#register-chains"), "", "a closed register was kept");
  });
  test("rows that aren't clear are named, and hostile text is only text", async (t) => {
    const page = await open(t, { width: 360, height: 740 });
    const bad = "<img src=x onerror=alert(1)>";
    await page.fill(
      "#register-chains",
      `A\tS1\t${bad}\tLEI\t1\t\t\nB\tS1\t${bad}\tLEI\t1\t\t\nB\tS1\tX\tLEI\tsecond\t\t`,
    );
    assert.match(await page.innerText("#register-problems"), /B_05\.02, line 3: Its rank is "second".*It was left out/);
    assert.equal(await page.locator("#register img").count(), 0);
    const [width, room] = await page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.querySelector("#register");
      return [scrollWidth, clientWidth];
    });
    assert.ok(width <= room, `${width} of ${room}`);
  });
});
