// @ts-check
// How often two suppliers that could be each other's backup name the same host on their own public lists.
// The lists are in shared-hosts.json, each with its address, its date and what it says. No model and no network here.
//
//   node trials/shared-hosts.js

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** @typedef {{ name: string, list: string, dated: string | null, hosts: string[], suppliers_it_uses?: string[], says: string }} Supplier */

/** @returns {{ read_on: string, suppliers: Supplier[], left_out: { name: string, why: string }[] }} */
export const readLists = () => JSON.parse(readFileSync(new URL("./shared-hosts.json", import.meta.url), "utf8"));

/** @param {Supplier[]} suppliers */
export function countPairs(suppliers) {
  const pairs = suppliers.flatMap((one, at) => suppliers.slice(at + 1).map((other) => ({ one, other })));
  const shared = ({ one, other }) => one.hosts.filter((host) => other.hosts.includes(host));
  const isOneOnTheOther = ({ one, other }) =>
    Boolean(one.suppliers_it_uses?.includes(other.name) || other.suppliers_it_uses?.includes(one.name));
  /** @type {Record<string, number>} */
  const suppliersOf = {};
  for (const host of suppliers.flatMap(({ hosts }) => hosts)) suppliersOf[host] = (suppliersOf[host] ?? 0) + 1;
  return {
    suppliers: suppliers.length,
    pairs: pairs.length,
    sameHost: pairs.filter((pair) => shared(pair).length > 0).length,
    /** One of the two carries messages through the other. */
    oneUsesTheOther: pairs.filter(isOneOnTheOther).length,
    either: pairs.filter((pair) => shared(pair).length > 0 || isOneOnTheOther(pair)).length,
    suppliersOf,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(countPairs(readLists().suppliers));
