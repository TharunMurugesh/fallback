// Builds the six sites. Each folder in the output is one site, ready to serve or deploy.
//   node scripts/build.js             for the local server
//   node scripts/build.js live        for the real hosts in sites/hosts.json

import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { COMPANIES, fillHosts, liveHosts, localHosts, NAMES } from "./hosts.js";

export const DEFAULT_PORT = 4173;
const ROOT = fileURLToPath(new URL("../", import.meta.url));

/**
 * @param {{ out: string, hosts: Record<string, string>, localHosts?: string[] }} options
 *   `localHosts` are the hosts that may use http. Leave it out for the live sites.
 */
export function build({ out, hosts, localHosts = [] }) {
  rmSync(out, { recursive: true, force: true });
  for (const site of COMPANIES) buildCompany(site, join(out, site), hosts);
  buildFallback(join(out, "fallback"), hosts, localHosts);
  checkNothingLeft(out);
}

/** A company site is the kit, unchanged, plus the company's own files. */
function buildCompany(site, folder, hosts) {
  copy("kit", folder);
  copy("vendor/runtime", join(folder, "runtime"));
  copy(`sites/${site}`, folder);

  const facts = JSON.parse(fillHosts(readFileSync(join(folder, "facts.json"), "utf8"), hosts));
  writeJson(join(folder, "facts.json"), facts);
  const page = join(folder, "index.html");
  writeFileSync(page, fillHosts(readFileSync(page, "utf8"), { brand: NAMES[site] }));

  const networks = [{ name: `${site.replaceAll("-", "_")}_assistant` }];
  const actions = { version: 1, agentTools: ["answer_drill"] };
  writeJson(join(folder, "agent-manifest.json"), {
    brand: NAMES[site],
    networks,
    actions: { ...actions, bridge: "./bridge/action-bridge.html" },
  });
  writeJson(join(folder, "bridge/agent-manifest.json"), {
    networks,
    actions: { ...actions, module: "./bridge-actions.js" },
  });
}

function buildFallback(folder, hosts, localHosts) {
  copy("sites/fallback", folder);
  copy("format", join(folder, "format"));
  copy("vendor/runtime", join(folder, "runtime"));
  copy("vendor/json-schema", join(folder, "vendor/json-schema"));

  const company = (site) => ({ host: hosts[site], name: NAMES[site] });
  writeFileSync(
    join(folder, "companies.js"),
    `// Written by scripts/build.js from sites/hosts.json.\n` +
      `export const COMPANIES = ${JSON.stringify(COMPANIES.map(company), null, 2)};\n` +
      `export const CLOUD_X = ${JSON.stringify(company("cloud-x"))};\n`,
  );
  if (localHosts.length > 0) {
    const code = `// Written by scripts/build.js for a local build.\nexport const LOCAL_HOSTS = ${JSON.stringify(localHosts)};\n`;
    writeFileSync(join(folder, "core/local-hosts.js"), code);
  }
}

/** A host that wasn't filled in would only show up as a wrong verdict, so stop the build instead. */
function checkNothingLeft(out) {
  const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  for (const { parentPath, name } of files) {
    const path = join(parentPath, name);
    const isOurs = !/[\\/]runtime[\\/]|[\\/]vendor[\\/]/.test(path);
    if (isOurs && /\{\{[\w-]*\}\}/.test(readFileSync(path, "utf8")))
      throw new Error(`${path} still has a {{name}} in it`);
  }
}

function copy(from, to) {
  mkdirSync(to, { recursive: true });
  cpSync(join(ROOT, from), to, { recursive: true });
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = join(ROOT, "dist");
  if (process.argv[2] === "live") {
    build({ out, hosts: liveHosts() });
  } else {
    const hosts = localHosts(DEFAULT_PORT);
    build({ out, hosts, localHosts: Object.values(hosts).filter((host) => host.includes(".localhost")) });
  }
  console.log(`Built the six sites in ${out}`);
}
