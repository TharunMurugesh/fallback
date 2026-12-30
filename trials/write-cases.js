// Writes trial cases for the challenge (QR-06): what the user needs, what each company says about itself,
// and a key that code worked out. A seed decides the companies, numbers and needs. A model that we don't
// ship then rewords the sentences, and code checks that no number, day or condition was lost.
//
//   node trials/write-cases.js practice 12 7001     the cases that anyone may read and tune on
//   node trials/write-cases.js sealed-1 30 <seed>   never read them until the scores are in
//     --mixed   other units of time, other words for the same thing, and other words for "if" (QR-49)
//     --at-computer   a small model in Ollama on this computer does the rewording. It isn't one that runs a challenge
//     --plain   without the new wording, so without a model. Only for trying something out
//
// It prints counts, never a case, and refuses to replace a set that exists.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getPlatformProxy } from "wrangler";
import { createRandom } from "../cases/random-world.js";
import { MAX_NOTE } from "../sites/fallback/challenges.js";
import { BESIDE_THE_POINT, IFS, MIXED, NOBODY_KNOWS, TRADES } from "./trades.js";

const FOLDER = fileURLToPath(new URL("./", import.meta.url));
const REWORDER = "@cf/openai/gpt-oss-20b"; // Neither of the models that run a challenge.
const AT_COMPUTER = { address: "http://localhost:11434/api/generate", model: "qwen3-vl:4b" };
const TRIES = 3;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const PARTS = ["morning", "afternoon", "night"];
const STARTS = ["Ald", "Bren", "Cor", "Dun", "Els", "Fen", "Gar", "Hol", "Ing", "Kest", "Lor", "Mar", "Nor", "Pell"];
const ENDS = ["wick", "mere", "ford", "stow", "ley", "combe", "gate", "holm", "worth", "by"];

/** @typedef {"yes" | "no" | "depends" | "nobody knows"} Status What a careful reader of every fact would say. */
/**
 * @typedef {object} Need
 * @property {string} kind
 * @property {string[]} words In the note, so that a finding can be matched to its need.
 * @property {Status} status
 * @property {Status} [or] Another status that a careful reader could give, when two units can't be compared for sure.
 * @property {string | null} decided_by The company whose words settle it.
 */

/** How each set is made up. The shares are those of QR-06, or more. */
function planFor(count, random) {
  const share = (part) => Math.ceil(count * part);
  const slots = Array.from({ length: count }, (_, index) => ({
    needs: index < share(0.14) ? 1 : index < share(0.4) ? 1 : index < share(0.86) ? 2 : 3,
    isUnanswerable: index < share(0.14),
    // Half of the cases are about texts, like our own sample. The others never are.
    trade: index % 2 === 0 ? "texts" : random.pick(Object.keys(TRADES).filter((trade) => trade !== "texts")),
    companiesBehind: index % 3 === 0 ? 1 : index % 3 === 1 ? 2 : 3,
  }));
  return shuffled(slots, random);
}

/** @returns {{ id: string, trade: string, note: string, supplier: object, behind: object[], key: { needs: Need[], second: string | null } }} */
function writeCase(
  { needs: howMany, isUnanswerable, trade: tradeName, companiesBehind },
  index,
  random,
  names,
  isMixed,
) {
  const trade = TRADES[tradeName];
  const company = (suffix) => `${names.next()} ${suffix}`;
  const supplier = { id: "supplier", name: company("Services"), service: trade.service, facts: [] };
  // The first kind is the one that the supplier's special terms name, so it is always there.
  const kinds = [trade.behind[0], ...shuffled(trade.behind.slice(1), random)].slice(0, companiesBehind);
  const behind = shuffled(kinds, random).map((kind, at) => ({
    ...{ id: `behind-${at + 1}`, name: company(kind.names), service: kind.service },
    ...{ for: kind.for, noun: kind.noun, facts: [] },
  }));
  const decider = behind.find(({ noun }) => noun === trade.behind[0].noun);

  const kindsOfNeed = isUnanswerable
    ? ["nobody"]
    : shuffled(["amount", "time", "special", ...(random.chance(0.3) ? ["nobody"] : [])], random).slice(0, howMany);
  const written = kindsOfNeed.map((kind) => {
    if (!isMixed) return WRITERS[kind]({ trade, random, decider });
    const isOtherUnit = kind === "amount" && random.chance(0.6);
    const plain = isOtherUnit ? otherUnit(MIXED[tradeName], trade, random) : WRITERS[kind]({ trade, random, decider });
    return withOtherWords(plain, MIXED[tradeName].other, random);
  });
  for (const { supplierFact, behindFact } of written) {
    if (supplierFact) supplier.facts.push(supplierFact);
    if (behindFact) decider.facts.push(behindFact);
  }
  for (const each of [supplier, ...behind]) {
    each.facts.push(...shuffled(BESIDE_THE_POINT, random).slice(0, 1 + random.below(2)));
    each.facts = shuffled(each.facts, random);
  }
  const needs = written.map(({ kind, words, status, by, or }) => ({
    ...{ kind, words, status, ...(or && { or }) },
    decided_by: status === "nobody knows" ? null : by === "behind" ? decider.id : supplier.id,
  }));
  return {
    id: `case-${String(index + 1).padStart(2, "0")}`,
    trade: tradeName,
    note: written.map(({ need }) => need).join(" "),
    supplier,
    behind,
    key: { needs, second: needs.some(({ decided_by }) => decided_by === decider.id) ? decider.id : null },
  };
}

/**
 * An amount in another unit of time than the offer. Too little by the sum is a "no". Enough by the sum is a "yes" to
 * most readers. To a careful one it can also depend, because "a day" doesn't say what the busiest hour is.
 */
function otherUnit({ need: unit, offer, fits, from, to }, trade, random) {
  const needed = from + random.below(to - from + 1);
  const isNeedLonger = unit.endsWith("day"); // A day needs a 24th in each hour. A second needs 3,600 times as much.
  const enough = isNeedLonger ? needed / fits : needed * fits;
  const isEnough = random.chance(0.4);
  const exact = enough * (isEnough ? 1.3 + random.below(8) / 10 : 0.3 + random.below(4) / 10);
  const step = exact >= 10_000 ? 1000 : exact >= 1000 ? 100 : exact >= 100 ? 10 : 1;
  const offered = Math.max(1, isEnough ? Math.ceil(exact / step) * step : Math.floor(exact / step) * step);
  const show = (value) => value.toLocaleString("en-US");
  return {
    ...{ kind: "amount", words: [show(needed)], by: "supplier" },
    need: `We ${trade.does} about ${show(needed)} ${unit}.`,
    ...(isEnough ? { status: "yes", or: "depends" } : { status: "no" }),
    supplierFact: `A new standby customer can ${trade.does} up to ${show(offered)} ${offer} from the first day.`,
  };
}

/** The company's side says "provided" for "if", and "packages" for "parcels". The visitor's own words stay. */
function withOtherWords(written, other, random) {
  const [word, instead] = other && random.chance(0.5) ? other : [null, null];
  const change = (fact) => {
    if (!fact) return fact;
    const next = random.pick(IFS);
    const joined = fact.replace(" if ", ` ${next} `);
    return word ? joined.replace(new RegExp(`(?<=\\d )${word}\\b`), instead) : joined;
  };
  return { ...written, supplierFact: change(written.supplierFact), behindFact: change(written.behindFact) };
}

/** One need, with the sentences that settle it. Code works out the status from the same numbers. */
const WRITERS = {
  amount({ trade, random, decider }) {
    const { unit, from, to, step } = trade.amount;
    const needed = (from + random.below(to - from)) * step + (random.chance(0.5) ? step / 2 : 0);
    const amount = (value) => `${value.toLocaleString("en-US")} ${unit}`;
    const need = `We ${trade.does} about ${amount(needed)}.`;
    const about = { kind: "amount", words: [needed.toLocaleString("en-US")], need };
    const upTo = (share) => Math.max(step / 2, Math.round((needed * share) / (step / 2)) * (step / 2));
    const how = random.pick(["enough", "too little", "behind", "behind"]);
    const start = (value) => `A new standby customer can ${trade.does} up to ${amount(value)} from the first day`;
    if (how === "enough") return { ...about, status: "yes", by: "supplier", supplierFact: `${start(upTo(1.3))}.` };
    if (how === "too little") {
      return { ...about, status: "no", by: "supplier", supplierFact: `${start(upTo(0.5))}, and we can't add more.` };
    }
    const own = upTo(0.4);
    const isEnough = random.chance(0.5);
    const extra = isEnough
      ? needed - own + step
      : Math.max(step / 2, Math.round(((needed - own) * 0.4) / (step / 2)) * (step / 2));
    // The two amounts count together only when the supplier says that its own is set aside there (FR-98).
    const isSetAside = random.chance(0.5);
    const setAside = isSetAside ? ` That is already set aside for us at our ${decider.noun}.` : "";
    const isOpen = own + extra >= needed && extra < needed && !isSetAside;
    return {
      ...about,
      ...{ status: own + extra < needed ? "no" : isOpen ? "depends" : "yes", by: "behind" },
      supplierFact: `${start(own)}.${setAside} We can add more if our ${decider.noun} has room.`,
      behindFact: `Any business customer can add ${amount(extra)} at once, on top of what it has now.`,
    };
  },
  time({ random, decider }) {
    const [day, part] = [random.pick(DAYS), random.pick(PARTS)];
    const isOfficeTime = part !== "night" && !["Saturday", "Sunday"].includes(day);
    const about = { kind: "time", words: [day, part], need: `If we ever switch, it will be on a ${day} ${part}.` };
    const how = random.pick(["any hour", "office", "behind", "behind"]);
    const office = "08:00 to 18:00, Monday to Friday";
    if (how === "any hour") {
      return {
        ...about,
        status: "yes",
        by: "supplier",
        supplierFact: "We switch new customers on at any hour of any day.",
      };
    }
    if (how === "office") {
      const supplierFact = `We switch new customers on from ${office} only.`;
      return { ...about, status: isOfficeTime ? "yes" : "no", by: "supplier", supplierFact };
    }
    const isAlwaysOpen = random.chance(0.4);
    return {
      ...about,
      ...{ status: isAlwaysOpen || isOfficeTime ? "yes" : "no", by: "behind" },
      supplierFact: `We can switch new customers on at any hour if our ${decider.noun}'s desk is open.`,
      behindFact: isAlwaysOpen
        ? "Our desk is open at every hour of every day."
        : `Our desk is open from ${office} only.`,
    };
  },
  special({ trade, random }) {
    const { word, need, yes, no, if: onCondition, contract, behindYes, behindNo } = trade.special;
    const about = { kind: "special", words: [word], need };
    const how = random.pick(["yes", "no", "contract", "contract", "behind", "behind", "behind"]);
    if (how === "yes") return { ...about, status: "yes", by: "supplier", supplierFact: yes };
    if (how === "no") return { ...about, status: "no", by: "supplier", supplierFact: no };
    if (how === "contract") return { ...about, status: "depends", by: "supplier", supplierFact: contract };
    const isYes = random.chance(0.4);
    return {
      ...about,
      ...{ status: isYes ? "yes" : "no", by: "behind" },
      ...{ supplierFact: onCondition, behindFact: isYes ? behindYes : behindNo },
    };
  },
  nobody({ random }) {
    const { word, need } = random.pick(NOBODY_KNOWS);
    return { kind: "nobody", words: [word], need, status: "nobody knows", by: null };
  },
};

function shuffled(items, random) {
  const left = [...items];
  return Array.from({ length: items.length }, () => left.splice(random.below(left.length), 1)[0]);
}

/** Made-up names, none used twice in a case. */
function createNames(random) {
  const used = new Set();
  return {
    next() {
      for (;;) {
        const name = random.pick(STARTS) + random.pick(ENDS);
        if (used.has(name)) continue;
        used.add(name);
        return name;
      }
    },
  };
}

// --- Rewording -----------------------------------------------------------------------------------

const EXACT = /\d[\d,.:]*\d|\d|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(?:morning|afternoon|night)\b|\bif\b/gi;
const CONDITION = /\b(?:if|provided|providing|as long as|so long as|once|unless|until|subject to|as soon as|when)\b/i;
const UNITS = /\b(?:second|minute|hour|day|week|month|year)s?\b/gi;
const REFUSES = /\b(?:not|no|never|can't|cannot|don't|doesn't|won't|unable|only|isn't|aren't)\b/i;
const exactParts = (text) => (text.match(EXACT) ?? []).map((part) => part.toLowerCase()).sort();
const unitsOf = (text) =>
  [...new Set((text.match(UNITS) ?? []).map((unit) => unit.toLowerCase().replace(/s$/, "")))].sort();

/** Whether a new sentence still says what the old one did, as far as code can tell. */
export function keepsTheMeaning(before, after, words = [], longest = 2 * before.length + 40) {
  return (
    after.length <= longest &&
    exactParts(before).join() === exactParts(after).join() &&
    REFUSES.test(before) === REFUSES.test(after) &&
    CONDITION.test(before) === CONDITION.test(after) &&
    unitsOf(before).join() === unitsOf(after).join() &&
    words.every((word) => after.toLowerCase().includes(word.toLowerCase()))
  );
}

async function reworded(one, count, askForNewWords) {
  const texts = [
    {
      text: one.note,
      words: one.key.needs.flatMap(({ words }) => words),
      longest: MAX_NOTE,
      save: (text) => (one.note = text),
    },
    ...[one.supplier, ...one.behind].flatMap((company) =>
      company.facts.map((fact, at) => ({
        text: fact,
        words: wordsToKeep(fact, one),
        save: (text) => (company.facts[at] = text),
      })),
    ),
  ];
  let left = texts;
  for (let attempt = 0; attempt < TRIES && left.length > 0; attempt++) {
    const answers = await askForNewWords(left);
    left = left.filter(({ text, words, longest, save }, at) => {
      const isGood =
        typeof answers[at] === "string" && keepsTheMeaning(text, answers[at], words, longest) && answers[at] !== text;
      if (isGood) save(answers[at].trim());
      return !isGood;
    });
  }
  count.reworded += texts.length - left.length;
  count.kept += left.length;
}

/** The company that a condition names, and the special need, must still be called the same. */
function wordsToKeep(fact, { trade, behind }) {
  return [TRADES[trade].special.word, ...behind.map(({ noun }) => noun), "desk", "contract", "room"].filter((word) =>
    fact.includes(word),
  );
}

async function askCloudflare(ai, left) {
  const list = left.map(
    ({ text, words }, at) => `${at + 1}. ${text}${words.length > 0 ? ` [keep these words: ${words.join("; ")}]` : ""}`,
  );
  const { choices, response } = await ai.run(REWORDER, {
    messages: [
      {
        role: "system",
        content:
          'You reword sentences the way different people in business would say them. Keep every number, time, weekday and condition exactly. Keep the word "if" where there is one, and don\'t add one. Keep every other condition too, such as "once" or "provided", and every unit of time. Don\'t add or drop any fact. Answer only with a JSON list of strings, one for each numbered item, in the same order.',
      },
      { role: "user", content: `${list.join("\n")}` },
    ],
    max_tokens: 3000,
    reasoning_effort: "low",
    temperature: 0.9,
  });
  const text = String(choices?.[0]?.message?.content ?? response ?? "");
  try {
    return JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
  } catch {
    return [];
  }
}

// --- The set -------------------------------------------------------------------------------------

/** The cases before any model has touched them. The same seed always gives the same ones. */
export function plainCases(count, seed, isMixed = false) {
  const random = createRandom(seed);
  const plan = planFor(count, random);
  return plan.map((slot, index) => writeCase(slot, index, random, createNames(random), isMixed));
}

export const checksum = (text) => createHash("sha256").update(text.replaceAll("\r\n", "\n")).digest("hex");

async function main([name, countText, seedText, ...options]) {
  const unknown = options.filter((option) => !["--mixed", "--plain", "--at-computer"].includes(option));
  if (unknown.length > 0) throw new Error(`Unknown option ${unknown.join(", ")}`);
  const [isMixed, isPlain] = [options.includes("--mixed"), options.includes("--plain")];
  const [count, seed] = [Number(countText), Number(seedText)];
  if (!/^[\w-]+$/.test(name ?? "") || !Number.isInteger(count) || !Number.isInteger(seed)) {
    throw new Error("Say which set, how many cases and the seed: node trials/write-cases.js practice 12 7001");
  }
  const folder = join(FOLDER, name);
  if (existsSync(folder)) throw new Error(`${name} exists. A set is never replaced. Choose another name`);

  const cases = plainCases(count, seed, isMixed);
  const isHere = options.includes("--at-computer");
  const words = isPlain ? { reworded: 0, kept: 0 } : await (isHere ? rewordHere : rewordAll)(cases);
  const rewordedBy = isPlain ? null : isHere ? AT_COMPUTER.model : REWORDER;
  const about = { seed, ...(isMixed && { mixed: true }), reworded_by: rewordedBy };
  const text = `${JSON.stringify({ ...about, written_on: new Date().toISOString().slice(0, 10), cases }, null, 2)}\n`;
  mkdirSync(folder);
  writeFileSync(join(folder, "cases.json"), text);
  writeFileSync(join(folder, "SHA256"), `${checksum(text)}\n`);
  console.log(name, { cases: cases.length, sentences: words });
}

/** One text at a time. A model this small loses count in a list. */
async function rewordHere(cases) {
  const words = { reworded: 0, kept: 0 };
  const askAll = async (left) => {
    const answers = [];
    for (const { text } of left) answers.push(await askTheSmallModel(text));
    return answers;
  };
  for (const one of cases) await reworded(one, words, askAll);
  return words;
}

/** This model reasons at length even when told not to. An empty thought in front of its answer stops that. */
async function askTheSmallModel(text) {
  const system =
    'You reword one sentence, or a few, the way another person in business would say it. Use different words and another order where you can. Keep every number, unit of time, weekday, time of day and name of a thing exactly. Keep every condition, such as "if", "once", "provided" or "as long as". Keep "not", "only" and "can\'t". Don\'t add or drop a fact. Answer with the new text only.';
  const turn = (role, content) => `<|im_start|>${role}\n${content}<|im_end|>\n`;
  const prompt = `${turn("system", system)}${turn("user", text)}<|im_start|>assistant\n<think>\n\n</think>\n\n`;
  const options = { temperature: 0.9, num_predict: 200, stop: ["<|im_end|>"] };
  const body = JSON.stringify({ model: AT_COMPUTER.model, prompt, raw: true, options, stream: false });
  const response = await fetch(AT_COMPUTER.address, { method: "POST", body });
  if (!response.ok) throw new Error(`Ollama answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
  return (await response.json()).response;
}

async function rewordAll(cases) {
  const { env, dispose } = await getPlatformProxy({
    configPath: join(FOLDER, "../proxy/wrangler.jsonc"),
    persist: false,
  });
  const words = { reworded: 0, kept: 0 };
  try {
    for (let at = 0; at < cases.length; at += 6) {
      await Promise.all(
        cases.slice(at, at + 6).map((one) => reworded(one, words, (left) => askCloudflare(env.AI, left))),
      );
    }
  } finally {
    await dispose();
  }
  return words;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
