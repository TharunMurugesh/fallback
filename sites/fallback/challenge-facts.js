// @ts-check

import { companyId } from "./core/host.js";
import { knownAnswers } from "./core/reading.js";
import { explain } from "./words.js";

const NEXT_STEP = {
  running: "A challenge is running. Call website_split_note now.",
  idle: 'No challenge is running. Answer only: Press "Challenge this verdict" on the page.',
};
const MAX_SENTENCE = 300;
const MAX_SUPPLIER_TEXT = 80;

/** @typedef {import("./challenge.js").Company} Company */
/** @typedef {import("./challenge.js").Companies} Companies */

export function suppliersToChallenge({ main, backup, answers, result, networks }) {
  const inOrder = result.verdict === "not_needed" ? [main, backup] : [backup, main];
  return inOrder.filter((host) => canBeAsked(host, { answers, networks }));
}

/**
 * @param {{ main: string, backup: string, answers: Record<string, any>, result: any, networks: Record<string, import("./network.js").Network>, names: Record<string, string> }} drill
 * @param {string} [chosen]
 * @returns {Companies | null}
 */
export function whoToChallenge(drill, chosen) {
  const { main, backup, answers, networks, names } = drill;
  const company = (host, name = names[host] ?? host) => ({ host, name, network: networks[host]?.name ?? "" });
  const possible = suppliersToChallenge(drill);
  if (possible.length === 0) return null;
  const supplier = possible.includes(chosen) ? chosen : possible[0];
  const behind = new Map();
  for (const { for: use, any_of } of answers[supplier].needs ?? []) {
    for (const { host: listed, name } of any_of) {
      const host = companyId(listed);
      if (!host || host === main || host === backup || behind.has(host)) continue;
      behind.set(host, { ...company(host, names[host] ?? name), for: use, canBeAsked: canBeAsked(host, drill) });
    }
  }
  return { supplier: company(supplier), behind: [...behind.values()] };
}

const canBeAsked = (host, { answers, networks }) => Boolean(networks[host]) && Boolean(answers[host]?.answer);

/**
 * @param {any} drill
 * @param {Companies | null} companies
 * @param {boolean} isRunning
 * @param {any} [doubts]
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
  if (isRunning && companies) {
    return {
      challenger_next_step: NEXT_STEP.running,
      user_note: userNote,
      supplier: { name: short(companies.supplier.name), service: describe(companies.supplier.host).service },
      companies_behind: companies.behind.map(({ host, name, for: use }) => ({
        name: short(name),
        used_for: short(use),
        service: describe(host).service,
      })),
    };
  }
  return {
    challenger_next_step: isRunning ? NEXT_STEP.running : NEXT_STEP.idle,
    failure: short(question.failure_name),
    lasts_minutes: question.lasts_minutes,
    longest_downtime_user_accepts_minutes: question.accept_minutes,
    result: {
      holds: "The backup stays up",
      not_needed: "The main supplier stays up, so the backup isn't needed",
      fails_too: "The backup goes down too",
      dont_count: "Don't count on this backup",
      not_known: "Not known",
    }[result.verdict],
    main_supplier: describe(main),
    backup: describe(backup),
    user_note: userNote,
    ...reasons(drill, doubts),
  };
}

function reasons(drill, doubts) {
  const said = explain(drill, doubts);
  const { headline, label, forYou, causes, others, rests, because, notes, askNext } = said;
  const cut = (sentences) => sentences.map((sentence) => sentence.slice(0, MAX_SENTENCE));
  return {
    headline_on_the_page: headline,
    will_it_work_for_the_visitor: label ?? forYou,
    why: cut([...causes.map(({ text }) => text), ...others, rests, ...because].filter(Boolean)),
    notes: cut(notes),
    what_to_ask_next: cut(askNext),
  };
}

const short = (text) => (typeof text === "string" ? text.slice(0, MAX_SUPPLIER_TEXT) : undefined);
