// The questions the simulator answers. Each study runs drills from one seed and returns counts,
// so results from several seeds can be added up.

import { judge } from "../sites/fallback/core/judge.js";
import {
  createRandom,
  createWorld,
  forgetCompanies,
  hasSite,
  hopefulAnswer,
  randomNeeds,
  shortSightedAnswer,
  trueDowntime,
  truthfulAnswer,
} from "./random-world.js";
import { runDrill } from "./run-drill.js";

// Short and odd times on purpose: they hit the boundaries of the rules.
const HARD_TIMES = { lasts: [5, 30, 55, 240], accepts: [0, 10, 60, 120] };
// The times the page offers.
const PAGE_TIMES = { lasts: [30, 240, 1440], accepts: [15, 60, 240] };
const NO_ANSWER = { missing: "no answer" };
const GOOD_NEWS = ["holds", "not_needed"];

/** Is any verdict wrong, does order matter, and does asking less ever earn good news? */
export function truthStudy({ seed, drills, hopefulShare = 0 }) {
  const random = createRandom(seed);
  const count = createCounter();
  for (let i = 0; i < drills; i++) {
    const world = createWorld(random, HARD_TIMES);
    const { answers, result } = runDrill(world.setup, (host) => {
      if (!hasSite(host) || random.chance(0.08)) return NO_ANSWER;
      const answer = hopefulShare > 0 && random.chance(hopefulShare) ? hopefulAnswer : truthfulAnswer;
      return answer(host, world, random);
    });
    count.add("drills");
    count.add(`verdict ${result.verdict}`);
    if (isWrong(result.verdict, world)) count.add(`wrong ${result.verdict}`);

    const shuffled = { ...world.setup, answers: reverseEverything(answers) };
    if (judge(shuffled).verdict !== result.verdict) count.add("changed by order");

    if (GOOD_NEWS.includes(result.verdict)) continue;
    for (const host of Object.keys(answers)) {
      count.add("unticked");
      const without = { ...answers, [host]: { missing: "not asked" } };
      if (GOOD_NEWS.includes(judge({ ...world.setup, answers: without }).verdict)) count.add("improved by unticking");
    }
  }
  return count.totals;
}

/**
 * How often are we wrong beside a plain reference, in the same worlds with the same answers? The reference
 * believes the two suppliers and asks nobody else (QR-01).
 */
export function referenceStudy({ seed, drills, hopefulShare = 0, forgetfulShare = 0, isShortSighted = false }) {
  const random = createRandom(seed);
  const count = createCounter();
  for (let i = 0; i < drills; i++) {
    const world = createWorld(random, PAGE_TIMES);
    forgetCompanies(world, random, forgetfulShare);
    const { answers, result } = runDrill(world.setup, (host) => {
      if (!hasSite(host) || random.chance(0.08)) return NO_ANSWER;
      const honest = isShortSighted ? shortSightedAnswer : truthfulAnswer;
      const answer = random.chance(hopefulShare) ? hopefulAnswer : honest;
      return answer(host, world, random);
    });
    count.add("drills");
    for (const [who, verdict] of [
      ["ours", result.verdict],
      ["reference", believeTheSuppliers(world.setup, answers)],
    ]) {
      count.add(`${who} ${verdict}`);
      if (isWrong(verdict, world)) count.add(`${who} wrong ${verdict}`);
    }
  }
  return count.totals;
}

/** The reference: what a firm knows after it has asked only its two suppliers. */
function believeTheSuppliers({ question, main, backup }, answers) {
  const saysItIsUp = (host) =>
    answers[host].missing
      ? null
      : answers[host].answer === "works" || answers[host].back_after_minutes <= question.accept_minutes;
  const [mainIsUp, backupIsUp] = [saysItIsUp(main), saysItIsUp(backup)];
  if (mainIsUp) return "not_needed";
  if (backupIsUp) return "holds";
  if (backupIsUp === null) return "not_known";
  return mainIsUp === null ? "dont_count" : "fails_too";
}

/** When a "not known" says "holds if Cloud Y stays up" and Cloud Y does, is that right? */
export function conditionStudy({ seed, drills, silentShare }) {
  const random = createRandom(seed);
  const count = createCounter();
  for (let i = 0; i < drills; i++) {
    const world = createWorld(random, PAGE_TIMES);
    const { main, backup } = world.setup;
    const { result } = runDrill(world.setup, (host) => {
      const isSilent = !hasSite(host) || (host !== main && host !== backup && random.chance(silentShare));
      return isSilent ? NO_ANSWER : truthfulAnswer(host, world, random);
    });
    count.add("drills");
    if (result.verdict !== "not_known") continue;
    count.add("not known");
    if (!result.condition) continue;
    count.add("with a condition");
    count.add(`naming ${result.condition.companies.length}`);
    if (!result.condition.companies.every((host) => trueDowntime(host, world) === 0)) continue;
    count.add("condition met");
    if (isWrong(result.condition.verdict, world)) count.add("wrong condition");
  }
  return count.totals;
}

/** How often is a drill useful when companies stay silent, given what the firm already knows? */
export function silenceStudy({ seed, drills, silentSuppliers, silentShare, knownShare }) {
  const random = createRandom(seed);
  const count = createCounter();
  for (let i = 0; i < drills; i++) {
    const world = createWorld(random, PAGE_TIMES);
    const { main, backup } = world.setup;
    const { result } = runDrill(world.setup, (host) => {
      if (!hasSite(host)) return NO_ANSWER;
      const mayBeSilent = silentSuppliers || (host !== main && host !== backup);
      if (!mayBeSilent || !random.chance(silentShare)) return truthfulAnswer(host, world, random);
      if (!random.chance(knownShare)) return NO_ANSWER;
      return { ...truthfulAnswer(host, world, random), from: "user" };
    });
    count.add("drills");
    count.add(`verdict ${result.verdict}`);
    if (result.verdict !== "not_known") count.add("useful");
    if (isWrong(result.verdict, world)) count.add(`wrong ${result.verdict}`);
  }
  return count.totals;
}

/** With circles and false answers, does a "holds" ever rest on companies that only vouch for each other? */
export function circleStudy({ seed, drills }) {
  const random = createRandom(seed);
  const count = createCounter();
  for (let i = 0; i < drills; i++) {
    const { setup } = createWorld(random, HARD_TIMES);
    const answers = randomClaims(random, setup);
    const { verdict } = judge({ ...setup, answers });
    count.add("drills");
    if (judge({ ...setup, answers: reverseEverything(answers) }).verdict !== verdict) count.add("changed by order");
    if (verdict !== "holds") continue;
    count.add("verdict holds");
    if (!isReachedWithoutCircles(setup.backup, answers, setup)) count.add("rests on a circle");
  }
  return count.totals;
}

/** Answers that needn't be true, from companies that may need each other in circles. */
function randomClaims(random, { question, main, backup }) {
  const hosts = ["x", "a", "b", "c", "d"].map((name) => `${name}.world.example`);
  const everyone = [...hosts, main, backup];
  const answers = {};
  for (const host of everyone) {
    if (!hasSite(host) || random.chance(0.1)) continue;
    const says = host === main ? "stops" : random.pick(["works", "works", "recovers", "stops"]);
    const isSupplier = host === main || host === backup;
    answers[host] = {
      format: "fallback-answer/1",
      question: { drill: question.drill, failure: question.failure, lasts_minutes: question.lasts_minutes },
      answer: says,
      ...(says === "recovers" && { back_after_minutes: random.pick([3, 20, 90]) }),
      reviewed_on: "2026-11-01",
      ...((isSupplier || random.chance(0.75)) && {
        needs: randomNeeds(
          random,
          everyone.filter((other) => other !== host),
        ),
      }),
    };
  }
  return answers;
}

/** Counts up from companies that rest on nothing unproven, and checks that the supplier is reached. */
function isReachedWithoutCircles(supplier, answers, { question }) {
  const proven = new Set([question.failure]);
  const canStand = ([host, answer]) => {
    const isBelievedAsDown = answer.answer === "stops" || answer.back_after_minutes > question.accept_minutes;
    if (isBelievedAsDown || !answer.needs) return true;
    return answer.needs.every(({ any_of }) =>
      any_of.some((option) => proven.has(option.host) || (host !== supplier && !(option.host in answers))),
    );
  };
  for (let size = -1; size !== proven.size; ) {
    size = proven.size;
    for (const entry of Object.entries(answers)) if (canStand(entry)) proven.add(entry[0]);
  }
  return proven.has(supplier);
}

function isWrong(verdict, world) {
  const isUp = (host) => trueDowntime(host, world) <= world.setup.question.accept_minutes;
  const { main, backup } = world.setup;
  if (verdict === "holds") return !isUp(backup);
  if (verdict === "not_needed") return !isUp(main);
  if (verdict === "fails_too") return isUp(main) || isUp(backup);
  return verdict === "dont_count" && isUp(backup);
}

function reverseEverything(answers) {
  const reverseNeeds = (needs) => needs.toReversed().map((g) => ({ ...g, any_of: g.any_of.toReversed() }));
  const entries = Object.entries(answers).toReversed();
  return Object.fromEntries(
    entries.map(([host, answer]) => [host, answer.needs ? { ...answer, needs: reverseNeeds(answer.needs) } : answer]),
  );
}

function createCounter() {
  const totals = {};
  return {
    totals,
    add: (name) => {
      totals[name] = (totals[name] ?? 0) + 1;
    },
  };
}
