// Puts the model proxy and the six sites online, on the hosts in sites/hosts.json.
//   npx wrangler login                      once, in your own browser
//   node scripts/deploy.js --create         once, makes the six empty projects
//   node scripts/deploy.js --dry-run        shows the commands and changes nothing
//   node scripts/deploy.js                  deploys everything
//   node scripts/deploy.js --trial          for the live trial: no limit for each visitor
//
// The two other companies need their keys once, and are off without them:
//   npx wrangler secret put VAAYA_API_KEY --config proxy/wrangler.jsonc
//   npx wrangler secret put GROQ_API_KEY --config proxy/wrangler.jsonc
// "secret delete" switches one off again at once.

import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./build.js";
import { liveHosts, SITES } from "./hosts.js";
import { MODELS, UNITS_PER_VISITOR } from "./local-proxy.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const WRANGLER = join(ROOT, "node_modules/wrangler/bin/wrangler.js");
const PROXY_NAME = "fallback-models";
const OPTIONS = ["--create", "--dry-run", "--trial"];

/** The Wrangler commands, in order. The proxy comes first, because the sites point at it. */
export function deployCommands({ hosts, out, unitsPerVisitor = UNITS_PER_VISITOR }) {
  if (!hosts.proxy.startsWith(`${PROXY_NAME}.`)) throw new Error(`The proxy's host must start with ${PROXY_NAME}.`);
  const settings = {
    ALLOWED_ORIGINS: SITES.map((site) => `https://${hosts[site]}`).join(","),
    MODEL: MODELS.default,
    UNITS_PER_VISITOR: String(unitsPerVisitor),
  };
  const proxy = ["deploy", "--config", join(ROOT, "proxy/wrangler.jsonc")];
  for (const [name, value] of Object.entries(settings)) proxy.push("--var", `${name}:${value}`);

  const sites = SITES.map((site) => {
    const project = projectOf(hosts[site]);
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
    const project = projectOf(hosts[site]);
    return ["pages", "project", "create", project, "--production-branch", "main", "--force"];
  });
}

/**
 * Stops a copy of this project from being deployed with somebody else's names. The proxy would go online
 * first, and serve sites that its owner doesn't have.
 * @param {string[]} onAccount The projects on the account that Wrangler is signed in to.
 */
export function checkAccount(hosts, onAccount) {
  const missing = SITES.map((site) => projectOf(hosts[site])).filter((project) => !onAccount.includes(project));
  if (missing.length === 0) return;
  throw new Error(
    `Your Cloudflare account has no project named ${missing.join(", ")}. ` +
      "Put your own names in sites/hosts.json, then run: npm run deploy -- --create",
  );
}

/** Refuses an option it does not know. Ignoring "--help" or a misspelled "--dry-run" would deploy for real. */
export function readOptions(args) {
  const unknown = args.filter((arg) => !OPTIONS.includes(arg));
  if (unknown.length > 0) {
    throw new Error(`Unknown option ${unknown.join(", ")}. Nothing was deployed. Choose from ${OPTIONS.join(", ")}`);
  }
  return new Set(args);
}

const projectOf = (host) => host.replace(/\.pages\.dev$/, "");

function projectsOnAccount() {
  const env = { ...process.env, WRANGLER_SEND_METRICS: "false" };
  const args = [WRANGLER, "pages", "project", "list", "--json"];
  const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd: ROOT, env, encoding: "utf8" });
  if (status !== 0) throw new Error(`Can't list your Cloudflare projects. Sign in with: npx wrangler login\n${stderr}`);
  return JSON.parse(stdout).map((project) => project["Project Name"]);
}

function wrangler(args) {
  const env = { ...process.env, WRANGLER_SEND_METRICS: "false" };
  return spawnSync(process.execPath, [WRANGLER, ...args], { cwd: ROOT, env, stdio: "inherit" }).status === 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const flags = readOptions(process.argv.slice(2));
  const hosts = liveHosts();
  const out = join(ROOT, "dist");
  const unitsPerVisitor = flags.has("--trial") ? 10_000 : UNITS_PER_VISITOR;
  const commands = flags.has("--create") ? createCommands(hosts) : deployCommands({ hosts, out, unitsPerVisitor });
  if (flags.has("--dry-run")) {
    for (const args of commands) console.log(`wrangler ${args.join(" ")}`);
  } else {
    if (!flags.has("--create")) {
      checkAccount(hosts, projectsOnAccount());
      build({ out, hosts });
    }
    for (const args of commands) {
      if (!wrangler(args)) throw new Error(`Stopped: wrangler ${args.slice(0, 3).join(" ")} failed`);
    }
  }
}
