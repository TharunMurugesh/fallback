// Our own count of suppliers that share a host (section 3 of the requirements). The documents and the page say what
// the saved lists give, and the page names no company.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { countPairs, readLists } from "../../trials/shared-hosts.js";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const { suppliers, left_out } = readLists();
const count = countPairs(suppliers);

describe("T9.98 the count of shared hosts", () => {
  test("counts a pair once, however many hosts it shares, and a supplier behind the other one", () => {
    const one = (name, hosts, uses = []) => ({ name, list: "", dated: null, says: "", hosts, suppliers_it_uses: uses });
    const all = [one("a", ["x", "y"]), one("b", ["x", "y"]), one("c", ["z"], ["a", "b"]), one("d", [])];
    const { pairs, sameHost, oneUsesTheOther, either } = countPairs(all);
    assert.deepEqual([pairs, sameHost, oneUsesTheOther, either], [6, 1, 2, 3]);
  });
  test("each list has its address and its words, and each supplier is there once", () => {
    const names = suppliers.map(({ name }) => name);
    assert.equal(new Set(names).size, names.length);
    for (const { name, list, says, suppliers_it_uses = [] } of suppliers) {
      assert.match(list, /^https:\/\//, name);
      assert.ok(says.length > 20, name);
      for (const other of suppliers_it_uses) assert.ok(names.includes(other), `${name} uses ${other}`);
    }
    for (const { name, why } of left_out) assert.ok(why && !names.includes(name), name);
  });
  test("the documents and the page give its numbers", () => {
    const { pairs, sameHost, either } = count;
    const share = Math.round((100 * sameHost) / pairs);
    for (const path of ["docs/proof.md", "docs/requirements.md"]) {
      const text = read(path);
      assert.ok(text.includes(`Of the ${pairs} pairs`), path);
      assert.ok(text.includes(`${sameHost} (${share}%) name the same host`), path);
      assert.ok(new RegExp(`\\b${either}\\b`).test(text), path);
    }
    assert.ok(read("docs/problem-statement.md").includes(`Of ${pairs} possible pairs`));
    const line = read("sites/fallback/index.html").match(/id="shared-count">([^<]+)</)?.[1] ?? "";
    for (const number of [suppliers.length, pairs, sameHost]) assert.match(line, new RegExp(`\\b${number}\\b`));
    for (const { name } of [...suppliers, ...left_out]) assert.ok(!line.includes(name), name);
  });
});
