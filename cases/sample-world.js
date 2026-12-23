// The made-up companies of the demo, from the same facts their sites publish.

import { readFileSync } from "node:fs";
import { COMPANIES, fillHosts, NAMES } from "../scripts/hosts.js";

const HOSTS = Object.fromEntries(Object.keys(NAMES).map((site) => [site, `${site}.example`]));
const company = (site) => ({ host: HOSTS[site], name: NAMES[site] });

export const CLOUD_X = company("cloud-x"); // Only a name that can fail. It has no site.
export const TELECOM_T = company("telecom-t");
export const TELECOM_U = company("telecom-u");
export const MAIN = HOSTS["main-supplier"];
export const FIRST_BACKUP = HOSTS["backup-one"];
export const SECOND_BACKUP = HOSTS["backup-two"];

export const FACTS = Object.fromEntries(COMPANIES.map((site) => [HOSTS[site], readFacts(site)]));

function readFacts(site) {
  const text = readFileSync(new URL(`../sites/${site}/facts.json`, import.meta.url), "utf8");
  return JSON.parse(fillHosts(text, HOSTS));
}
