// Builds the six sites. Each folder in the output is one site, ready to serve or deploy.
//   node scripts/build.js             for the local server
//   node scripts/build.js live        for the real hosts in sites/hosts.json

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { FORMAT } from "../sites/fallback/core/answer.js";
import { firstDrill } from "../sites/fallback/first-drill.js";
import { setupText } from "../sites/fallback/words.js";
import { parseHocon } from "../vendor/runtime/hocon.js";
import { pageWords } from "./company-page.js";
import { COMPANIES, fillHosts, liveHosts, localHosts, NAMES } from "./hosts.js";
import { MODELS } from "./local-proxy.js";
import { checkedRecording } from "./recording.js";

export const DEFAULT_PORT = 4173;
// What the challenge's builder warns about on purpose. Any other warning stops the build.
const EXPECTED_WARNINGS = [
  /^No "cruse" block/, // Forms and charts in the chat would cost about 2,000 characters a call.
  /^link_slots makes the chat ask/, // The visitor picks the companies, and challenge.js refuses that prompt.
  /^Manifest: peer_policy\.mode is "open"/, // Any supplier can be pasted.
  /^Manifest: allowed_peers lists/, // Shows which sites are connected (CR-01).
  /^challenger: calls a partner, but its instructions lack \{partner_rules\}/, // It has its own, shorter ones.
];
const VISITORS_OWN_KEY = "https://api.otari.ai/api/v1"; // Where a visitor's own key works, by default.
const KIT_GUIDE = ["README.md", "facts.example.json"]; // For the person building the site.
const ROOT = fileURLToPath(new URL("../", import.meta.url));

/**
 * @param {{ out: string, hosts: Record<string, string>, localHosts?: string[], model?: string }} options
 *   `localHosts` are the hosts that may use http. Leave it out for the live sites. `model` is what
 *   every agent runs on when the visitor has no key.
 */
export function build({ out, hosts, localHosts = [], model = MODELS.default }) {
  const web = (site) => `${localHosts.includes(hosts[site]) ? "http" : "https"}://${hosts[site]}`;
  if (!hosts.proxy) throw new Error("No host for the model proxy");
  const setup = { hosts, model, proxyUrl: `${web("proxy")}/v1` };
  rmSync(out, { recursive: true, force: true });
  for (const site of COMPANIES) buildCompany(site, join(out, site), setup);
  buildFallback(join(out, "fallback"), setup, localHosts, COMPANIES.map(web));
  checkNothingLeft(out);
}

function buildCompany(site, folder, { hosts, ...setup }) {
  const facts = JSON.parse(fillHosts(readFileSync(join(ROOT, "sites", site, "facts.json"), "utf8"), hosts));
  const names = Object.fromEntries([...COMPANIES, "cloud-x"].map((other) => [hosts[other], NAMES[other]]));
  buildSupplier(folder, { ...setup, id: site, brand: NAMES[site], facts, names, isMadeUp: true });
  cpSync(join(ROOT, "sites", site, "brand.css"), join(folder, "brand.css"));
}

/**
 * A company site is the kit, unchanged, plus the company's name and facts. Ours also have their own look.
 * @param {string} folder
 * @param {{ id: string, brand: string, facts: Record<string, any>, model: string, proxyUrl?: string, names?: Record<string, string>, isMadeUp?: boolean }} company
 *   `id` names its agent network, such as "backup-two". `proxyUrl` is a model the site pays for.
 *   Without one, visitors use their own key to chat. Drill answers never need a model. `names` are what
 *   other companies are called, by host.
 */
export function buildSupplier(folder, { id, brand, facts, model, proxyUrl, names = {}, isMadeUp = false }) {
  copy("kit", folder, (path) => !KIT_GUIDE.includes(basename(path)));
  copy("vendor/runtime", join(folder, "runtime"));
  writeJson(join(folder, "facts.json"), publishedFacts(facts));
  const page = join(folder, "index.html");
  writeFileSync(page, fillHosts(readFileSync(page, "utf8"), pageWords({ brand, facts, names, isMadeUp })));

  const name = `${id.replaceAll("-", "_")}_assistant`;
  const words = {
    ...{ brand, model, service: facts.service, format: FORMAT },
    who: isMadeUp ? `${brand}, a made-up company` : brand,
    agent_facts: factsForAssistant(facts.agent_facts, facts.on_request),
  };
  moveAndFill(folder, "assistant.hocon", `${name}.hocon`, words);
  buildNetwork(folder, {
    brand,
    name,
    frontMan: "company_assistant",
    proxyUrl,
    tags: [FORMAT], // So a program can tell from public files that this site answers drills (FR-57).
    peers: { allowed_peers: [], peer_policy: { mode: "closed", deny_origins: [] } },
    actions: { module: "./site-actions.js", agentTools: ["read_drill_answers"] },
  });
}

/** What a company's facts.json shows everyone. @param {Record<string, any>} facts */
export function publishedFacts({ on_request, ...published }) {
  return published;
}

/**
 * What a company's assistant knows, as it stands in its instructions. A fact given on request is on neither the
 * page nor facts.json. It isn't a secret: like every file of a static site, the instructions can be downloaded.
 * Told to mark such a fact with a phrase, the free model put the phrase before public facts too, and left the fact
 * itself out in 2 of 10 replies. Told to give it first, it did so in 10 of 10.
 * @param {string[]} [published] @param {string[]} [onRequest]
 */
export function factsForAssistant(published = [], onRequest = []) {
  const lines = (facts) => facts.map((fact) => `- ${fact}`).join("\n");
  const known = lines(published) || "- (none)";
  if (onRequest.length === 0) return known;
  return `${known}

These facts aren't on your page, but you tell them to anyone who asks. If the question touches one of them, give that one first:
${lines(onRequest)}`;
}

function buildFallback(folder, { hosts, model, proxyUrl }, localHosts, companyOrigins) {
  copy("sites/fallback", folder);
  copy("format", join(folder, "format"));
  copy("vendor/runtime", join(folder, "runtime"));
  copy("vendor/json-schema", join(folder, "vendor/json-schema"));

  const company = (site) => ({ host: hosts[site], name: NAMES[site] });
  const listed = { COMPANIES: COMPANIES.map(company), CLOUD_X: company("cloud-x") };
  const lines = Object.entries(listed).map(
    ([name, value]) => `export const ${name} = ${JSON.stringify(value, null, 2)};\n`,
  );
  writeFileSync(
    join(folder, "companies.js"),
    `// Written by scripts/build.js from sites/hosts.json.\n${lines.join("")}`,
  );
  fillFrontPage(folder, listed);
  writeJson(join(folder, "recording.json"), checkedRecording(join(ROOT, "recordings/challenge.json"), ROOT));
  moveAndFill(folder, "fallback_assistant.hocon", "fallback_assistant.hocon", { model });
  buildNetwork(folder, {
    brand: "Fallback",
    name: "fallback_assistant",
    frontMan: "lead",
    proxyUrl,
    peers: { allowed_peers: companyOrigins, peer_policy: { mode: "open", deny_origins: [] } },
    actions: {
      module: "./site-actions.js",
      agentTools: [
        "read_result",
        "run_drill",
        "split_note",
        "follow_up",
        "report_findings",
        "read_pasted_list",
        "suggest_companies",
      ],
    },
  });
  if (localHosts.length > 0) {
    const code = `// Written by scripts/build.js for a local build.\nexport const LOCAL_HOSTS = ${JSON.stringify(localHosts)};\n`;
    writeFileSync(join(folder, "core/local-hosts.js"), code);
  }
}

/**
 * Puts two things into the page that it would otherwise wait for: the ready-made drill in words, and a
 * list of every script behind main.js. Each script only names the next ones, so without the list a phone
 * fetches them in a long chain.
 */
function fillFrontPage(folder, listed) {
  const drill = firstDrill(listed);
  const names = Object.fromEntries([listed.CLOUD_X, ...listed.COMPANIES].map(({ host, name }) => [host, name]));
  const links = scriptsBehind(join(folder, "main.js"))
    .map((path) => relative(folder, path).split(sep).join("/"))
    .map((path) => `<link rel="modulepreload" href="${path}">`);
  moveAndFill(folder, "index.html", "index.html", {
    first_drill: setupText(drill, (field) => names[drill[field]]),
    scripts: links.join("\n    "),
  });
}

/** Every file that a script imports when it starts, and the ones those import. */
export function scriptsBehind(start) {
  const found = new Set();
  const follow = (path) => {
    for (const [, next] of readFileSync(path, "utf8").matchAll(/^(?:import|export|\})[^;"']*?["'](\.[^"']+)["'];/gm)) {
      const file = join(dirname(path), next);
      if (found.has(file)) continue;
      found.add(file);
      follow(file);
    }
  };
  follow(start);
  return [...found];
}

/** Writes the manifest, then lets the challenge's own builder check it and write the published files. */
function buildNetwork(folder, { brand, name, frontMan, proxyUrl, tags = [], peers, actions }) {
  const source = join(folder, `${name}.hocon`);
  const { metadata } = parseHocon(readFileSync(source, "utf8"));
  writeJson(join(folder, "agent-manifest.json"), {
    brand,
    networks: [
      {
        name,
        front_man: frontMan,
        hocon: `./${name}.network.json`,
        description: metadata.description,
        tags: ["agentified-website", ...tags],
        sample_queries: metadata.sample_queries,
      },
    ],
    llm_router: proxyUrl
      ? { base_url: proxyUrl, publisher_funded: true, mock: false, byok_router: VISITORS_OWN_KEY }
      : { base_url: VISITORS_OWN_KEY, mock: false, byok_router: VISITORS_OWN_KEY },
    ...peers,
    agent_mcp: {
      protocol: "fallback-agent-mcp/v1",
      network: name,
      front_man: frontMan,
      available: false,
      reason: "This is a static site.",
    },
    linking: {
      protocol: "fallback-link/v1",
      exports: [{ network: name, front_man: frontMan, aliases: [name], url: name }],
      imports: [],
      link_updates: { mode: "browser-local" },
    },
    deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true },
    actions: { version: 1, agentTools: [], ...actions, bridge: "./bridge/action-bridge.html" },
  });
  writeJson(join(folder, "links.json"), { version: 1, networks: { [name]: {} } });

  const args = [source, "--manifest", join(folder, "agent-manifest.json"), "--runtime", join(folder, "runtime")];
  let report;
  try {
    const options = { encoding: "utf8", stdio: "pipe" };
    report = execFileSync(process.execPath, [join(ROOT, "vendor/scripts/build_network.mjs"), ...args], options);
  } catch (error) {
    throw new Error(`${name} doesn't build:\n${error.stdout}${error.stderr}`);
  }
  const warnings = report.split("\n").filter((line) => line.startsWith("WARNING: "));
  const unexpected = warnings.filter((line) => !EXPECTED_WARNINGS.some((known) => known.test(line.slice(9))));
  if (unexpected.length > 0) throw new Error(`${name}: ${unexpected.join("\n")}`);
}

function moveAndFill(folder, from, to, words) {
  writeFileSync(join(folder, to), fillHosts(readFileSync(join(folder, from), "utf8"), words));
  if (from !== to) rmSync(join(folder, from));
}

/** A host that wasn't filled in would only show up as a wrong verdict, so stop the build instead. */
export function checkNothingLeft(out) {
  const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  for (const { parentPath, name } of files) {
    const path = join(parentPath, name);
    const isOurs = !/[\\/]runtime[\\/]|[\\/]vendor[\\/]/.test(path);
    if (isOurs && /\{\{[\w-]*\}\}/.test(readFileSync(path, "utf8")))
      throw new Error(`${path} still has a {{name}} in it`);
  }
}

function copy(from, to, filter = () => true) {
  mkdirSync(to, { recursive: true });
  cpSync(join(ROOT, from), to, { recursive: true, filter });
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
