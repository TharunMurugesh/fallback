// Serves the six built sites on one local port. Each has its own *.localhost name, so the browser
// treats them as separate sites, as it does live.
//   npm run dev

import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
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
  ".woff2": "font/woff2",
};

/**
 * @param {{ root: string, handlers?: Record<string, import("node:http").RequestListener> }} options
 *   `handlers` answer for extra site names. Tests use them for broken and hostile sites.
 */
export function createSiteServer({ root, handlers = {} }) {
  return createServer((request, response) => {
    const site = (request.headers.host ?? "").replace(/\.localhost(:\d+)?$/, "");
    if (Object.hasOwn(handlers, site)) return handlers[site](request, response);

    const folder = resolve(root, site);
    const isASite = /^[a-z][a-z-]*$/.test(site) && existsSync(folder);
    if (!isASite) return response.writeHead(404).end("No such site");
    if (request.method !== "GET" && request.method !== "HEAD") return response.writeHead(405).end();
    const canUnzip = /\bgzip\b/.test(request.headers["accept-encoding"] ?? "");
    sendFile(folder, new URL(request.url, "http://site").pathname, response, canUnzip);
  });
}

function sendFile(folder, path, response, canUnzip) {
  const file = findFile(folder, path);
  const rules = parseHeaders(readFileSync(join(folder, "_headers"), "utf8"));
  const headers = headersFor(rules, path);
  // The live policy allows only https. Local sites have no certificate.
  const policy = headers["content-security-policy"]?.replaceAll("https:", "https: http:");
  const found = file ?? join(folder, "404.html");
  const type = TYPES[extname(found)] ?? "application/octet-stream";
  // As Cloudflare does, or the page would look slower here than it is.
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

/** The file for a path, or null. A path can't lead out of the site's own folder. */
function findFile(folder, path) {
  let name;
  try {
    name = decodeURIComponent(path);
  } catch {
    return null;
  }
  if (name.includes("\0")) return null;
  const file = resolve(folder, `.${name.endsWith("/") ? `${name}index.html` : name}`);
  const isPublic = file.startsWith(folder + sep) && file !== join(folder, "_headers");
  return isPublic && existsSync(file) && statSync(file).isFile() ? file : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../dist/", import.meta.url));
  const hosts = localHosts(DEFAULT_PORT);
  build({ out: root, hosts, localHosts: Object.values(hosts).filter((host) => host.includes(".localhost")) });
  // Only this computer can reach it.
  const origins = SITES.map((site) => `http://${hosts[site]}`);
  const proxy = localProxy({ ai: scriptedModel(), origins: () => origins });
  createSiteServer({ root, handlers: { proxy } }).listen(DEFAULT_PORT, "127.0.0.1", () => {
    console.log(`Fallback: http://${hosts.fallback}\nStop with Ctrl+C`);
  });
}
