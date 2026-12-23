import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../../scripts/build.js";
import { headersFor, parseHeaders } from "../../scripts/headers.js";
import { COMPANIES, fillHosts, localHosts, SITES } from "../../scripts/hosts.js";

const out = mkdtempSync(join(tmpdir(), "fallback-build-"));
after(() => rmSync(out, { recursive: true, force: true }));
const read = (path) => readFileSync(join(out, path), "utf8");

describe("T1.6 the build fills in every host", () => {
  const live = Object.fromEntries([...SITES, "proxy", "cloud-x"].map((site) => [site, `${site}-demo.pages.dev`]));

  test("a live build names only live hosts, and accepts no local one", () => {
    build({ out, hosts: live });
    assert.deepEqual(readdirSync(out).sort(), [...SITES].sort());
    assert.match(read("fallback/core/local-hosts.js"), /LOCAL_HOSTS = \[\]/);
    for (const site of COMPANIES) {
      const facts = read(`${site}/facts.json`);
      assert.doesNotMatch(facts, /\{\{|localhost|\.example/, site);
      assert.ok(JSON.parse(facts).answers[live["cloud-x"]], `${site} has no answer for Cloud X`);
    }
  });
  test("a local build accepts exactly the local hosts", () => {
    const hosts = localHosts(4173);
    build({ out, hosts, localHosts: SITES.map((site) => hosts[site]) });
    assert.match(read("fallback/core/local-hosts.js"), /telecom-t\.localhost:4173/);
    assert.doesNotMatch(read("fallback/core/local-hosts.js"), /cloud-x/);
  });
  test("a host that is missing stops the build", () => {
    const { "telecom-u": _, ...incomplete } = live;
    assert.throws(() => build({ out, hosts: incomplete }), /telecom-u/);
    assert.throws(() => fillHosts("{{nobody}}", live), /nobody/);
  });
});

test("T1.6 local headers follow Cloudflare's rules", () => {
  const rules = parseHeaders("/*\n  X-One: a\n  X-Two: b\n/bridge/*\n  ! X-One\n  X-Two: c\n");
  assert.deepEqual(headersFor(rules, "/"), { "x-one": "a", "x-two": "b" });
  assert.deepEqual(headersFor(rules, "/bridge/x.html"), { "x-two": "b, c" });
  assert.throws(() => parseHeaders("  X-One: a"), /before any path/);
});
