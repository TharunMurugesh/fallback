// @ts-check
// Turns a finished drill into what a challenge needs: whom to ask, and short facts for our agents.

import { companyId } from "./core/host.js";
import { knownAnswers } from "./core/reading.js";
import { explain } from "./words.js";

// Code knows whether a challenge is running, so the model is told what to do and never decides it. Given
// true or false and a rule for each, the free model followed the wrong rule in 3 of 5 live runs.
const NEXT_STEP = {
  running: "A challenge is running. Call supplier now, with one question.",
  idle: 'No challenge is running. Answer only: Press "Challenge this verdict" on the page.',
};
const MAX_SENTENCE = 300; // Our own sentences, but they hold names that suppliers chose.
const MAX_SUPPLIER_TEXT = 80; // A company's own words could try to instruct our agents.

/** @typedef {import("./challenge.js").Company} Company */

/**
 * The suppliers a challenge can ask, the one the verdict turns on first. A supplier that didn't
 * answer for itself, or has no assistant, isn't one of them (FR-64).
 */
export function suppliersToChallenge({ main, backup, answers, result, networks }) {
  const inOrder = result.verdict === "not_needed" ? [main, backup] : [backup, main];
  return inOrder.filter((host) => canBeAsked(host, { answers, networks }));
}

/**
 * The supplier to challenge, and one company it needs that also answered.
 * @param {{ main: string, backup: string, answers: Record<string, any>, result: any, networks: Record<string, string>, names: Record<string, string> }} drill
 * @param {string} [chosen] The visitor's own choice. Anyone who can't be asked is ignored.
 * @returns {{ supplier: Company, behind: Company | null } | null} Null when nobody can be asked.
 */
export function whoToChallenge(drill, chosen) {
  const { main, backup, answers, networks, names } = drill;
  const company = (host) => ({ host, name: names[host] ?? host, network: networks[host] });
  const possible = suppliersToChallenge(drill);
  if (possible.length === 0) return null;
  const supplier = possible.includes(chosen) ? chosen : possible[0];
  const needed = (answers[supplier].needs ?? []).flatMap((group) => group.any_of.map(({ host }) => companyId(host)));
  const behind = needed.find((host) => host && host !== main && host !== backup && canBeAsked(host, drill));
  return { supplier: company(supplier), behind: behind ? company(behind) : null };
}

const canBeAsked = (host, { answers, networks }) => Boolean(networks[host]) && Boolean(answers[host]?.answer);

/**
 * What `read_result` gives our agents. No free-text note, and no web address. Outside a challenge it
 * includes the page's own reasons, because an agent without them makes up its own. During one it leaves
 * out what the user entered: a company would hear of it if our agent put it in a question (FR-58).
 * @param {any} drill A finished drill, with the visitor's note as `userNote`.
 * @param {{ supplier: Company, behind: Company | null } | null} companies
 * @param {boolean} isRunning
 * @param {any} [doubts] What earlier challenges of this verdict left open, from challenges.js.
 */
export function challengeFacts(drill, companies, isRunning, doubts) {
  const { question, main, backup, answers, result, names, userNote } = drill;
  const known = isRunning ? answers : knownAnswers(drill);
  const describe = (host) => {
    const answer = answers[host];
    if (!answer?.answer) {
      const read = known[host]?.answer;
      const name = short(names[host] ?? host);
      return { name, answer: "no usable answer", ...(read && { on_the_users_own_reading: read }) };
    }
    return {
      name: short(names[host] ?? host),
      answer: answer.answer,
      back_after_minutes: answer.back_after_minutes,
      service: short(answer.applies_to?.service),
      plan: short(answer.applies_to?.plan),
    };
  };
  return {
    challenger_next_step: isRunning ? NEXT_STEP.running : NEXT_STEP.idle,
    failure: short(question.failure_name),
    lasts_minutes: question.lasts_minutes,
    longest_downtime_user_accepts_minutes: question.accept_minutes,
    result: {
      holds: "The backup holds",
      not_needed: "The main supplier stays up, so the backup isn't needed",
      fails_too: "The backup fails too",
      dont_count: "Don't count on this backup",
      not_known: "Not known",
    }[result.verdict],
    main_supplier: describe(main),
    backup: describe(backup),
    user_note: userNote,
    supplier: companies && describe(companies.supplier.host),
    company_behind: companies?.behind ? describe(companies.behind.host) : null,
    ...(!isRunning && reasons(drill, doubts)),
  };
}

function reasons(drill, doubts) {
  const { headline, rests, because, notes, askNext } = explain(drill, doubts);
  const cut = (sentences) => sentences.map((sentence) => sentence.slice(0, MAX_SENTENCE));
  return {
    headline_on_the_page: headline,
    why: cut([rests, ...because].filter(Boolean)),
    notes: cut(notes),
    what_to_ask_next: cut(askNext),
  };
}

const short = (text) => (typeof text === "string" ? text.slice(0, MAX_SUPPLIER_TEXT) : undefined);
