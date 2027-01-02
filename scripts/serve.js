import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build, DEFAULT_PORT } from "./build.js";
import { headersFor, parseHeaders } from "./headers.js";
import { localHosts, SITES } from "./hosts.js";
import { localProxy } from "./local-proxy.js";
import { scriptedModel } from "./scripted-model.js";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".woff2": "font/woff2",
};

/** @param {{ root: string, handlers?: Record<string, import("node:http").RequestListener> }} options */
export function createSiteServer({ root, handlers = {} }) {
  return createServer((request, response) => {
    const site = (request.headers.host ?? "").replace(/\.localhost(:\d+)?$/, "");
    if (Object.hasOwn(handlers, site)) return handlers[site](request, response);

    const folder = resolve(root, site);
    const isASite = /^[a-z][a-z-]*$/.test(site) && existsSync(folder);
    if (!isASite) return response.writeHead(404).end("No such site");
    if (request.method !== "GET" && request.method !== "HEAD") return response.writeHead(405).end();
    const { pathname } = new URL(request.url, "http://site");
    const moved = newAddress(folder, pathname);
    if (moved) return response.writeHead(302, { location: moved }).end();
    const canUnzip = /\bgzip\b/.test(request.headers["accept-encoding"] ?? "");
    sendFile(folder, pathname, response, canUnzip);
  });
}

function newAddress(folder, path) {
  const file = join(folder, "_redirects");
  if (!existsSync(file)) return undefined;
  const rules = readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.split(" "));
  return rules.find(([from]) => from === path)?.[1];
}

function sendFile(folder, path, response, canUnzip) {
  const file = findFile(folder, path);
  const rules = parseHeaders(readFileSync(join(folder, "_headers"), "utf8"));
  const headers = headersFor(rules, path);
  const policy = headers["content-security-policy"]?.replaceAll("https:", "https: http:");
  const found = file ?? join(folder, "404.html");
  const type = TYPES[extname(found)] ?? "application/octet-stream";
  const isZipped = canUnzip && /text|json|svg/.test(type);
  response.writeHead(file ? 200 : 404, {
    ...headers,
    ...(isZipped && { "content-encoding": "gzip", vary: "accept-encoding" }),
    ...(policy && { "content-security-policy": policy }),
    "content-type": type,
    "cache-control": "no-store",
  });
  const body = readFileSync(found);
  response.end(isZipped ? gzipSync(body) : body);
}

function findFile(folder, path) {
  let name;
  try {
    name = decodeURIComponent(path);
  } catch {
    return null;
  }
  if (name.includes("\0")) return null;
  const file = resolve(folder, `.${name.endsWith("/") ? `${name}index.html` : name}`);
  const isPublic = file.startsWith(folder + sep) && !["_headers", "_redirects"].includes(relative(folder, file));
  return isPublic && existsSync(file) && statSync(file).isFile() ? file : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../dist/", import.meta.url));
  const hosts = localHosts(DEFAULT_PORT);
  build({ out: root, hosts, localHosts: Object.values(hosts).filter((host) => host.includes(".localhost")) });
  const origins = SITES.map((site) => `http://${hosts[site]}`);
  const proxy = localProxy({ ai: scriptedModel(), origins: () => origins });
  createSiteServer({ root, handlers: { proxy } }).listen(DEFAULT_PORT, "127.0.0.1", () => {
    console.log(`Fallback: http://${hosts.fallback}\nStop with Ctrl+C`);
  });
}
