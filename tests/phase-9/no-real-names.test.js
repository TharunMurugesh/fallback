// The site and the video name no real company (QR-58). The README and the documents do, with sources.

import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { PROVIDERS } from "../../proxy/providers.js";

const ROOT = new URL("../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), "utf8");

const NAMES = [
  ...PROVIDERS.map(({ company }) => company),
  ...["Amazon", "AWS", "Microsoft", "Azure", "Google", "Oracle", "IBM", "DeepInfra", "OpenRouter", "Otari", "OpenAI"],
  ...["Twilio", "Sinch", "Stytch", "Interac", "Rogers", "Okta", "Risk Ledger", "Connect Rocket", "Uptime Institute"],
];
const NAMED = new RegExp(`\\b(?:${NAMES.join("|")})\\b`, "i");

/** What a visitor can see or hear: the text without the code's own comments, and without where a link leads. */
const seen = (path) => {
  const text = read(path);
  if (path.endsWith(".js")) {
    return text
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")
      .replace(/^import .*$/gm, "");
  }
  return text.replace(/<!--[\s\S]*?-->/g, "");
};

test("T9.90 no page and no message names a real company", () => {
  const files = globSync(["sites/**/*.{html,js,json}", "kit/*.{html,js,json}"], { cwd: ROOT })
    .map((path) => path.replaceAll("\\", "/"))
    // It has to know the names that a visitor types. It offers none.
    .filter((path) => !path.endsWith("/big-providers.js"));
  assert.ok(files.length > 50, `only ${files.length} files`);
  const found = files.flatMap((path) =>
    seen(path)
      .split("\n")
      .filter((line) => NAMED.test(line))
      .map((line) => `${path}: ${line.trim().slice(0, 120)}`),
  );
  // These set the model in the runtime's own form for a key, which has to name the providers.
  const isForTheKeyForm = (line) => /^sites\/fallback\/assistant\.js: .*\bGOOGLE\b/.test(line);
  assert.deepEqual(
    found.filter((line) => !isForTheKeyForm(line)),
    [],
  );
});

test("T9.90 no page links to a real company's site, except the one that holds our code", () => {
  const pages = globSync("sites/**/*.html", { cwd: ROOT });
  const links = pages.flatMap((path) => [...read(path).matchAll(/href="(https?:\/\/[^"]+)"/g)].map(([, link]) => link));
  assert.ok(links.length > 0);
  assert.deepEqual(
    links.filter((link) => !link.startsWith("https://github.com/TharunMurugesh/fallback")),
    [],
  );
});
