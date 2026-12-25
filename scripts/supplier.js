// Builds one supplier's site from its facts, and shows what it would answer. The guide is kit/README.md.
//   npm run supplier -- "Company name" facts.json out-folder

import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { howToFix } from "../checker/fixes.js";
import { answerDrill } from "../kit/answer-drill.js";
import { createReplyChecker } from "../sites/fallback/reply.js";
import { answerInShort } from "../sites/fallback/words.js";
import { Validator } from "../vendor/json-schema/index.js";
import { buildSupplier, checkNothingLeft } from "./build.js";
import { MODELS } from "./local-proxy.js";

const LENGTHS = [30, 240, 1440]; // The ones Fallback offers, in minutes.
const NO_ONE = "not-listed.example"; // Stands for every failure the facts don't mention.

const schema = JSON.parse(readFileSync(new URL("../format/fallback-answer-1.schema.json", import.meta.url), "utf8"));
const checkReply = createReplyChecker(Validator, schema);

/**
 * What these facts would answer, checked with the same code the page uses.
 * @returns {{ failure: string, lasts_minutes: number, says: string, problem: string | null, fix: string }[]}
 */
export function tryFacts(facts, today) {
  if (typeof facts.answers !== "object" || facts.answers === null) throw new Error('facts.json needs "answers"');
  return [...Object.keys(facts.answers), NO_ONE].flatMap((failure) =>
    LENGTHS.map((lasts_minutes) => {
      const question = { drill: "try", failure, failure_name: failure, lasts_minutes, accept_minutes: 60, today };
      const answer = checkReply(answerDrill(facts, question), question, "you.example");
      const saysWhatHappens = !answer.missing && !["unknown", "declined"].includes(answer.answer);
      const unlisted = {
        missing: "names no company it needs",
        detail: "A supplier must list the companies it needs, or its answer counts as not known.",
      };
      const wrong = answer.missing ? answer : saysWhatHappens && !answer.needs ? unlisted : null;
      return {
        ...{ failure, lasts_minutes },
        says: answerInShort(answer, question, "you.example").text,
        ...{ problem: wrong?.detail ?? null, fix: wrong ? howToFix(wrong) : "" },
      };
    }),
  );
}

/** Builds the site only when every answer can be used. */
export function makeSupplierSite({ brand, facts, out, today }) {
  // It goes into the page's HTML and the agent's instructions.
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,&'-]{0,59}$/u.test(brand)) {
    throw new Error("Use letters, digits, spaces and . , & ' - in the company's name, 60 at most");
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
    const facts = JSON.parse(readFileSync(factsPath, "utf8"));
    const answers = makeSupplierSite({ brand, facts, out, today: new Date().toISOString().slice(0, 10) });
    const rows = answers.map(({ failure, lasts_minutes, says }) => ({
      "if this fails": failure,
      minutes: lasts_minutes,
      "you say": says,
    }));
    console.table(rows);
    console.log(`Built the site of ${brand} in ${out}. It is ready to upload as it is.`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
