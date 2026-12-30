// Two companies' amounts may be one and the same capacity. Code adds them only when the supplier says that its own
// is already set aside at the company behind it (FR-98).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { MAX_QUESTION, Needs } from "../../sites/fallback/needs.js";

const NOTE = "25,000 codes an hour";
const BACKUP = "backup.example";
const TELECOM = "telecom.example";
const MORE = "We can add more if our telecom has room.";
const OWN = "New standby customers can send up to 10,000 codes an hour.";
const SET_ASIDE = "That 10,000 is already set aside for us at our telecom.";
const ADDS = "Any customer can add 20,000 texts an hour at once.";

/** The need, once a model has read both replies. `status` is what the model made of the second one. */
function after(supplierSays, { adds = ADDS, status = "yes", note = NOTE } = {}) {
  const needs = new Needs(note);
  needs.asked(BACKUP, needs.question);
  needs.replied(BACKUP, supplierSays);
  assert.ok(needs.passOn(TELECOM, [1]));
  needs.asked(TELECOM, `Can a customer add ${needs.stillToAsk[0]}?`);
  needs.replied(TELECOM, adds);
  needs.report([{ need: 1, status, quote: adds }]);
  return needs.list[0];
}

describe("T9.67 two amounts are added only when the supplier says that they are separate", () => {
  test("when nobody says so, it is open, and the cause names both amounts and whom to ask", () => {
    const need = after(`${OWN} ${MORE}`);
    assert.deepEqual([need.status, need.by, need.quote], ["depends", BACKUP, OWN]);
    assert.match(need.note, /10,000.*20,000/);
    assert.match(need.note, /separate/);
  });
  test("when the supplier's is set aside, both count", () => {
    for (const said of [
      `${OWN} ${SET_ASIDE}`,
      `${OWN} That is already reserved for us with our telecom.`,
      `${OWN} This amount is already set aside at our telecom.`,
      `${OWN} Our telecom has already set aside that 10,000 for us.`,
      `${OWN} That 10,000 is separate from what our telecom can add.`,
      "New standby customers can send up to 10,000 codes an hour, already set aside for us at our telecom.",
      "New standby customers can send up to 10,000 codes an hour, which is already reserved with our telecom.",
    ]) {
      assert.equal(after(`${said} ${MORE}`).status, "yes", said);
    }
  });
  test("both together must still be enough", () => {
    const need = after(`${OWN} ${SET_ASIDE} ${MORE}`, { adds: "Any customer can add 12,000 texts an hour." });
    assert.equal(need.status, "depends");
  });
  test("the company behind may be enough by itself", () => {
    assert.equal(after(`${OWN} ${MORE}`, { adds: "Any customer can add 25,000 texts an hour." }).status, "yes");
    assert.equal(after(`${OWN} ${MORE}`, { adds: "Any customer can add 24,999 texts an hour." }).status, "depends");
  });
  test("words that sound alike don't count", () => {
    for (const said of [
      `${OWN} That comes out of the room our telecom has.`,
      `${OWN} That 10,000 is not set aside at our telecom.`,
      `${OWN} That 10,000 isn't separate from what our telecom can add.`,
      `${OWN} That 10,000 can be set aside at our telecom.`,
      `${OWN} That 10,000 will be reserved with our telecom.`,
      `${OWN} That 10,000 is usually set aside for us at our telecom.`,
      `${OWN} That 10,000 is already set aside for us at our telecom if we ask in time.`,
      `${OWN} That 10,000 is already set aside for us at our telecom, shared with three other firms.`,
      `${OWN} That 10,000 is already set aside for existing customers at our telecom.`,
      `${OWN} That 10,000 is already set aside for standby customers.`,
      `${OWN} 4,000 codes are already set aside for us at our telecom.`,
      `${OWN} Of that, 4,000 of 10,000 is already set aside for us at our telecom.`,
      `${OWN} I don't know whether that 10,000 is already set aside for us at our telecom.`,
      `${OWN} Is that 10,000 already set aside for us at our telecom?`,
      `We bill monthly. That is already set aside for us at our telecom. ${OWN}`,
    ]) {
      assert.equal(after(`${said} ${MORE}`).status, "depends", said);
    }
  });
  test("a model that doubts the sum, or says no to it, gets the same open answer", () => {
    for (const status of ["depends", "no"]) {
      const need = after(`${OWN} ${MORE}`, { status });
      assert.deepEqual([need.status, need.by], ["depends", BACKUP], status);
      assert.match(need.note, /separate/);
    }
  });
  test("an amount that is too small either way is still a no, without a word about the sum", () => {
    const need = after(`${OWN} ${MORE}`, { status: "no", note: "60,000 codes an hour" });
    assert.deepEqual([need.status, need.by, need.note], ["no", TELECOM, undefined]);
  });
  test("saying so doesn't cost a supplier that is enough alone its yes", () => {
    const needs = new Needs("8,000 codes an hour");
    needs.asked(BACKUP, needs.question);
    needs.replied(BACKUP, `${OWN} ${SET_ASIDE}`);
    needs.report([{ need: 1, status: "yes", quote: OWN }]);
    assert.equal(needs.list[0].status, "yes");
  });
});

describe("T9.67 the supplier is asked whether its amount is set aside", () => {
  const ASKS = /already set aside for you/;
  const asking = (note) => new Needs(note, "", [], true).question;
  test("only about an amount, and only when it has a company behind it", () => {
    assert.match(asking(NOTE), ASKS);
    assert.match(asking("25,000 codes an hour on a Saturday night"), ASKS);
    assert.doesNotMatch(asking("Our own sender name"), ASKS);
    assert.doesNotMatch(asking(""), ASKS);
    assert.doesNotMatch(new Needs(NOTE).question, ASKS);
  });
  test("it never pushes out a need, or passes the longest question", () => {
    for (let length = 1; length <= 200; length += 1) {
      const note = `25,000 codes an hour, and ${"x".repeat(length)}`;
      const [plain, more] = [new Needs(note).question, asking(note)];
      assert.ok(more.length <= MAX_QUESTION);
      assert.ok(more.startsWith(plain.replace(/\.$/, "")), note);
    }
  });
});

test("T9.67 the demo's own supplier says that its amount is set aside, so its yes is earned", () => {
  const factsOf = (site) =>
    JSON.parse(readFileSync(new URL(`../../sites/${site}/facts.json`, import.meta.url), "utf8")).agent_facts.join(" ");
  assert.equal(after(factsOf("backup-two"), { adds: "You can add 20,000 texts an hour at once." }).status, "yes");
  assert.match(factsOf("telecom-u"), /can add 20,000 texts an hour at once/);
});
