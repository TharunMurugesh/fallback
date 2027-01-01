import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, firefox } from "playwright";
import { build, buildSupplier } from "../../scripts/build.js";
import { localHosts, SITES } from "../../scripts/hosts.js";
import { localProxy, MODELS } from "../../scripts/local-proxy.js";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { createSiteServer } from "../../scripts/serve.js";

/** @param {{ handlers?: Record<string, import("node:http").RequestListener>, copies?: Record<string, (folder: string, host: (site: string) => string) => void>, changes?: Record<string, (folder: string, host: (site: string) => string) => void>, ai?: object, unitsPerVisitor?: number, keys?: Record<string, string>, timeToStart?: number, fetch?: typeof globalThis.fetch }} [extra] */
export async function startSites({
  handlers = {},
  copies = {},
  changes = {},
  ai = scriptedModel(),
  unitsPerVisitor,
  keys,
  timeToStart,
  fetch,
} = {}) {
  const root = mkdtempSync(join(tmpdir(), "fallback-"));
  const requests = [];
  const proxy = localProxy({
    ai,
    unitsPerVisitor,
    keys,
    timeToStart,
    fetch,
    origins: () => SITES.map((site) => `http://${host(site)}`),
  });
  const server = createSiteServer({ root, handlers: { proxy, ...handlers } });
  server.prependListener("request", (request) => {
    requests.push({ host: request.headers.host, path: request.url, headers: request.headers });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  const { port } = server.address();
  const hosts = localHosts(port);
  const host = (site) => hosts[site] ?? `${site}.localhost:${port}`;
  const names = [
    ...Object.keys(hosts).filter((site) => site !== "cloud-x"),
    ...Object.keys(handlers),
    ...Object.keys(copies),
  ];
  try {
    build({ out: root, hosts, localHosts: names.map(host) });
  } catch (error) {
    server.close();
    throw error;
  }
  for (const [site, change] of Object.entries(copies)) {
    cpSync(join(root, "telecom-t"), join(root, site), { recursive: true });
    change(join(root, site), host);
  }

  for (const [site, change] of Object.entries(changes)) change(join(root, site), host);

  return {
    host,
    port,
    root,
    requests,
    url: (site) => `http://${host(site)}`,
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      rmSync(root, { recursive: true, force: true });
    },
  };
}

export const fromTheKit = (brand, factsFor) => (folder, host) => {
  rmSync(folder, { recursive: true });
  buildSupplier(folder, { id: "their-own", brand, facts: factsFor(host), model: MODELS.default });
};

export function editFile(path, change) {
  writeFileSync(path, change(readFileSync(path, "utf8")));
}

export function editJson(path, change) {
  editFile(path, (text) => JSON.stringify(change(JSON.parse(text)) ?? {}));
}

export async function launchBrowser(name = process.env.BROWSER ?? "chromium") {
  const browser = await (name === "firefox"
    ? firefox.launch()
    : chromium.launch(name === "chrome" ? { channel: "chrome" } : {}));
  const newContext = browser.newContext.bind(browser);
  browser.newContext = (options) => newContext({ reducedMotion: "reduce", ...options });
  return browser;
}
