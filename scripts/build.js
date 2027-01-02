import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { FORMAT } from "../sites/fallback/core/answer.js";
import { firstDrill } from "../sites/fallback/first-drill.js";
import { setupText } from "../sites/fallback/words.js";
import { parseHocon } from "../vendor/runtime/hocon.js";
import { pageWords } from "./company-page.js";
import { companyGuide, evidenceWords, frontPageWords, guideForPrograms, robotsText, siteMap } from "./evidence.js";
import { COMPANIES, fillHosts, liveHosts, localHosts, NAMES } from "./hosts.js";
import { MODELS } from "./local-proxy.js";
import { checkedRecording } from "./recording.js";

export const DEFAULT_PORT = 4173;
const EXPECTED_WARNINGS = [
  /^No "cruse" block/,
  /^link_slots makes the chat ask/,
  /^Manifest: peer_policy\.mode is "open"/,
  /^Manifest: allowed_peers lists/,
  /^challenger: calls a partner, but its instructions lack \{partner_rules\}/,
];
const VISITORS_OWN_KEY = "https://api.otari.ai/api/v1";
const KIT_GUIDE = ["README.md", "facts.example.json"];
const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** @param {{ out: string, hosts: Record<string, string>, localHosts?: string[], model?: string }} options */
export function build({ out, hosts, localHosts = [], model = MODELS.default }) {
  const web = (site) => `${localHosts.includes(hosts[site]) ? "http" : "https"}://${hosts[site]}`;
  if (!hosts.proxy) throw new Error("No host for the model proxy");
  const setup = { hosts, model, proxyUrl: `${web("proxy")}/v1` };
  rmSync(out, { recursive: true, force: true });
  const urls = Object.fromEntries([...COMPANIES, "fallback"].map((site) => [site, web(site)]));
  for (const site of COMPANIES) buildCompany(site, join(out, site), setup, urls);
  buildFallback(join(out, "fallback"), setup, localHosts, urls);
  checkNothingLeft(out);
}

function buildCompany(site, folder, { hosts, ...setup }, urls) {
  const facts = JSON.parse(fillHosts(readFileSync(join(ROOT, "sites", site, "facts.json"), "utf8"), hosts));
  const names = Object.fromEntries([...COMPANIES, "cloud-x"].map((other) => [hosts[other], NAMES[other]]));
  const look = join(ROOT, "sites", site, "brand.css");
  const theme = readFileSync(look, "utf8").includes('[data-theme="dark"]') ? "dark" : "light";
  buildSupplier(folder, { ...setup, id: site, brand: NAMES[site], facts, names, isMadeUp: true, theme });
  cpSync(look, join(folder, "brand.css"));
  writeFileSync(join(folder, "robots.txt"), robotsText(urls[site]));
  writeFileSync(
    join(folder, "llms.txt"),
    companyGuide(NAMES[site], facts, { own: urls[site], fallback: urls.fallback }),
  );
}

/**
 * @param {string} folder
 * @param {{ id: string, brand: string, facts: Record<string, any>, model: string, proxyUrl?: string, names?: Record<string, string>, isMadeUp?: boolean, theme?: "light" | "dark" }} company
 */
export function buildSupplier(
  folder,
  { id, brand, facts, model, proxyUrl, names = {}, isMadeUp = false, theme = "light" },
) {
  copy("kit", folder, (path) => !KIT_GUIDE.includes(basename(path)));
  copy("vendor/runtime", join(folder, "runtime"));
  copy("sites/fallback/tm-ui", join(folder, "tm-ui"), (path) => !path.endsWith(".js"));
  writeJson(join(folder, "facts.json"), publishedFacts(facts));
  moveAndFill(folder, "index.html", "index.html", { ...pageWords({ brand, facts, names, isMadeUp }), theme });
  moveAndFill(folder, "404.html", "404.html", { theme });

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
    tags: [FORMAT],
    peers: { allowed_peers: [], peer_policy: { mode: "closed", deny_origins: [] } },
    actions: { module: "./site-actions.js", agentTools: ["read_drill_answers"] },
  });
}

/** @param {Record<string, any>} facts */
export function publishedFacts({ on_request, ...published }) {
  return published;
}

/**
 * @param {string[]} [published]
 * @param {string[]} [onRequest]
 */
export function factsForAssistant(published = [], onRequest = []) {
  const lines = (facts) => facts.map((fact) => `- ${fact}`).join("\n");
  const known = lines(published) || "- (none)";
  if (onRequest.length === 0) return known;
  return `${known}

These facts aren't on your page, but you tell them to anyone who asks. If the question touches one of them, give that one first:
${lines(onRequest)}`;
}

function buildFallback(folder, { hosts, model, proxyUrl }, localHosts, urls) {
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
  fillFrontPage(folder, listed, urls.fallback);
  moveAndFill(folder, "evidence/index.html", "evidence/index.html", evidenceWords(urls));
  writeFileSync(join(folder, "robots.txt"), robotsText(urls.fallback, true));
  writeFileSync(join(folder, "sitemap.xml"), siteMap(urls.fallback));
  writeFileSync(join(folder, "llms.txt"), guideForPrograms(urls));
  writeJson(join(folder, "recording.json"), checkedRecording(join(ROOT, "recordings/challenge.json"), ROOT));
  moveAndFill(folder, "fallback_assistant.hocon", "fallback_assistant.hocon", { model });
  buildNetwork(folder, {
    brand: "Fallback",
    name: "fallback_assistant",
    frontMan: "lead",
    proxyUrl,
    peers: { allowed_peers: COMPANIES.map((site) => urls[site]), peer_policy: { mode: "open", deny_origins: [] } },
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

function fillFrontPage(folder, listed, url) {
  const drill = firstDrill(listed);
  const names = Object.fromEntries([listed.CLOUD_X, ...listed.COMPANIES].map(({ host, name }) => [host, name]));
  const links = scriptsBehind(join(folder, "main.js"))
    .map((path) => relative(folder, path).split(sep).join("/"))
    .map((path) => `<link rel="modulepreload" href="${path}">`);
  moveAndFill(folder, "index.html", "index.html", {
    first_drill: setupText(drill, (field) => names[drill[field]]),
    scripts: links.join("\n    "),
    site_url: url,
    ...frontPageWords(),
  });
}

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
