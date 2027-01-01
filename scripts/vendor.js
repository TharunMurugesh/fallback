import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const FOLDER = fileURLToPath(new URL("../vendor/", import.meta.url));
const RECORD = "checksums.json";

export function currentChecksums() {
  const files = readdirSync(FOLDER, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(FOLDER, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .filter((path) => path !== RECORD)
    .sort();
  return Object.fromEntries(
    files.map((path) => [
      path,
      createHash("sha256")
        .update(readFileSync(FOLDER + path))
        .digest("hex"),
    ]),
  );
}

export function recordedChecksums() {
  return JSON.parse(readFileSync(FOLDER + RECORD, "utf8"));
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "record") {
  writeFileSync(FOLDER + RECORD, `${JSON.stringify(currentChecksums(), null, 2)}\n`);
}
