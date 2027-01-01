// The kit builds any supplier's site from its facts alone (FR-51).

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build } from "../../scripts/build.js";
import { COMPANIES, fillHosts, liveHosts, NAMES } from "../../scripts/hosts.js";
import { makeSupplierSite, tryFacts } from "../../scripts/supplier.js";

const TODAY = "2026-12-25";
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const example = () => JSON.parse(read("kit/facts.example.json"));

let folder;
before(() => {
  folder = mkdtempSync(join(tmpdir(), "supplier-"));
});
after(() => rmSync(folder, { recursive: true, force: true }));

test("FR-51 facts alone give the second backup's site, file for file, but for its look", () => {
  const hosts = liveHosts();
  build({ out: join(folder, "ours"), hosts });
  const facts = JSON.parse(fillHosts(read("sites/backup-two/facts.json"), hosts));
  makeSupplierSite({ brand: NAMES["backup-two"], facts, out: join(folder, "theirs"), today: TODAY });

  const files = (site) =>
    readdirSync(join(folder, site), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(join(folder, site).length + 1));
  const agentFiles = /assistant|manifest|links|agent-mcp|well-known/; // Named after the company, and who pays for its model.
  const looks = /^(index\.html|brand\.css)$/; // Ours has its own colours, and says that it is made up.
  const [ours, theirs] = [files("ours/backup-two"), files("theirs")].map((list) =>
    list.filter((name) => !agentFiles.test(name)).sort(),
  );
  assert.deepEqual(theirs, ours);
  for (const name of theirs.filter((file) => !looks.test(file))) {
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
  test("an address that no drill could ever match is refused, with the way to write it", () => {
    for (const written of [
      "https://cloud.example/",
      "Cloud.Example",
      "cloud.example/status",
      "cloud.example:8443",
      "the cloud",
    ]) {
      const facts = example();
      facts.answers = { [written]: facts.answers["cloud.example"] };
      assert.throws(
        () => tryFacts(facts, TODAY),
        (error) => {
          assert.ok(error.message.includes(`"${written}"`), error.message);
          assert.match(error.message, /cloud\.example|such as/);
          return true;
        },
      );
    }
  });
  test("a restart time follows the length of the failure", () => {
    const answers = tryFacts(example(), TODAY).filter(({ failure }) => failure === "telecom.example");
    assert.deepEqual(
      answers.map(({ says }) => says),
      ["Back after 40 min", "Back after 4 h 10 min", "Back after 24 h 10 min"],
    );
  });
});

describe("a company's own page", () => {
  const pageOf = (name, change) => {
    const facts = example();
    change?.(facts);
    const out = join(folder, name);
    makeSupplierSite({ brand: "Smith & Sons", facts, out, today: TODAY });
    return (file) => readFileSync(join(out, file), "utf8");
  };

  test("says in words what it answers to a drill", () => {
    const page = pageOf("words")("index.html");
    assert.ok(page.includes("<dt>cloud.example</dt><dd>We keep working.</dd>"));
    // It needs this one, so its facts have a name for it.
    assert.ok(
      page.includes("<dt>Example Telecom</dt><dd>We stop, and are back 10 minutes after the outage ends.</dd>"),
    );
    assert.ok(page.includes("We can't run without Example Telecom."));
    assert.ok(page.includes("Last checked on 1 December 2026."));
  });
  test("never calls a real company made up, and neither does its assistant", () => {
    const read = pageOf("real");
    assert.ok(!/made.up/i.test(read("index.html")));
    assert.ok(!/made.up/i.test(read("smith_sons_assistant.hocon")));
    assert.ok(read("smith_sons_assistant.hocon").includes("You are the assistant of Smith & Sons. Its service"));
  });
  test("shows markup in the facts as plain text", () => {
    const attack = '<img src=x onerror="alert(1)">';
    const page = pageOf("markup", (facts) => {
      facts.agent_facts = [attack];
      facts.service = attack;
      facts.needs[0].any_of[0].name = attack;
    })("index.html");
    assert.ok(!page.includes("<img"));
    assert.ok(page.includes("&#60;img src=x"));
  });
  test("keeps a fact given on request off the page and out of facts.json, and only the assistant has it", () => {
    const secret = "We also take customers at night.";
    const read = pageOf("on-request", (facts) => (facts.on_request = [secret]));
    for (const file of ["index.html", "facts.json"]) assert.ok(!read(file).includes(secret), file);
    assert.ok(read("index.html").includes("Not all our terms are on this page."));
    assert.ok(read("smith_sons_assistant.hocon").includes(`- ${secret}`));
    const without = pageOf("nothing-more");
    assert.ok(!/aren't on your page/.test(without("smith_sons_assistant.hocon")));
    assert.ok(!without("index.html").includes("Not all our terms"));
  });
  test("has no heading above an empty list when there are no facts for its assistant", () => {
    assert.ok(
      !pageOf("quiet", (facts) => delete facts.agent_facts)("index.html").includes("What customers should know"),
    );
  });
});

test("QR-25 each of our companies has a look of its own, and says that it is made up", () => {
  const out = join(folder, "looks");
  build({ out, hosts: liveHosts() });
  const looks = COMPANIES.map((site) => {
    assert.ok(readFileSync(join(out, site, "index.html"), "utf8").includes("This company is made up."), site);
    const css = readFileSync(join(out, site, "brand.css"), "utf8");
    return ["paper", "accent", "text-font"].map((setting) => css.match(new RegExp(`--${setting}: (.*);`))?.[1]);
  });
  for (const values of [0, 1, 2].map((index) => looks.map((look) => look[index]))) {
    assert.equal(new Set(values).size, COMPANIES.length, values.join(" | "));
  }
});

describe("FR-51 facts that can't be used build nothing, and say why", () => {
  const broken = {
    "an answer that isn't one of the six": [
      (facts) => (facts.answers["cloud.example"].answer = "maybe"),
      /cloud\.example: .*maybe|works/,
    ],
    "a review date that isn't a date": [(facts) => (facts.reviewed_on = "last week"), /reviewed_on/],
    "no companies it needs": [(facts) => delete facts.needs, /must list the companies it needs/],
    "facts for the assistant that aren't a list": [
      (facts) => (facts.on_request = "Ask us."),
      /"on_request" must be a list/,
    ],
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
