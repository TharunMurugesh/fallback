// Step B of phase 9: no false witness earns good news, each answer says whose word it is and when it was
// given, and the page says which failures to check next.

import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { CASES } from "../../cases/known-answers.js";
import { NAMES } from "../../scripts/hosts.js";
import { readAddress } from "../../sites/fallback/core/host.js";
import { judge } from "../../sites/fallback/core/judge.js";
import { nextFailures } from "../../sites/fallback/core/next-failures.js";
import { nextToAsk } from "../../sites/fallback/core/plan.js";
import { approveCards, openPage, openSources, runDrill } from "../support/page.js";
import { editJson, launchBrowser, startSites } from "../support/sites.js";

let sites;
let browser;
before(async () => {
  [sites, browser] = await Promise.all([startSites(), launchBrowser()]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

async function visit(t, on = sites, options = { viewport: { width: 1366, height: 900 } }) {
  const page = await openPage(browser, on.url("fallback"), options);
  t.after(() => page.context().close());
  return page;
}
const contactsOf = (page) => {
  const names = new Set();
  page.on("request", (request) => {
    const [site] = new URL(request.url()).host.split(".");
    if (site !== "fallback") names.add(site);
  });
  return names;
};

describe("T9.6 a false witness never earns a holds, and a one-sided link says so", () => {
  const attacks = CASES.filter(({ area, warns }) => area === "False witnesses" && warns);
  test("each false witness that decides the verdict is named, with both addresses for a borrowed name", () => {
    assert.ok(attacks.length >= 5);
    for (const { name, drill } of attacks) {
      const [warning] = judge(drill).warnings;
      if (warning.code === "two sites use one name") assert.equal(new Set(warning.sites).size, 2, name);
      else assert.equal(warning.supplier, "backup.example", name);
    }
  });
  test("a company whose word couldn't count isn't contacted", () => {
    const { drill } = CASES.find(({ name }) => name === "a false telecom has the name of one on the page's list");
    const { "fake-t.example": _, ...suppliers } = drill.answers;
    assert.deepEqual(nextToAsk({ ...drill, answers: suppliers }), []);
  });

  test("on the page: a backup that lists another site under a real telecom's name gets no holds", async (t) => {
    const borrowed = (folder) =>
      editJson(join(folder, "facts.json"), (facts) => {
        facts.needs[0].any_of[0].name = NAMES["telecom-t"]; // At Telecom U's address.
        return facts;
      });
    const own = await startSites({ changes: { "backup-two": borrowed } });
    t.after(() => own.close());
    const page = await visit(t, own);
    await runDrill(page);
    await runDrill(page, "#try-another");
    assert.equal(await page.textContent("#verdict-title"), "Not known");
    const verdict = await page.innerText("#verdict");
    assert.ok(verdict.includes(`Two sites use the name ${NAMES["telecom-t"]}`), verdict);
    for (const site of ["telecom-t", "telecom-u"]) assert.ok(verdict.includes(own.host(site)), site);
    assert.equal(await page.locator("#verdict .rests").count(), 0);
  });

  test("T9.47 on the page: the line under the headline says whose word the link is", async (t) => {
    const names = await startSites({
      changes: {
        "telecom-u": (folder, host) =>
          editJson(join(folder, "facts.json"), (facts) => ({ ...facts, serves: [host("backup-two")] })),
      },
    });
    t.after(() => names.close());
    for (const [on, title, whoseWord] of [
      [
        sites,
        "Stays up if Cloud X fails, on Quillping's word",
        `${NAMES["backup-two"]} says it uses ${NAMES["telecom-u"]}, and ${NAMES["telecom-u"]} hasn't confirmed that ${NAMES["backup-two"]} is its customer.`,
      ],
      [
        names,
        "Stays up if Cloud X fails",
        "Both sites say so. We can't tell who runs them, so check that this address is really theirs.",
      ],
    ]) {
      const page = await visit(t, on);
      await runDrill(page);
      await runDrill(page, "#try-another");
      assert.equal(await page.textContent("#verdict-title"), title);
      const expected = `Rests on ${NAMES["telecom-u"]} (${on.host("telecom-u")}). ${whoseWord}`;
      assert.equal(await page.innerText("#verdict .rests"), expected);
    }
  });
});

describe("T9.8 the failures to check next", () => {
  test("after the second backup, Umberfell Telecom is first, and one click starts it", async (t) => {
    const page = await visit(t);
    await runDrill(page);
    const contacted = contactsOf(page);
    await runDrill(page, "#try-another");
    contacted.clear();

    await page.click(".next > summary"); // Folded, because it isn't the demo's next step.
    const [first] = await page.locator("#next-failures > li").allInnerTexts();
    assert.match(
      first,
      new RegExp(`^${NAMES["telecom-u"]}\\s+Would hit both suppliers\\s+Both suppliers say they need it`),
    );
    await page.locator("#next-failures button").first().click();
    await page.locator("#card").waitFor();
    assert.ok((await page.textContent("#card-question")).includes(`If ${NAMES["telecom-u"]}`));
    assert.deepEqual([...contacted], [], "someone was contacted before the card");
    await approveCards(page);
    assert.equal(await page.textContent("#verdict-title"), "Goes down too if Umberfell Telecom fails");
  });

  // Section 16 of the architecture.
  const question = {
    ...{ drill: "d1", failure: "x.example", failure_name: "Cloud X", lasts_minutes: 240 },
    ...{ accept_minutes: 60, today: "2026-12-27" },
  };
  const answer = (...groups) => ({
    format: "fallback-answer/1",
    question: { drill: "d1", failure: "x.example", lasts_minutes: 240 },
    answer: "works",
    reviewed_on: "2026-12-01",
    ...(groups.length > 0 && {
      needs: groups.map((names) => ({
        for: "x",
        any_of: names.map((name) => ({ host: `${name}.example`, name: name.toUpperCase() })),
        switch_minutes: 0,
      })),
    }),
  });
  const next = (main, backup, others = {}) =>
    nextFailures({
      question,
      main: "main.example",
      backup: "backup.example",
      answers: { "main.example": main, "backup.example": backup, ...others },
    }).map(({ failure, hits, because }) => [failure.split(".")[0], hits, because.map(({ through }) => through.length)]);

  test("a company behind both directly comes before one behind only the backup, and then the main one", () => {
    assert.deepEqual(next(answer(["a"], ["t"]), answer(["b"], ["t"])), [
      ["t", "both", [0, 0]],
      ["b", "backup", [0]],
      ["a", "main", [0]],
    ]);
  });
  test("one behind both, one step back", () => {
    const others = { "t.example": answer(["z"]), "u.example": answer(["z"]) };
    assert.deepEqual(next(answer(["t"]), answer(["u"]), others)[0], ["z", "both", [1, 1]]);
  });
  test("a company with a stand-in isn't listed, unless both rest on the same one", () => {
    assert.deepEqual(next(answer(["a"]), answer(["t", "u"])), [["a", "main", [0]]]);
    const others = { "t.example": answer(["z"]), "u.example": answer(["z"]) };
    assert.deepEqual(next(answer(["a"]), answer(["t", "u"]), others)[0], ["z", "backup", [2]]);
  });
  test("the user's own readings count, the failure just run doesn't, and no list gives no line", () => {
    const read = (...groups) => ({ ...answer(...groups), from: "user" });
    assert.deepEqual(next(read(["x"], ["t"]), read(["t"])), [["t", "both", [0, 0]]]);
    assert.deepEqual(next({ missing: "no answer" }, answer()), []);
  });
  test("an answer that is out of date gives no line, and at most six are shown", () => {
    assert.deepEqual(next({ ...answer(["t"]), reviewed_on: "2025-01-01" }, { missing: "no format" }), []);
    const [six, more] = [
      ["a", "b", "c", "d", "e", "f"],
      ["g", "h"],
    ].map((names) => names.map((name) => [name]));
    assert.equal(next(answer(...six), answer(...more)).length, 6);
  });
});

test("T9.9 a company that wasn't asked says so, and every answer shows when it was asked", async (t) => {
  const page = await visit(t);
  await page.clock.setFixedTime(new Date("2026-12-27T14:05:00"));
  await page.click("#run");
  await page.click("#ask");
  await page.locator("#so-far").waitFor();
  await page.locator("#card input").uncheck(); // The telecom.
  await page.click("#ask");
  await page.locator("#evidence").waitFor();
  await openSources(page);
  const rows = await page.locator("#evidence > li").allInnerTexts();
  assert.equal(rows.length, 3);
  for (const row of rows.slice(0, 2)) assert.match(row, /Asked at[\s\S]*Asked on\s+27 Dec 2026, 14:05/);
  assert.match(rows[2], /Not asked/);
  assert.match(rows[2], /Address/);
  assert.doesNotMatch(rows[2], /Asked (at|on)/);

  // The time survives a sign-in, which loads the page again.
  await page.clock.setFixedTime(new Date("2026-12-27T18:00:00"));
  await page.reload();
  await page.locator("#evidence").waitFor();
  await openSources(page);
  assert.match(await page.locator("#evidence > li").first().innerText(), /27 Dec 2026, 14:05/);
});

test("T9.10 an address with a folder gets its message before anyone is contacted", async (t) => {
  assert.deepEqual(readAddress("name.github.io/shop"), { host: "name.github.io", problem: "has a folder" });
  assert.deepEqual(readAddress("https://name.github.io/"), { host: "name.github.io", problem: null });

  const page = await visit(t);
  const contacted = contactsOf(page);
  await page.selectOption("[name=backup]", { label: "Another supplier…" });
  await page.fill("#backup-address", `${sites.url("backup-two")}/shop`);
  await page.click("#run");
  assert.match(await page.textContent("#backup-address-error"), /only the root of a site, not a folder/);
  assert.equal(await page.inputValue("#backup-address"), sites.host("backup-two"), "the root wasn't offered");
  assert.equal(await page.locator("#card").count(), 0);
  assert.deepEqual([...contacted], []);

  await page.click("#run"); // The visitor agrees to the root.
  await page.locator("#card").waitFor();
  assert.equal(await page.locator(`#card input[value="${sites.host("backup-two")}"]`).count(), 1);
});
