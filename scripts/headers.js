// Reads Cloudflare's _headers file, so a laptop sends the same headers as the live sites.

/** @returns {{ path: string, remove: string[], add: [string, string][] }[]} */
export function parseHeaders(text) {
  const rules = [];
  for (const line of text.split("\n").filter((entry) => entry.trim() && !entry.trim().startsWith("#"))) {
    if (!/^\s/.test(line)) {
      rules.push({ path: line.trim(), remove: [], add: [] });
      continue;
    }
    const rule = rules.at(-1);
    if (!rule) throw new Error(`_headers: "${line.trim()}" comes before any path`);
    if (line.trim().startsWith("! ")) {
      rule.remove.push(line.trim().slice(2).toLowerCase());
    } else {
      const colon = line.indexOf(":");
      if (colon < 0) throw new Error(`_headers: "${line.trim()}" isn't a header`);
      rule.add.push([line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()]);
    }
  }
  return rules;
}

/** The headers for one path. As on Cloudflare, every matching rule applies and repeats are joined. */
export function headersFor(rules, path) {
  const headers = {};
  for (const { path: pattern, remove, add } of rules) {
    const matches = pattern.endsWith("*") ? path.startsWith(pattern.slice(0, -1)) : path === pattern;
    if (!matches) continue;
    for (const name of remove) delete headers[name];
    for (const [name, value] of add) headers[name] = headers[name] ? `${headers[name]}, ${value}` : value;
  }
  return headers;
}
