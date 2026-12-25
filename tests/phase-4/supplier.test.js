// The kit builds any supplier's site from its facts alone (FR-51).

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build } from "../../scripts/build.js";
import { fillHosts, liveHosts, NAMES } from "../../scripts/hosts.js";
import { makeSupplierSite, tryFacts } from "../../scripts/supplier.js";

const TODAY = "2026-12-25";
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const example = () => JSON.parse(read("kit/facts.example.json"));

let folder;
before(() => {
  folder = mkdtempSync(join(tmpdir(), "supplier-"));
});
after(() => rmSync(folder, { recursive: true, force: true }));

test("FR-51 facts alone give the second backup's site, file for file", () => {
  const hosts = liveHosts();
  build({ out: join(folder, "ours"), hosts });
  const facts = JSON.parse(fillHosts(read("sites/backup-two/facts.json"), hosts));
  makeSupplierSite({ brand: NAMES["backup-two"], facts, out: join(folder, "theirs"), today: TODAY });

  const files = (site) =>
    readdirSync(join(folder, site), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(join(folder, site).length + 1));
  const agentFiles = /assistant|manifest|links|agent-mcp|well-known/; // Named after the company, and who pays for its model.
  const [ours, theirs] = [files("ours/backup-two"), files("theirs")].map((list) =>
    list.filter((name) => !agentFiles.test(name)).sort(),
  );
  assert.deepEqual(theirs, ours);
  for (const name of theirs) {
    assert.equal(
      readFileSync(join(folder, "theirs", name), "utf8"),
      readFileSync(join(folder, "ours/backup-two", name), "utf8"),
      name,
    );
  }
});

describe("FR-51 the guide's example", () => {
  test("builds as it is, without the guide in it", () => {
    const out = join(folder, "example");
    makeSupplierSite({ brand: "Example Co", facts: example(), out, today: TODAY });
    assert.ok(existsSync(join(out, "bridge/action-bridge.html")));
    assert.ok(!existsSync(join(out, "README.md")) && !existsSync(join(out, "facts.example.json")));
    assert.throws(() => makeSupplierSite({ brand: "Example Co", facts: example(), out, today: TODAY }), /isn't empty/);
  });
  test("a company it doesn't list gets \"doesn't know\"", () => {
    const answers = tryFacts(example(), TODAY).filter(({ failure }) => failure === "not-listed.example");
    assert.deepEqual([...new Set(answers.map(({ says }) => says))], ["Doesn't know"]);
  });
  test("a restart time follows the length of the failure", () => {
    const answers = tryFacts(example(), TODAY).filter(({ failure }) => failure === "telecom.example");
    assert.deepEqual(
      answers.map(({ says }) => says),
      ["Back after 40 min", "Back after 4 h 10 min", "Back after 24 h 10 min"],
    );
  });
});

describe("FR-51 facts that can't be used build nothing, and say why", () => {
  const broken = {
    "an answer that isn't one of the six": [
      (facts) => (facts.answers["cloud.example"].answer = "maybe"),
      /cloud\.example: .*maybe|works/,
    ],
    "a review date that isn't a date": [(facts) => (facts.reviewed_on = "last week"), /reviewed_on/],
    "no companies it needs": [(facts) => delete facts.needs, /must list the companies it needs/],
    "no answers": [(facts) => delete facts.answers, /needs "answers"/],
  };
  for (const [name, [change, expected]] of Object.entries(broken)) {
    test(name, () => {
      const facts = example();
      change(facts);
      const out = join(folder, "broken");
      assert.throws(() => makeSupplierSite({ brand: "Broken Co", facts, out, today: TODAY }), expected);
      assert.ok(!existsSync(out));
    });
  }
  test("a name with markup in it", () => {
    const attempt = () =>
      makeSupplierSite({ brand: "<script>", facts: example(), out: join(folder, "broken"), today: TODAY });
    assert.throws(attempt, /company's name/);
  });
});
