// Builds one supplier's site from its facts, and shows what it would answer. The guide is kit/README.md.
//   npm run supplier -- "Company name" facts.json out-folder

import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { answerDrill } from "../kit/answer-drill.js";
import { answerProblem } from "../sites/fallback/core/answer.js";
import { companyId, readAddress } from "../sites/fallback/core/host.js";
import { howToFix } from "../sites/fallback/fixes.js";
import { createReplyChecker } from "../sites/fallback/reply.js";
import { answerInShort } from "../sites/fallback/words.js";
import { Validator } from "../vendor/json-schema/index.js";
import { buildSupplier, checkNothingLeft } from "./build.js";
import { MODELS } from "./local-proxy.js";

const LENGTHS = [30, 240, 1440]; // The ones Fallback offers, in minutes.
const NO_ONE = "not-listed.example"; // Stands for every failure the facts don't mention.
const YOU = "you.example"; // The site has no address yet.

const schema = JSON.parse(readFileSync(new URL("../format/fallback-answer-1.schema.json", import.meta.url), "utf8"));
const checkReply = createReplyChecker(Validator, schema);

/**
 * What these facts would answer, checked with the same code the page uses.
 * @returns {{ failure: string, lasts_minutes: number, says: string, problem: string | null, fix: string }[]}
 */
export function tryFacts(facts, today) {
  if (typeof facts.answers !== "object" || facts.answers === null) throw new Error('facts.json needs "answers"');
  for (const written of Object.keys(facts.answers)) checkAddress(written);
  return [...Object.keys(facts.answers), NO_ONE].flatMap((failure) =>
    LENGTHS.map((lasts_minutes) => {
      const question = { drill: "try", failure, failure_name: failure, lasts_minutes, accept_minutes: 60, today };
      const answer = checkReply(answerDrill(facts, question), question, YOU);
      const wrong = problemWith(answer, question, facts);
      return {
        ...{ failure, lasts_minutes },
        says: answerInShort(answer, question, YOU).text,
        ...{ problem: wrong?.detail ?? null, fix: wrong ? howToFix(wrong) : "" },
      };
    }),
  );
}

/** A drill names the failed company in one way only. Written in any other, the answer would never be given. */
function checkAddress(written) {
  if (companyId(written) === written) return;
  const { host } = readAddress(written);
  const fix = host ? `Write it as "${host}"` : 'Use the address of its website, such as "cloud.example"';
  throw new Error(`facts.json: no drill would match "${written}" under "answers". ${fix}`);
}

/** Why a drill wouldn't count this answer, or null. Saying "unknown" or "declined" is fine. */
function problemWith(answer, question, facts) {
  if (answer.missing) return answer;
  const missing = answerProblem(answer, question, YOU);
  if (missing === "unknown" || missing === "declined") return null;
  if (missing === "out of date") {
    return { missing, detail: `It was last reviewed on ${facts.reviewed_on}, over a year ago, so no drill counts it.` };
  }
  if (missing) return { missing, detail: `${missing}.` };
  if (answer.needs) return null;
  return {
    missing: "names no company it needs",
    detail: "A supplier must list the companies it needs, or its answer counts as not known.",
  };
}

/** Reads a facts file, and names it when it can't be read. */
function readFacts(path) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    throw new Error(`Can't read ${path}: ${error.code === "ENOENT" ? "there is no such file" : error.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${path} isn't valid JSON: ${error.message}`);
  }
}

/** Builds the site only when every answer can be used. */
export function makeSupplierSite({ brand, facts, out, today }) {
  // It goes into the page's HTML and the agent's instructions.
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,&'-]{0,59}$/u.test(brand)) {
    throw new Error("Use letters, digits, spaces and . , & ' - in the company's name, 60 at most");
  }
  for (const list of ["agent_facts", "on_request"]) {
    const isList = Array.isArray(facts[list] ?? []) && (facts[list] ?? []).every((fact) => typeof fact === "string");
    if (!isList) throw new Error(`"${list}" must be a list of sentences, such as ["We speak Tamil."]`);
  }
  const answers = tryFacts(facts, today);
  const problems = answers.filter((entry) => entry.problem);
  if (problems.length > 0) {
    const lines = new Set(problems.map(({ failure, problem, fix }) => `  ${failure}: ${problem}\n    ${fix}`));
    throw new Error(`These answers can't be used:\n${[...lines].join("\n")}`);
  }
  if (existsSync(out) && readdirSync(out).length > 0) throw new Error(`${out} isn't empty. Choose a new folder`);
  const id =
    brand
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "supplier";
  try {
    buildSupplier(out, { id, brand, facts, model: MODELS.default });
    checkNothingLeft(out);
  } catch (error) {
    rmSync(out, { recursive: true, force: true }); // It was empty before. A half-built site must not be uploaded.
    throw error;
  }
  return answers;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [brand, factsPath, out] = process.argv.slice(2);
  if (!out) {
    console.error('Use: npm run supplier -- "Company name" facts.json out-folder');
    process.exit(1);
  }
  try {
    const facts = readFacts(factsPath);
    const answers = makeSupplierSite({ brand, facts, out, today: new Date().toISOString().slice(0, 10) });
    const rows = answers.map(({ failure, lasts_minutes, says }) => ({
      "if this fails": failure,
      minutes: lasts_minutes,
      "you say": says,
    }));
    console.table(rows);
    if (facts.needs_left_out) {
      console.log(
        "You say that your list isn't complete, so no drill can end in a good result about you as a supplier.",
      );
    }
    if (facts.on_request?.length > 0) {
      console.log(
        "The facts in \"on_request\" aren't on your page, but they aren't secret. Anyone can download the file",
      );
      console.log("with your assistant's instructions. Leave out what you wouldn't tell every customer who asks.");
    }
    console.log(`Built the site of ${brand} in ${out}. It is ready to upload as it is.`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
