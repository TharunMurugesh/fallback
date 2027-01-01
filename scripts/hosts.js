import { readFileSync } from "node:fs";

export const COMPANIES = ["main-supplier", "backup-one", "backup-two", "telecom-t", "telecom-u"];
export const SITES = [...COMPANIES, "fallback"];

const listed = JSON.parse(readFileSync(new URL("../sites/hosts.json", import.meta.url), "utf8"));

export const NAMES = listed.names;

export function localHosts(port) {
  const hosts = Object.fromEntries([...SITES, "proxy"].map((site) => [site, `${site}.localhost:${port}`]));
  return { ...hosts, "cloud-x": listed.live["cloud-x"] };
}

export function liveHosts() {
  const missing = Object.keys(listed.live).filter((site) => !listed.live[site]);
  if (missing.length > 0) throw new Error(`sites/hosts.json has no live host for: ${missing.join(", ")}`);
  return listed.live;
}

export function fillHosts(text, hosts) {
  return text.replace(/\{\{([^{}]*)\}\}/g, (placeholder, name) => {
    if (!Object.hasOwn(hosts, name)) throw new Error(`No host for ${placeholder}`);
    return hosts[name];
  });
}
