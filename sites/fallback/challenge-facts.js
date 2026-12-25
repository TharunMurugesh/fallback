// @ts-check
// Turns a finished drill into what a challenge needs: whom to ask, and short facts for our agents.

import { companyId } from "./core/host.js";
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
 * The supplier the verdict turns on, and one company it needs that also answered.
 * @param {{ main: string, backup: string, answers: Record<string, any>, result: any, networks: Record<string, string>, names: Record<string, string> }} drill
 * @returns {{ supplier: Company, behind: Company | null } | null} Null when nobody can be asked.
 */
export function whoToChallenge({ main, backup, answers, result, networks, names }) {
  const company = (host) => ({ host, name: names[host] ?? host, network: networks[host] });
  const canBeAsked = (host) => Boolean(networks[host]) && Boolean(answers[host]?.answer);

  const chosen = result.reasons.main.status === "down" ? backup : main;
  if (!canBeAsked(chosen)) return null;
  const needed = (answers[chosen].needs ?? []).flatMap((group) => group.any_of.map(({ host }) => companyId(host)));
  const behind = needed.find((host) => host && host !== main && host !== backup && canBeAsked(host));
  return { supplier: company(chosen), behind: behind ? company(behind) : null };
}

/**
 * What `read_result` gives our agents. No free-text note, and no web address. Outside a challenge it
 * includes the page's own reasons, because an agent without them makes up its own.
 */
export function challengeFacts(drill, companies, isRunning) {
  const { question, main, backup, answers, result, names, userNote } = drill;
  const describe = (host) => {
    const answer = answers[host];
    if (!answer?.answer) return { name: names[host] ?? host, answer: "no usable answer" };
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
    ...(!isRunning && reasons(drill)),
  };
}

function reasons(drill) {
  const { because, notes, askNext } = explain(drill);
  const cut = (sentences) => sentences.map((sentence) => sentence.slice(0, MAX_SENTENCE));
  return { why: cut(because), notes: cut(notes), what_to_ask_next: cut(askNext) };
}

const short = (text) => (typeof text === "string" ? text.slice(0, MAX_SUPPLIER_TEXT) : undefined);
