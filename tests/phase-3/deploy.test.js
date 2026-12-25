import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createCommands, deployCommands } from "../../scripts/deploy.js";
import { SITES } from "../../scripts/hosts.js";
import { MODELS } from "../../scripts/local-proxy.js";

const HOSTS = {
  ...Object.fromEntries(SITES.map((site) => [site, `${site}-demo.pages.dev`])),
  proxy: "fallback-models.someone.workers.dev",
};

test("T3.1 the live proxy serves exactly our six sites, with the usual limits", () => {
  const [proxy, ...sites] = deployCommands({ hosts: HOSTS, out: "dist" });
  const origins = proxy.find((arg) => arg.startsWith("ALLOWED_ORIGINS:")).slice("ALLOWED_ORIGINS:".length);
  assert.deepEqual(
    origins.split(","),
    SITES.map((site) => `https://${site}-demo.pages.dev`),
  );
  assert.ok(proxy.includes("CALLS_PER_VISITOR:48"));
  assert.equal(sites.length, 6);
});

test("T3.1 making the projects never publishes this folder", () => {
  const commands = createCommands(HOSTS);
  assert.equal(commands.length, 6);
  for (const args of commands) assert.ok(args.includes("--force"), args.join(" "));
});

test("T3.1 a host we couldn't deploy to is refused", () => {
  assert.throws(() => deployCommands({ hosts: { ...HOSTS, fallback: "fallback.example" }, out: "dist" }), /pages\.dev/);
  assert.throws(
    () => deployCommands({ hosts: { ...HOSTS, proxy: "other.workers.dev" }, out: "dist" }),
    /fallback-models/,
  );
});

test("T3.1 the proxy's own settings name the same models as the build", () => {
  const settings = readFileSync(new URL("../../proxy/wrangler.jsonc", import.meta.url), "utf8");
  assert.ok(settings.includes(`"MODEL": "${MODELS.default}"`));
  assert.ok(settings.includes(`"STAND_IN": "${MODELS.standIn}"`));
});
