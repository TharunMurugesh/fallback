import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkAccount, createCommands, deployCommands, readOptions } from "../../scripts/deploy.js";
import { SITES } from "../../scripts/hosts.js";
import { MODELS, UNITS_PER_VISITOR } from "../../scripts/local-proxy.js";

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
  assert.ok(proxy.includes("UNITS_PER_VISITOR:1500"));
  assert.equal(sites.length, 6);
});

test("T3.1 making the projects never publishes this folder", () => {
  const commands = createCommands(HOSTS);
  assert.equal(commands.length, 6);
  for (const args of commands) assert.ok(args.includes("--force"), args.join(" "));
});

test("QR-43 a copy with someone else's names isn't deployed, and says what to change", () => {
  const ours = SITES.map((site) => `${site}-demo`);
  assert.doesNotThrow(() => checkAccount(HOSTS, [...ours, "something-else"]));
  assert.throws(() => checkAccount(HOSTS, ["something-else"]), /fallback-demo.*sites\/hosts\.json/);
  assert.throws(() => checkAccount(HOSTS, ours.slice(1)), /no project named main-supplier-demo\./);
});

test("T3.1 a host we couldn't deploy to is refused", () => {
  assert.throws(() => deployCommands({ hosts: { ...HOSTS, fallback: "fallback.example" }, out: "dist" }), /pages\.dev/);
  assert.throws(
    () => deployCommands({ hosts: { ...HOSTS, proxy: "other.workers.dev" }, out: "dist" }),
    /fallback-models/,
  );
});

test("T3.1 the proxy's own settings have the same model and limit as the build", () => {
  const settings = readFileSync(new URL("../../proxy/wrangler.jsonc", import.meta.url), "utf8");
  assert.ok(settings.includes(`"MODEL": "${MODELS.default}"`));
  assert.ok(settings.includes(`"UNITS_PER_VISITOR": "${UNITS_PER_VISITOR}"`));
});

test("T3.1 an option it doesn't know stops the deploy, and isn't ignored", () => {
  for (const args of [["--help"], ["--dryrun"], ["--trial", "--dry-rn"]]) {
    assert.throws(() => readOptions(args), /Unknown option .*Nothing was deployed/, args.join(" "));
  }
  assert.deepEqual(readOptions([]), new Set());
  assert.deepEqual(readOptions(["--trial", "--dry-run"]), new Set(["--trial", "--dry-run"]));
});
