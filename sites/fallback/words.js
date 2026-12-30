// @ts-check
// Turns a finished drill into plain sentences. No page and no model, so every sentence can be tested
// in Node. A code from judge.js that has no sentence here is an error, never an empty line.

import { answerProblem } from "./core/answer.js";
import { knownAnswers } from "./core/reading.js";
import { LENGTHS } from "./first-drill.js";

/** @typedef {{ question: any, main: string, backup: string, answers: Record<string, any>, readings?: Record<string, any>, names: Record<string, string>, result: any }} Finished */

const MINUTES_IN_HOUR = 60;

/** 250 -> "4 h 10 min". For times that are compared with each other. */
export function duration(minutes) {
  const hours = Math.floor(minutes / MINUTES_IN_HOUR);
  const rest = minutes % MINUTES_IN_HOUR;
  return [hours > 0 && `${hours} h`, (rest > 0 || hours === 0) && `${rest} min`].filter(Boolean).join(" ");
}

/** 240 -> "4 hours". For the drill's own settings, which are read as a sentence. */
export function inWords(minutes) {
  const [count, unit] = minutes % MINUTES_IN_HOUR === 0 ? [minutes / MINUTES_IN_HOUR, "hour"] : [minutes, "minute"];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** "Not known. Holds if Cloud Y stays up." is a headline and a line under it. */
export function splitHeadline(headline) {
  const end = headline.indexOf(". ");
  return end === -1 ? [headline, ""] : [headline.slice(0, end), headline.slice(end + 2)];
}

/** In the visitor's own time zone. */
export const dateAndTime = (iso) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

/** The whole set-up as one sentence. `name` turns "failure", "main" or "backup" into the company's name. */
export function setupText({ lasts_minutes, accept_minutes }, name) {
  return (
    `${name("failure")} fails for ${inWords(lasts_minutes)}. ${name("main")} is the main supplier and ` +
    `${name("backup")} is the backup. You can accept ${inWords(accept_minutes)} of downtime.`
  );
}

const SETTINGS = {
  failure: "What fails",
  lasts_minutes: "For how long",
  main: "Main supplier",
  backup: "Backup",
  accept_minutes: "Longest downtime you can accept",
};

/**
 * What the card says about a drill that the assistant suggests: the drill as a sentence, what it would
 * change, and each length that was asked for and isn't offered (FR-04).
 * @param {{ setup: any, asked: Record<string, number> }} proposal
 * @param {any} before The set-up on the page now.
 * @param {(setup: any, field: string) => string} nameOf
 */
export function proposalText({ setup, asked }, before, nameOf) {
  const value = (from, field) => (field in LENGTHS ? inWords(from[field]) : nameOf(from, field));
  return {
    drill: setupText(setup, (field) => nameOf(setup, field)),
    changes: Object.entries(SETTINGS)
      .filter(([field]) => setup[field] !== before[field])
      .map(([field, label]) => `${label}: ${value(setup, field)}, instead of ${value(before, field)}`),
    notes: Object.entries(asked).map(
      ([field, minutes]) =>
        `The assistant asked for ${inWords(minutes)}. This page offers ${list(LENGTHS[field].map(inWords))}, so the drill uses ${inWords(setup[field])}.`,
    ),
  };
}

/** The question every company gets. */
export function questionText({ failure_name, failure, lasts_minutes }) {
  return `If ${failure_name} (${failure}) fails for ${inWords(lasts_minutes)}, do you still work?`;
}

/**
 * One company's answer in a few words. `state` is for the mark beside it, which only repeats the words.
 * @returns {{ text: string, state: "good" | "bad" | "none" }}
 */
export function answerInShort(answer, question, host) {
  const problem = answerProblem(answer, question, host);
  if (problem) return { text: pick(PROBLEMS_IN_SHORT, problem), state: "none" };
  const by = answer.from === "user" ? ", by your reading" : "";
  if (answer.answer === "works") return { text: `Keeps working${by}`, state: "good" };
  if (answer.answer === "stops") return { text: `Stops${by}`, state: "bad" };
  const isInTime = answer.back_after_minutes <= question.accept_minutes;
  return { text: `Back after ${duration(answer.back_after_minutes)}${by}`, state: isInTime ? "good" : "bad" };
}

const PROBLEMS_IN_SHORT = {
  "not asked": "Not asked",
  "no answer": "No answer. The site may be down, or may block other sites",
  "no format": "This site doesn't answer drills yet",
  invalid: "Sent an answer that can't be used",
  "another question": "Answered another question",
  unknown: "Doesn't know",
  declined: "Won't say",
  "invalid date": "Gave a review date that isn't valid",
  "out of date": "Last reviewed its answer over a year ago",
  "failed company says it is up": "Is the company that fails, so it can't say it keeps working",
};

const HEADLINES = {
  holds: "Backup holds",
  not_needed: "Backup not needed",
  fails_too: "Backup fails too",
  dont_count: "Don't count on this backup",
  not_known: "Not known",
};
const CONDITIONS = { holds: "Holds", not_needed: "Not needed" };
/** When the verdict rests on something the user entered, it says so first, and never plainly "holds" (FR-58). */
const ON_A_READING = "On your own reading, ";
const HEADLINES_ON_A_READING = {
  holds: "the backup would hold",
  not_needed: "the backup wouldn't be needed",
  fails_too: "the backup would fail too",
  dont_count: "don't count on this backup",
  not_known: "still not known",
};
const CONDITIONS_ON_A_READING = { holds: "Would hold", not_needed: "Wouldn't be needed" };

const NO_DOUBTS = { needs: [], open: [], ruledOut: [], questions: [] };

/**
 * Everything the page says about a verdict. The doubts come from challenges.js. They add to the
 * headline and to what to ask next, and never change `verdict` (FR-62).
 * @param {Finished} drill
 * @param {{ needs: import("./needs.js").Need[], open: any[], ruledOut: any[], questions: { host: string, question: string, hasReply: boolean }[] }} [doubts]
 * @returns {{ verdict: string, isRuledOut: boolean, isUnsettled: boolean, setting: string, inShort: string, headline: string, rests: string, doubtCount: string, doubts: string[], because: string[], notes: string[], askNext: string[] }}
 */
export function explain(drill, doubts = NO_DOUBTS) {
  const finished = { ...drill, answers: knownAnswers(drill) };
  const { question, result } = finished;
  const say = sentences(finished);
  const isOnAReading = result.readings_used.length > 0;
  const condition = result.condition
    ? ` ${(isOnAReading ? CONDITIONS_ON_A_READING : CONDITIONS)[result.condition.verdict]} if ${list(result.condition.companies.map(say.name))} ${result.condition.companies.length === 1 ? "stays" : "stay"} up.`
    : "";
  const outcome = isOnAReading
    ? `${ON_A_READING}${pick(HEADLINES_ON_A_READING, result.verdict)}${holdsIf(finished, say)}`
    : `${pick(HEADLINES, result.verdict)}${onItsWord(finished, say)}${holdsIf(finished, say)}`;
  const { headline, isRuledOut } = afterRulingOut(
    `${outcome}${condition && `.${condition}`}`,
    finished,
    doubts.ruledOut,
    say,
  );
  const count = doubts.open.length;
  const uncovered = doubts.needs.filter(({ status }) => status !== "yes");
  const doubtCount = [
    needCount(uncovered, doubts.needs.length),
    count && `${count} open doubt${count === 1 ? "" : "s"}`,
  ]
    .filter(Boolean)
    .join(". ");
  return {
    verdict: result.verdict,
    isRuledOut,
    isUnsettled: uncovered.length + count + silent(result).length > 0,
    setting: `If ${question.failure_name} fails for ${inWords(question.lasts_minutes)}`,
    inShort: inShort(headline, onItsWord(finished, say), holdsIf(finished, say)),
    headline: withMore(headline, doubtCount),
    rests: restsOn(finished, say),
    doubtCount,
    doubts: [
      ...uncovered.map((need) => {
        const { said, quote, note } = aboutNeed(need, say.name);
        return `"${need.text}": ${said}.${quote && ` "${quote}"`}${note && ` ${note}`}`;
      }),
      ...doubts.open.map((entry) => `${say.name(entry.supplier)} was asked: "${firstQuestion(entry)}"`),
    ],
    because: [
      ...doubts.ruledOut.map(
        (entry) => `You ruled out ${say.name(entry.supplier)} over this: "${firstQuestion(entry)}"`,
      ),
      ...reasons(finished, say),
    ],
    notes: notes(finished, say),
    askNext: [
      ...new Set([
        ...doubts.needs.map((need) => needToSettle(need, say)).filter(Boolean),
        ...doubts.questions.map((open) => toSettle(open, say)),
        ...result.ask_next.map(say.askNext),
        ...result.readings_used.map((host) => `Ask ${say.name(host)} to confirm what you entered.`),
      ]),
    ],
  };
}

/** For the bar, where a phone has room for one line. The headline itself is one click away. */
const inShort = (headline, word, condition) =>
  headline.replace(word, "").replace(condition, condition && ", with a condition");

const isGood = ({ verdict }) => verdict === "holds" || verdict === "not_needed";

/** Good news on a link that no other company has confirmed says whose word it is (BR-18). */
const onItsWord = ({ main, backup, result }, say) =>
  isGood(result) && result.one_sided.length > 0
    ? `, on ${say.name(result.verdict === "holds" ? backup : main)}'s word`
    : "";

/** Good news that hangs on a company that said nothing (BR-21). */
const silent = (result) => (isGood(result) ? result.if_up : []);
const holdsIf = ({ result }, say) => {
  const companies = silent(result);
  return companies.length === 0
    ? ""
    : `, if ${list(companies.map(say.name))} ${companies.length === 1 ? "stays" : "stay"} up`;
};

/** @param {import("./needs.js").Need[]} uncovered @param {number} all */
function needCount(uncovered, all) {
  if (all === 0) return "";
  if (uncovered.length === 0) return all === 1 ? "They say yes to your need" : `They say yes to your ${all} needs`;
  const toRead = uncovered.filter(({ status }) => status === "says so").length;
  const missing = uncovered.length - toRead;
  if (all === 1) return toRead === 1 ? "Their reply to your need is yours to judge" : "Your need isn't covered";
  const count = missing > 0 ? `${missing} of your ${all} needs ${missing === 1 ? "isn't" : "aren't"} covered` : "";
  if (toRead === 0) return count;
  return count ? `${count}, and ${toRead} more to judge yourself` : `${toRead} of your ${all} needs to judge yourself`;
}

/**
 * How far a need got, in words, with the company's own sentence where there is one.
 * @param {import("./needs.js").Need} need
 * @param {(host: string) => string} name
 * @returns {{ label: string, said: string, quote: string, note: string }}
 */
export function aboutNeed({ status, by, quote, note = "" }, name) {
  const who = by === null ? "They" : name(by);
  const [label, said] = pick(
    {
      yes: ["They say yes", `${who} says yes`],
      "says so": ["Read it yourself", `${who} seems to say yes, but code can't check it`],
      no: ["They say no", `${who} says no`],
      depends: ["It depends", quote ? `It depends on more than ${who} said` : `Only ${who} can settle this`],
      "nobody knows": ["Nobody knows", `${who} doesn't know`],
      "not asked": ["Not asked", "Nobody was asked about this"],
      "no reply": ["No reply", `${who} didn't reply`],
      "not worked out": ["Not worked out", `${who} replied, but the challenge ended before our agents had read it`],
    },
    status,
  );
  return { label, said, quote, note };
}

/**
 * What a challenge comes to, in code's words and never in a model's. It says no more than the list of needs
 * does, so it can't call a need met that isn't (FR-69). It is also what the chat remembers.
 * @param {{ note: string, supplier: string, needs: import("./needs.js").Need[], replies: { reply: string | null }[] }} challenge
 * @param {(host: string) => string} name
 */
export function conclusion({ note, supplier, needs, replies }, name) {
  const asked = name(supplier);
  if (!replies.some(({ reply }) => reply !== null)) return `Nobody replied, so nothing is known about ${asked} yet.`;
  const quoted = (some) => list(some.map(({ text }) => `"${text}"`));
  const named = needs.filter(isNeed);
  const [yes, no, toRead] = ["yes", "no", "says so"].map((status) => named.filter((need) => need.status === status));
  const open = named.filter(({ status }) => !["yes", "no", "says so"].includes(status));
  return [
    ...(note === ""
      ? [
          `You named no need, so the first reply shows only what most often stops a new customer of ${asked}. Write how much you send and when, and challenge it again.`,
        ]
      : []),
    ...no.map((need) => `Don't rely on ${asked} for "${need.text}": ${name(need.by ?? supplier)} says no.`),
    ...(open.length > 0
      ? [`Still open: ${quoted(open)}. Settle ${open.length === 1 ? "it" : "each one"} before you rely on ${asked}.`]
      : []),
    ...(toRead.length > 0
      ? [`On ${quoted(toRead)} they seem to say yes, but code can't check it. Read the reply before you rely on it.`]
      : []),
    ...(yes.length > 0 ? [`They say yes to ${quoted(yes)}. Get that in writing.`] : []),
  ].join(" ");
}

function needToSettle({ text, status, by }, say) {
  if (status === "no") return ""; // They have said no, so there is nothing left to ask.
  if (status === "says so") return `Read what ${say.name(by)} said about "${text}". If it is enough, get it in writing`;
  if (status === "yes") return `Get this in writing from ${say.name(by)}: "${text}"`;
  return by === null ? `Ask about this yourself: "${text}"` : `Ask ${say.name(by)} yourself: "${text}"`;
}

/** Only a supplier that the verdict says stays up can be called up. A backup that fails can't. */
function afterRulingOut(headline, { main, backup, result }, ruledOut, say) {
  const suppliers = [...new Set(ruledOut.map((entry) => entry.supplier))];
  const staysUp = { holds: backup, not_needed: main }[result.verdict];
  if (suppliers.length === 0) return { headline, isRuledOut: false };
  if (suppliers.includes(staysUp)) {
    const isOnAReading = result.readings_used.length > 0;
    const who = staysUp === main ? say.name(main) : isOnAReading ? "it" : "It";
    const says = isOnAReading ? "would stay up" : "stays up";
    const start = isOnAReading ? ON_A_READING : "";
    return { headline: `${start}${who} ${says}, but you ruled it out`, isRuledOut: true };
  }
  return { headline: withMore(headline, `You ruled out ${list(suppliers.map(say.name))}`), isRuledOut: false };
}

const withMore = (headline, more) => (more ? `${headline.replace(/\.$/, "")}. ${more}` : headline);

/** The first question of a challenge names the gap. A second one only follows it up. */
const firstQuestion = ({ replies, notAsked }) => [...replies, ...notAsked][0].question;

const toSettle = ({ host, question, hasReply }, say) =>
  hasReply
    ? `Get this in writing from ${say.name(host)}: "${question}"`
    : `Ask ${say.name(host)} yourself: "${question}"`;

/** Why. The first sentence is the one that settled it. */
function reasons({ question, main, backup, result }, say) {
  const { main: mainSide, backup: backupSide } = result.reasons;
  const accepted = inWords(question.accept_minutes);
  switch (result.verdict) {
    case "not_needed":
      return [`${say.claim(main)}, and the companies it needs back that up.`, `You accept ${accepted} of downtime.`];
    case "holds":
      return [
        `${say.claim(backup)}, and the companies it needs back that up.`,
        ...(mainSide.status === "down" ? [`${say.claim(main)}, so you would need the backup.`] : []),
      ];
    case "fails_too":
      return [`${say.claim(backup)}. ${say.claim(main)}.`, `You accept ${accepted} of downtime.`];
    case "dont_count":
      if (backupSide.status === "down") return [`${say.claim(backup)}. You accept ${accepted}.`];
      return [
        `${say.disagreement(backupSide)}.`,
        `${say.claim(backup)}, so ${say.isRead(backup) ? "that" : "its answer"} doesn't add up.`,
      ];
    default:
      return [
        ...(backupSide.status === "unclear" ? [say.unclear(backup, backupSide)] : []),
        ...(mainSide.status === "unclear" ? [say.unclear(main, mainSide)] : [`${say.claim(main)}.`]),
      ];
  }
}

/**
 * One other failure that would hit a supplier, and whose word that is (FR-36).
 * @param {import("./core/next-failures.js").NextFailure} next
 * @param {(host: string) => string} nameOf
 * @param {(host: string) => boolean} isRead Whether the user entered a company's list.
 */
export function nextFailureText({ hits, because }, nameOf, isRead) {
  const everyoneWhoSpoke = because.flatMap(({ supplier, through }) => [supplier, ...through]);
  const partly = everyoneWhoSpoke.every(isRead) ? "" : " partly";
  const byReading = everyoneWhoSpoke.some(isRead) ? ` This rests${partly} on what you entered.` : "";
  const isDirect = because.every(({ through }) => through.length === 0);
  const whom = { both: "both suppliers", backup: "the backup", main: "the main supplier" }[hits];
  if (hits === "both" && isDirect && !byReading) {
    return { effect: `Would hit ${whom}`, why: "Both suppliers say they need it." };
  }
  const isListed = because.some(({ supplier }) => isRead(supplier));
  const ask = isListed
    ? ` Ask ${list(because.map(({ supplier }) => nameOf(supplier)))} what happens to them if it fails. The messages below do.`
    : "";
  const why = because.map(({ supplier, through }) => {
    const needs =
      through.length === 0
        ? "it"
        : `${through.map(nameOf).join(" or ")}, which ${through.length === 1 ? "needs" : "need"} it`;
    return `${nameOf(supplier)} needs ${needs}.`;
  });
  return { effect: `Would hit ${whom}`, why: `${why.join(" ")}${byReading}${ask}` };
}

/** Whose word good news rests on besides the supplier's, and who says that they work together (FR-27). */
function restsOn({ question, main, backup, result }, say) {
  const { verdict, based_on, one_sided } = result;
  if (verdict !== "holds" && verdict !== "not_needed") return "";
  const supplier = verdict === "holds" ? backup : main;
  const others = based_on.filter((company) => company !== supplier && company !== question.failure);
  if (others.length === 0) return "";
  const start = `Rests on ${list(others.map((company) => `${say.name(company)} (${company})`))}.`;
  if (one_sided.length === 0)
    return `${start} Both sites say so. We can't tell who runs them, so check that this address is really theirs.`;
  // Never "only the backup uses it": both suppliers can need it, and a line below says so (FR-91).
  const whom = list(one_sided.map(say.name));
  if (say.isRead(supplier)) return `${start} You say that it uses ${whom}, and nobody has confirmed that.`;
  const who = say.name(supplier);
  return `${start} ${who} says it uses ${whom}, and ${whom} ${one_sided.length === 1 ? "hasn't" : "haven't"} confirmed that.`;
}

/** What the verdict rests on, what it leaves out, and any warning. */
function notes({ question, main, backup, result }, say) {
  const isGoodNews = result.verdict === "holds" || result.verdict === "not_needed";
  // The failed company is never asked. The drill itself says how long it is down.
  const whoSpoke = result.based_on.filter((company) => company !== question.failure);
  const restsOnTheFailure = whoSpoke.length < result.based_on.length;
  const settledBy = result.verdict === "holds" ? backup : main;
  const [read, said] = [true, false].map((isRead) => whoSpoke.filter((host) => say.isRead(host) === isRead));
  const basis = [
    ...(said.length > 0 ? [`on what ${list(said.map(say.name))} ${said.length === 1 ? "says" : "say"}`] : []),
    ...(read.length > 0 ? [`on what you entered about ${list(read.map(say.name))}`] : []),
    ...(restsOnTheFailure ? [`on ${question.failure_name} being back after ${inWords(question.lasts_minutes)}`] : []),
  ];
  return [
    ...result.warnings.map((warning) => say.warning(warning, result)),
    ...result.unchecked.map(
      ({ company, needs }) => `${say.name(company)} also needs ${say.name(needs)}, which we couldn't confirm.`,
    ),
    ...(result.shared.length > 0 ? [`Both suppliers need ${list(result.shared.map(say.name))}.`] : []),
    ...(isGoodNews
      ? [
          `This rests ${basis.join(", and ")}. The list of companies came from ${say.isRead(settledBy) ? "you" : say.name(settledBy)}.`,
        ]
      : []),
    ...(result.verdict === "holds"
      ? ["This means it stays up. It doesn't cover how much load it can take, or how long you take to switch."]
      : []),
  ];
}

/** The building blocks, with this drill's names filled in. */
function sentences({ question, answers, names }) {
  const name = (id) => (id === question.failure ? question.failure_name : (names[id] ?? id));
  const failure = `${question.failure_name} fails for ${inWords(question.lasts_minutes)}`;

  /** Whether it is the user who says so, and not the company. */
  const isRead = (id) => answers[id]?.from === "user";

  /** What a company with a usable answer says about itself, or what the user read about it. */
  const claim = (id) => {
    const { answer, back_after_minutes } = answers[id];
    if (isRead(id)) {
      if (answer === "works") return `${name(id)} keeps working by your reading`;
      if (answer === "stops") return `${name(id)} stops by your reading`;
      return `${name(id)} is back after ${duration(back_after_minutes)} by your reading`;
    }
    if (answer === "works") return `${name(id)} says it keeps working`;
    if (answer === "stops") return `${name(id)} says it stops`;
    return `${name(id)} says it is back after ${duration(back_after_minutes)}`;
  };

  const disagreement = ({ disagrees }) =>
    list(
      disagrees.map(({ company, back_after_minutes }) => {
        if (company === question.failure) return `${name(company)}, which it needs, is the company that fails`;
        const outcome = back_after_minutes === null ? "stops" : `will be down for ${duration(back_after_minutes)}`;
        return `${name(company)}, which it needs, ${isRead(company) ? `${outcome} by your reading` : `says it ${outcome}`}`;
      }),
    );

  const unclear = (id, side) => {
    if (isRead(id) && side.reason === "names no company it needs") {
      return `You didn't enter which companies ${name(id)} needs.`;
    }
    const problem = SUPPLIER_PROBLEMS[side.reason];
    if (problem) return problem(name(id));
    if (side.reason === "a needed company is not confirmed") {
      return `${claim(id)}, but we couldn't confirm every company it needs.`;
    }
    // The other reasons all say who disagrees, except a switch between companies that is too slow.
    const known = ["contradicted", "doesn't add up", "says it is up before something it needs"];
    if (!known.includes(side.reason)) throw new Error(`No sentence for "${side.reason}"`);
    if (side.disagrees.length === 0)
      return `${claim(id)}, but switching between the companies it needs takes too long.`;
    return `${claim(id)}, but that doesn't add up: ${disagreement(side)}.`;
  };

  const warning = ({ code, company, ...more }, result) => {
    switch (code) {
      case "two sites use one name":
        return `Two sites use the name ${more.name}: ${list(more.sites)}. We can't tell that ${company} is the real one, so its word doesn't count.`;
      case "on the supplier's own site":
        return `${name(company)} (${company}) is on ${name(more.supplier)}'s own site, so it can't back up what ${name(more.supplier)} says.`;
      case "name mixes two alphabets":
        return `The name ${name(company)} (${company}) has letters of two alphabets in one word, which can pass for another company's name. So its word doesn't count.`;
      case "backup is down":
        return `This backup wouldn't have helped: ${claim(company)}.`;
      case "backup is unclear":
        return `Don't rely on this backup yet. ${unclear(company, result.reasons.backup)}`;
      case "main supplier not confirmed":
        return `We couldn't confirm whether the main supplier fails. Either way, ${result.readings_used.length > 0 ? "the backup would hold by your reading." : "the backup says it works, and so do the companies it needs."}`;
      case "doesn't say where it runs":
        if (isRead(company)) return `Check whether ${name(company)} runs on its own servers. You didn't enter that.`;
        return `${name(company)} doesn't say whether it runs on its own servers.`;
      case "leaves out companies it needs":
        return `${name(company)} says it needs more companies than it lists. One of them could fail too.`;
      case "you chose not to ask":
        return `You chose not to ask ${name(company)}, so it counts as not confirmed.`;
      default:
        throw new Error(`No sentence for "${code}"`);
    }
  };

  const askNext = ({ company, reason, needed_by }) => pick(NEXT_STEPS, reason)(name(company), failure, name(needed_by));
  return { name, isRead, claim, disagreement, unclear, warning, askNext };
}

/** A supplier whose answer can't be used at all. */
const SUPPLIER_PROBLEMS = {
  "not asked": (name) => `You chose not to ask ${name}.`,
  "no answer": (name) => `${name} didn't answer.`,
  "no format": (name) => `${name}'s site doesn't answer drills yet.`,
  invalid: (name) => `${name} sent an answer that can't be used.`,
  "another question": (name) => `${name} answered another question.`,
  unknown: (name) => `${name} says it doesn't know.`,
  declined: (name) => `${name} won't say.`,
  "invalid date": (name) => `${name} gave a review date that isn't valid.`,
  "out of date": (name) => `${name} last reviewed its answer over a year ago.`,
  "failed company says it is up": (name) => `${name} is the company that fails, so it can't also keep working.`,
  "names no company it needs": (name) => `${name} doesn't say which companies it needs.`,
  "leaves out companies it needs": (name) => `${name} says it needs more companies than it lists.`,
};

const askDirectly = (name, failure) => `Ask ${name} directly what happens to its service if ${failure}.`;
const askHowItCopes = (name) => `Ask ${name} how it stays up when a company it needs is down.`;
const askForAFix = (name) => `Tell ${name} that its drill answer can't be used, and ask for a corrected one.`;
/** What to do about each gap (BR-3). */
const NEXT_STEPS = {
  "not asked": (name) => `Run the drill again and ask ${name}.`,
  "no answer": askDirectly,
  "no format": askDirectly,
  unknown: askDirectly,
  declined: askDirectly,
  invalid: askForAFix,
  "another question": askForAFix,
  "invalid date": askForAFix,
  "failed company says it is up": askForAFix,
  "out of date": (name) => `Ask ${name} to review its answer. It is over a year old.`,
  "names no company it needs": (name) => `Ask ${name} which companies it can't run without.`,
  "leaves out companies it needs": (name, failure) =>
    `Ask ${name} which companies its list leaves out, and whether it stays up if ${failure}.`,
  contradicted: askHowItCopes,
  "doesn't add up": askHowItCopes,
  "says it is up before something it needs": askHowItCopes,
  "something it needs is not confirmed": (name) => `Ask ${name} about the companies it needs itself.`,
  "its name is like the failed company's": (name, failure) =>
    `Ask whether ${name} is the same company as the one that fails. The drill is: ${failure}.`,
  "another site uses its name": (name, _, supplier) =>
    `Ask ${supplier} for the web address of the ${name} that it uses.`,
  "its name mixes two alphabets": (name, _, supplier) =>
    `Ask ${supplier} for the web address of the ${name} that it uses, and type the name yourself.`,
  "it is on the supplier's own site": (name, _, supplier) =>
    `Ask ${supplier} which company outside its own site runs ${name}.`,
};

function pick(table, code) {
  if (!Object.hasOwn(table, code)) throw new Error(`No sentence for "${code}"`);
  return table[code];
}

/** "A", "A and B", "A, B and C". */
export function list(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** Where the visitor read something. The keys are SOURCES in core/reading.js. */
export const SOURCES_IN_WORDS = {
  contract: "In a contract",
  call: "In a call or an email",
  "public page": "On a public page",
  other: "Somewhere else",
};

/** Why a typed web address can't be used. */
export function addressProblem(problem) {
  return pick(ADDRESS_PROBLEMS, problem);
}
const ADDRESS_PROBLEMS = {
  empty: "Type its web address, such as supplier.example.",
  "not an address": "That isn't a web address. It should look like supplier.example.",
  "not https": "That address starts with http. Fallback only asks sites that use https.",
  "has a folder":
    "Fallback can ask only the root of a site, not a folder in it. The address above is now the root. If that is the right company, go on.",
  "not public": "Only a public website can be used, not an IP address, a port or a name on a private network.",
};

/** What to say when a run failed on this page's side. No company is blamed for it. @param {"offline" | "error"} kind */
export function ownFault(kind) {
  return pick(OWN_FAULTS, kind);
}
const OWN_FAULTS = {
  offline: {
    title: "This page has no connection",
    text: "So we can't say anything about the companies, and there is no verdict for that run. Check your internet connection, then run the drill again.",
  },
  error: {
    title: "Something went wrong on this page",
    text: "So there is no verdict for that run. Try running the drill again.",
  },
};

/** Why the drill as set up can't start. */
export function setupProblemText(problem) {
  return problem ? pick(SETUP_PROBLEMS, problem) : "";
}
const SETUP_PROBLEMS = {
  "choose two different suppliers": "The main supplier and the backup are the same. Choose two different companies.",
  "the failure is one of the suppliers":
    "The company that fails is also one of your suppliers, so it would be down anyway. Choose something that both could depend on.",
  "the failure is made up":
    'That company is made up, and your suppliers are real. On the Drill tab, choose a real company under "What fails".',
};

const STOPS = {
  allowance: "Stopped: the free AI is used up for now.",
  "too few calls": "The free AI has too little left for a challenge right now, so nobody was asked.",
  time: "Stopped: the agents took longer than 90 seconds.",
  calls: "Stopped: the agents called the AI model too many times.",
  model: "Stopped: the free AI model isn't answering right now.",
  unreachable: "The free AI model can't be reached right now, so nobody was asked.",
  user: "Stopped, because you asked for it or ran another drill.",
};
const KEY_PROBLEMS = {
  401: "Your AI provider didn't accept the key. Check it, or delete it to use the free model.",
  402: "Your account at the AI provider is out of credit. Add credit there, or delete the key to use the free model.",
  403: "Your AI provider refused the request. Check that the key may use this model, or delete it to use the free model.",
  429: "Your AI provider's limit is reached. Wait a minute and try again, or delete the key to use the free model.",
};

/**
 * Why a challenge ended early, and what helps. Both are empty when it ended by itself.
 * @param {{ stopped: string | null, error: { status?: number, message: string } | null }} outcome
 * @returns {{ text: string, help: "" | "free model" | "own key" }}
 */
export function whyItStopped({ stopped, error }) {
  if (!stopped) return { text: "", help: "" };
  if (stopped === "error") {
    const known = KEY_PROBLEMS[error?.status];
    return {
      text: known ?? `Something went wrong: ${error?.message ?? "no reason given"}`,
      help: known ? "own key" : "free model",
    };
  }
  const isUsedUp = stopped === "allowance" || stopped === "too few calls";
  const text = `${pick(STOPS, stopped)}${isUsedUp ? " It usually comes back within a day." : ""}`;
  return { text, help: isUsedUp || stopped === "model" || stopped === "unreachable" ? "free model" : "" };
}

/** What to ask by hand when no agent can (FR-65). The format has no field for either one. */
export function askYourself(name) {
  return [
    `Ask ${name} how much a new standby customer can use on the first day.`,
    `Ask ${name} what has to happen, and at what hours, before it can take over.`,
  ];
}

/** "@cf/google/gemma-4-26b-a4b-it" -> "gemma-4-26b-a4b-it". */
export function modelName(id) {
  return id.split("/").at(-1);
}

/**
 * Why an amount wasn't compared (FR-81). A short peak isn't an hour of traffic, so this shows the sum and leaves
 * the answer open.
 * @param {{ needed: number, per: string, converted: number, offered: number, offeredPer: string }} units
 */
export function unitsDiffer({ needed, per, converted, offered, offeredPer }) {
  const rate = (value, unit) =>
    `${Number(value.toPrecision(3)).toLocaleString("en-US")} ${unit === "hour" ? "an" : "a"} ${unit}`;
  const sum =
    converted > needed
      ? `${rate(needed, per)} would be ${rate(converted, offeredPer)}, if it lasted that long`
      : `${rate(needed, per)} is about ${rate(converted, offeredPer)} on average, and more at a busy moment`;
  return `The units differ: ${sum}. They say ${rate(offered, offeredPer)}. Ask which limit applies to you.`;
}

/**
 * Why the amounts of two companies weren't added (FR-98).
 * @param {{ offered: number, added: number }} amounts The supplier's own, and what the company behind it can add.
 */
export function mayOverlap({ offered, added }) {
  const [own, more] = [offered, added].map((value) => value.toLocaleString("en-US"));
  return `Nobody said that their ${own} is separate from the ${more} that the company behind them can add. If it is part of that, there isn't enough. Ask whether it is already set aside for them.`;
}

/** What our agents ask when the visitor wrote no note. */
export const WITHOUT_A_NOTE = "What most often stops a new standby customer";

/** Whether a line is something the firm needs, and not the open question that stands in for a missing note. */
export const isNeed = ({ text }) => text !== WITHOUT_A_NOTE;
