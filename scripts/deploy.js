// Puts the model proxy and the six sites online, on the hosts in sites/hosts.json.
//   npx wrangler login                      once, in your own browser
//   node scripts/deploy.js --create         once, makes the six empty projects
//   node scripts/deploy.js --dry-run        shows the commands and changes nothing
//   node scripts/deploy.js                  deploys everything
//   node scripts/deploy.js --trial          for the live trial: no limit for each visitor
//   node scripts/deploy.js --trial --swap   the same, with the second model first

import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./build.js";
import { liveHosts, SITES } from "./hosts.js";
import { MODELS } from "./local-proxy.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const WRANGLER = join(ROOT, "node_modules/wrangler/bin/wrangler.js");
const PROXY_NAME = "fallback-models";

/** The Wrangler commands, in order. The proxy comes first, because the sites point at it. */
export function deployCommands({ hosts, out, model = MODELS.default, standIn = MODELS.standIn, callsPerVisitor = 48 }) {
  if (!hosts.proxy.startsWith(`${PROXY_NAME}.`)) throw new Error(`The proxy's host must start with ${PROXY_NAME}.`);
  const settings = {
    ALLOWED_ORIGINS: SITES.map((site) => `https://${hosts[site]}`).join(","),
    MODEL: model,
    STAND_IN: standIn,
    CALLS_PER_VISITOR: String(callsPerVisitor),
  };
  const proxy = ["deploy", "--config", join(ROOT, "proxy/wrangler.jsonc")];
  for (const [name, value] of Object.entries(settings)) proxy.push("--var", `${name}:${value}`);

  const sites = SITES.map((site) => {
    const project = hosts[site].replace(/\.pages\.dev$/, "");
    if (project === hosts[site] || project.includes(".")) throw new Error(`${hosts[site]} isn't a pages.dev host`);
    return ["pages", "deploy", join(out, site), "--project-name", project, "--branch", "main", "--commit-dirty=true"];
  });
  return [proxy, ...sites];
}

/**
 * Cloudflare may add letters to a name that is taken, so a project must exist before its host is known.
 * Without --force, Wrangler can publish this whole folder instead of making an empty project.
 */
export function createCommands(hosts) {
  return SITES.map((site) => {
    const project = hosts[site].replace(/\.pages\.dev$/, "");
    return ["pages", "project", "create", project, "--production-branch", "main", "--force"];
  });
}

function wrangler(args) {
  const env = { ...process.env, WRANGLER_SEND_METRICS: "false" };
  return spawnSync(process.execPath, [WRANGLER, ...args], { cwd: ROOT, env, stdio: "inherit" }).status === 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const flags = new Set(process.argv.slice(2));
  const hosts = liveHosts();
  const out = join(ROOT, "dist");
  const [model, standIn] = flags.has("--swap") ? [MODELS.standIn, MODELS.default] : [MODELS.default, MODELS.standIn];
  const callsPerVisitor = flags.has("--trial") ? 1000 : 48;
  const commands = flags.has("--create")
    ? createCommands(hosts)
    : deployCommands({ hosts, out, model, standIn, callsPerVisitor });
  if (flags.has("--dry-run")) {
    for (const args of commands) console.log(`wrangler ${args.join(" ")}`);
  } else {
    if (!flags.has("--create")) build({ out, hosts, model });
    for (const args of commands) {
      if (!wrangler(args)) throw new Error(`Stopped: wrangler ${args.slice(0, 3).join(" ")} failed`);
    }
  }
}
