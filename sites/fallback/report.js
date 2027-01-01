// @ts-check
// Writes the two texts a visitor takes away: a report of the drill, and a message for each company that
// didn't answer (FR-34). No page and no model, so every line can be tested in Node.

import { answerProblem } from "./core/answer.js";
import { companyId, originOf } from "./core/host.js";
import { isOpenToReading, knownAnswers, onlyLists } from "./core/reading.js";
import { companiesOn } from "./core/witness.js";
import {
  answerInShort,
  conclusion,
  dateAndTime,
  explain,
  inWords,
  labelLines,
  list,
  nextFailureText,
  questionText,
  SOURCES_IN_WORDS,
  setupText,
} from "./words.js";

const KIT = "https://github.com/TharunMurugesh/fallback/tree/main/kit";
const MOST_FAILURES = 4;

/** @typedef {any} Finished A finished drill, with its result. */

/** Whether neither supplier's site answers drills, which is every real supplier today (FR-74). @param {Finished} drill */
export function nobodyJoined({ main, backup, answers }) {
  return [main, backup].every((host) => ["no format", "no answer"].includes(answers[host]?.missing));
}

/**
 * The companies this verdict is about: both suppliers and all they need. The drill also keeps the answers of a
 * backup that was swapped out, so that it isn't asked again (FR-33), but those say nothing about this one.
 * @param {Finished} drill
 */
function companiesInDrill(drill) {
  const known = { ...knownAnswers(drill), ...onlyLists(drill) };
  const found = new Set([drill.main, drill.backup]);
  for (const host of found) for (const { id } of companiesOn(known[host])) found.add(String(id));
  return Object.keys(drill.answers).filter((host) => found.has(host));
}

/** The companies that were asked, or could have been, and gave no answer that counts. @param {Finished} drill */
export function silentCompanies(drill) {
  const { question, answers } = drill;
  const failed = companyId(question.failure);
  return companiesInDrill(drill).filter((host) => host !== failed && answerProblem(answers[host], question, host));
}

/**
 * What to send a company that didn't answer. It names no other supplier, and doesn't tell a company behind one
 * who relies on it (QR-33). The visitor sends it. The page never does.
 * @param {string} host
 * @param {Finished} drill
 * @param {string} guide Where the guide to the format is.
 */
export function messageTo(host, drill, guide) {
  const { question, main, backup, names, result } = drill;
  const isSupplier = host === main || host === backup;
  // Only failures on this company's own list. One from the other's would say who the other relies on.
  const own = new Set(companiesOn({ ...knownAnswers(drill), ...onlyLists(drill) }[host]).map(({ id }) => id));
  const failures = [
    { name: question.failure_name, host: question.failure },
    ...result.next_failures
      .filter(({ failure, isThisDrill }) => own.has(failure) && !isThisDrill)
      .map(({ failure }) => ({ name: names[failure] ?? failure, host: failure })),
  ].slice(0, MOST_FAILURES);
  return messageAbout({ failures, length: inWords(question.lasts_minutes), isSupplier, guide });
}

/**
 * The same questions for any company. A failure without an address is there by name alone.
 * @param {{ failures: { name: string, host: string }[], length: string, isSupplier: boolean, guide: string }} about
 */
export function messageAbout({ failures, length, isSupplier, guide }) {
  return [
    "Subject: Would your service keep working if another company fails?",
    "",
    "Hello,",
    "",
    isSupplier
      ? "We use your service, or plan to. We are checking what would happen to it if a company it may depend on fails."
      : "We are checking which services would keep working if another company fails.",
    "",
    `Would your service still work if one of these fails for ${length}?`,
    ...failures.map(({ name, host }) => (host ? `- ${name} (${host})` : `- ${name}`)),
    "",
    "For each one, please give one of these answers:",
    "- it keeps working",
    "- it stops, and is back after a time. Please say how long, counted from the start of the failure",
    "- it stops, and we can't say for how long",
    "- we don't know",
    "- we would rather not say",
    "",
    "Which outside companies can your service not run without? And on what date did someone last check this?",
    "",
    "You can also publish the answers on your own website, so that every customer can check them there.",
    `The format is open and free: ${guide}`,
    `A kit builds the pages from one file: ${KIT}`,
    "",
    "Thank you",
  ].join("\n");
}

/**
 * The whole drill as plain text. It says whose word each line is, because a report travels further than the page.
 * @param {Finished} drill
 * @param {object} more
 * @param {any} more.doubts What challenges left open, from challenges.js.
 * @param {any[]} more.entries The challenges about this verdict.
 * @param {string} more.madeOn An ISO time.
 */
export function reportText(drill, { doubts, entries, madeOn }) {
  const { question, main, backup, answers, asked, names, readings, result } = drill;
  const name = (host) => (host === question.failure ? question.failure_name : (names[host] ?? host));
  const known = { ...knownAnswers(drill), ...onlyLists(drill) };
  const said = explain(drill, doubts);
  const bullets = (items) => items.map((item) => `- ${item}`);
  const section = (title, lines) => (lines.length > 0 ? ["", title.toUpperCase(), ...lines] : []);

  const company = (host) => {
    const answer = answers[host];
    const reading = isOpenToReading(drill, host) ? readings[host] : undefined;
    const { note, applies_to, basis, reviewed_on } = answer;
    const needs = companiesOn(known[host]).map(({ id, name: listed }) => `${listed} (${id})`);
    const role = { [main]: "main supplier", [backup]: "backup" }[host] ?? "company behind a supplier";
    return [
      `${name(host)} (${host}), ${role}`,
      ...bullets([
        `Its answer: ${answerInShort(answer, question, host).text}`,
        asked[host] ? `Asked on ${dateAndTime(asked[host])}, at ${originOf(host)}` : "Not asked",
        ...(applies_to ? [`Covers: ${applies_to.service}, plan: ${applies_to.plan}`] : []),
        ...(basis
          ? [
              `Based on: ${basis.type === "test" ? `its own test on ${basis.tested_on}` : "its own statement, not a test"}`,
            ]
          : []),
        ...(reviewed_on ? [`It last reviewed this on ${reviewed_on}`] : []),
        ...(note ? [`Its note: ${note}`] : []),
        ...(reading
          ? [
              `OUR OWN READING, not the company's answer: ${reading.answer ? answerInShort(known[host], question, host).text.replace(", by your reading", "") : "only the companies it needs"}. ${SOURCES_IN_WORDS[reading.source]}, ${reading.reviewed_on}`,
            ]
          : []),
        ...(needs.length > 0 ? [`Can't run without: ${list(needs)}${reading ? ", by our own reading" : ""}`] : []),
        ...(known[host]?.needs_left_out ? ["It says it needs others too, and doesn't name them"] : []),
      ]),
    ];
  };

  return [
    "BACKUP SUPPLIER DRILL",
    `Drill run on ${question.today}. Report made on ${dateAndTime(madeOn)}.`,
    "",
    setupText(question, (role) => ({ failure: question.failure_name, main: name(main), backup: name(backup) })[role]),
    `Question to every company: ${questionText(question)}`,
    ...section("Verdict", [
      `${said.headline}.`,
      ...labelLines(said),
      ...(said.rests ? [said.rests] : []),
      ...said.because,
      ...bullets([...said.others, ...said.notes]),
      "Fixed rules worked out the first line of this from what the companies say, without an AI model. It isn't a test of their systems.",
      ...(said.models.length > 0
        ? [
            `Our AI agents used ${list(said.models)}. What they find can lower the answer for us, but never raise it. Another model can find other things.`,
          ]
        : []),
    ]),
    ...section("Who said what", companiesInDrill(drill).flatMap(company)),
    ...section(
      "Failures to check next",
      bullets(
        result.next_failures.map((next) => {
          const { effect, why } = nextFailureText(next, name, (host) => known[host]?.from === "user");
          return `${name(next.failure)}: ${effect.toLowerCase()}. ${why}`;
        }),
      ),
    ),
    ...section(
      "Said in a challenge",
      entries.flatMap((entry) => [
        ...entry.replies.map(
          ({ host, question: text, reply }) =>
            `${name(host)}'s assistant, an AI model, was asked: "${text}" It replied: "${reply ?? "nothing"}"`,
        ),
        conclusion(entry, name),
      ]),
    ),
    ...section("What to ask next", bullets(said.askNext)),
  ].join("\n");
}
