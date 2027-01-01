// @ts-check

import { isReadInFull, proofOf, setAsideFor } from "./proof.js";
import {
  amountsIn,
  canBeYes,
  DOESNT_KNOW,
  differentUnits,
  findSentence,
  handsOver,
  hangs,
  hasTimesOf,
  hoursFor,
  isAbout,
  isHowSoon,
  keyWords,
  kindsIn,
  LIMIT,
  largestAmount,
  normal,
  offeredFor,
  openingHours,
  SAYS_NO,
  sentencesOf,
  timesIn,
  tokensOf,
  tooLongAWait,
  waitsIn,
} from "./terms.js";
import { mayOverlap, unitsDiffer, WITHOUT_A_NOTE } from "./words.js";

export const MAX_QUESTION = 300;
const ASK_HOURS = " At which hours can you switch a new customer on?";
const ASK_WAIT = " What is the longest wait for a new customer?";
const ASK_SET_ASIDE = " Is that amount already set aside for you at the company you rely on?";
const TAKES_DAYS =
  /\b(?:in|within|takes?) (?:about |around |up to )?(?:\d+|an?|one|two|three|four|five|six|seven|ten) (?:working |business )?(?:days?|weeks?|months?)\b/;
const MAX_FACT = 300;
const FINDINGS = ["yes", "no", "depends", "nobody knows"];

/** @typedef {"yes" | "says so" | "no" | "depends" | "nobody knows" | "not asked" | "no reply" | "not worked out"} Status */
/** @typedef {{ text: string, status: Status, by: string | null, quote: string, note?: string, isUnpublished?: boolean, isPublished?: true, isMisquoted?: true }} Need */
/** @typedef {{ start: number, end: number }} Span */

export class Needs {
  /** @type {string[]} */
  leftOut = [];
  #note;
  /** @type {string[]} */
  #texts = [];
  /** @type {Map<string, { question: string, reply: string | null }>} */
  #companies = new Map();
  /** @type {Map<string, string>} */
  #published = new Map();
  /** @type {{ host: string, needs: Set<number> } | null} */
  #passedOn = null;
  /** @type {Map<number, { status: string, quote: string }>} */
  #findings = new Map();

  #failure;
  #names;
  #reliesOnOthers;

  /**
   * @param {string} note
   * @param {string} [failure]
   * @param {string[]} [names]
   * @param {boolean} [reliesOnOthers]
   */
  constructor(note, failure = "", names = [], reliesOnOthers = false) {
    this.#note = note.trim();
    this.#failure = failure;
    this.#names = names;
    this.#reliesOnOthers = reliesOnOthers;
    this.split([]);
  }

  /** @param {unknown} parts */
  split(parts) {
    const added = this.#failure ? [this.#withoutTheFailed] : [];
    if (this.#note === "") {
      this.#texts = [WITHOUT_A_NOTE, ...added];
      return;
    }
    const { needs, leftOut } = splitNote(this.#note, strings(parts));
    this.#texts = [...needs, ...added];
    this.leftOut = leftOut;
  }

  get #withoutTheFailed() {
    return `switch us on while ${this.#failure} is down`;
  }

  isAboutTheFailure(text) {
    return this.#failure !== "" && text === this.#withoutTheFailed;
  }

  get question() {
    if (this.#note === "") {
      const alsoAsk = this.#failure ? ` And can you ${this.#withoutTheFailed}?` : "";
      return `${WITHOUT_A_NOTE} from using your service?${alsoAsk}`;
    }
    let question = "For a new standby customer: can you do each of these? ";
    const inPlainWords = [
      this.#texts.some((text) => kindsIn(text).includes("when")) ? ASK_HOURS : "",
      this.#texts.some(isHowSoon) ? ASK_WAIT : "",
    ].join("");
    const ending = inPlainWords && `.${inPlainWords}`;
    const fits = [];
    for (const text of this.#texts) {
      if (`${question}${[...fits, text].join("; ")}${ending}`.length <= MAX_QUESTION) fits.push(text);
    }
    question += `${fits.join("; ")}${ending}`;
    const alsoAsk = ending ? ASK_SET_ASIDE : `.${ASK_SET_ASIDE}`;
    const isUseful = this.#reliesOnOthers && fits.some((text) => kindsIn(text).includes("amount"));
    return isUseful && question.length + alsoAsk.length <= MAX_QUESTION ? question + alsoAsk : question;
  }

  /**
   * @param {string} host
   * @param {string} question
   */
  asked(host, question) {
    this.#companies.set(host, { question, reply: null });
  }

  /**
   * @param {string} host
   * @param {string} reply
   */
  replied(host, reply) {
    const company = this.#companies.get(host);
    if (company) company.reply = reply;
  }

  /**
   * @param {string} host
   * @param {string[]} facts
   */
  publishes(host, facts) {
    const sentences = facts.map((fact) => fact.trim()).filter((fact) => fact !== "" && fact.length <= MAX_FACT);
    this.#published.set(host, sentences.map((fact) => (/[.!?]$/.test(fact) ? fact : `${fact}.`)).join(" "));
  }

  /**
   * @param {string} host
   * @param {unknown} needs
   * @param {string} [job]
   * @returns {boolean}
   */
  passOn(host, needs, job = "") {
    if (!this.handsOver(job)) return false;
    const passedOn = new Set(Array.isArray(needs) ? needs.map(Number) : []);
    const jobWords = keyWords(job);
    const reply = this.#firstReply;
    const conditions = sentencesOf(reply).filter(
      (sentence) => hangs(sentence) && keyWords(sentence).some((word) => jobWords.includes(word)),
    );
    this.#texts.forEach((text, index) => {
      const hasAnswer =
        kindsIn(text) === "amount" &&
        sentencesOf(reply).some((one) => !hangs(one) && largestAmount(one) > 0 && isAbout(one, text, this.#names));
      const isLeftOpen = (sentence) =>
        isAbout(sentence, text, this.#names) && (!hasAnswer || ON_AMOUNTS.test(sentence));
      if (conditions.some(isLeftOpen)) passedOn.add(index + 1);
      if (this.isAboutTheFailure(text) || this.#tooLongAWait(reply, text) || this.#isCovered(text, reply))
        passedOn.delete(index + 1);
    });
    this.#passedOn = { host, needs: passedOn };
    return true;
  }

  handsOver(job) {
    return sentencesOf(this.#firstReply).some((sentence) => handsOver(sentence, job));
  }

  get #firstReply() {
    return [...this.#companies.values()][0]?.reply ?? "";
  }

  #tooLongAWait(reply, text) {
    return tooLongAWait(reply, text, this.#failure);
  }

  #isCovered(text, reply) {
    const isEnough = (one) => isAbout(one, text, this.#names) && canBeYes(one, text, 0);
    return kindsIn(text) === "amount" && sentencesOf(reply).some(isEnough);
  }

  /** @returns {string[]} */
  get stillToAsk() {
    const supplier = [...this.#companies].find(([host]) => host !== this.#passedOn?.host)?.[1];
    return this.#texts
      .filter((_, index) => this.#passedOn?.needs.has(index + 1))
      .map((text) => {
        if (kindsIn(text) === "when") return `your opening hours, and whether they cover ${timesIn(text)}`;
        const already = offeredFor(supplier?.reply ?? "", text, this.#names);
        const [needed] = amountsIn(text).sort((one, other) => other.value - one.value);
        const missing = (needed?.value ?? 0) - already;
        if (!needed || already === 0 || missing <= 0) return text;
        return text.replace(needed.text, `${missing.toLocaleString("en-US")} more`);
      });
  }

  /** @param {unknown} findings */
  report(findings) {
    for (const finding of Array.isArray(findings) ? findings : []) {
      const { need, status, quote } = finding ?? {};
      if (!this.#texts[need - 1] || !FINDINGS.includes(status)) continue;
      this.#findings.set(need, { status, quote: typeof quote === "string" ? quote : "" });
    }
  }

  /** @returns {Need[]} */
  get list() {
    return this.#texts.map((text, index) => ({ text, ...this.#statusOf(text, index + 1) }));
  }

  /** @returns {Omit<Need, "text">} */
  #statusOf(text, number) {
    const behind = this.#passedOn?.needs.has(number) ? this.#passedOn.host : null;
    const [first, supplier] = [...this.#companies].find(([host]) => host !== this.#passedOn?.host) ?? [null, null];
    if (!supplier || !isAskedIn(supplier.question, text)) return none("not asked", null);
    if (supplier.reply === null) return none("no reply", first);

    const decider = behind ? this.#companies.get(behind) : supplier;
    const by = behind ?? first;
    if (!decider || (behind && !hasTimesOf(text, decider.question))) return none("depends", by);

    const finding = this.#findings.get(number) ?? this.#forgotten(text, decider.reply);
    const isOpen = this.#findings.size > 0 && (!finding || finding.status === "nobody knows");
    const published = decider.reply !== null && by ? this.#publishedOn(text, by) : null;
    const isMisquoted = finding && decider.reply !== null && findSentence(decider.reply, finding.quote) === null;
    if (published && (isOpen || (isMisquoted && published.status === "no")))
      return { ...published, by, isPublished: true };
    if (behind && (decider.reply === null || finding?.status === "nobody knows")) {
      const own = this.#ownWordsOn(text, supplier.reply);
      if (own) return { status: "depends", by: first, quote: own };
    }
    if (decider.reply === null) return none("no reply", by);
    if (!finding) return none("not worked out", by);
    const found = findSentence(decider.reply, finding.quote);
    const quote = found?.text ?? "";
    if (this.isAboutTheFailure(text))
      return { ...this.#withoutTheFailedCompany(finding.status, quote, decider.reply), by };
    const tooLong = this.#tooLongAWait(decider.reply, text);
    if (tooLong) return { status: "no", by, quote: tooLong };
    const hours = kindsIn(text) === "when" ? hoursFor(decider.reply, text) : null;
    const hasProof = found && finding.status === "no" && isAbout(found.text, text, this.#names);
    if (hours?.status === "no" && finding.status !== "yes" && !hasProof)
      return { status: "no", by, quote: hours.quote };
    if (finding.status === "nobody knows") return { status: "nobody knows", by, quote };
    const tooLittle =
      behind && finding.status !== "yes" ? this.#tooLittleTogether(text, supplier.reply, decider.reply) : null;
    if (tooLittle) return { status: "no", by, quote: tooLittle };
    if (finding.status !== "yes" && found && !isAbout(found.text, text, this.#names)) {
      const doubt = sentencesOf(decider.reply).find(
        (one) => DOESNT_KNOW.test(normal(one)) && isAbout(one, text, this.#names),
      );
      if (doubt) return { status: "nobody knows", by, quote: doubt.trim() };
    }
    if (!found) return { ...none("depends", by), isMisquoted: true };
    const already = behind ? setAsideFor(supplier.reply, text, this.#names) : 0;
    const units = finding.status === "yes" || finding.status === "no" ? differentUnits(found.text, text) : null;
    const isEnough = units !== null && units.offered >= units.converted && !SAYS_NO.test(normal(found.text));
    const worth = (sentence, own = already) =>
      proofOf(sentence, text, decider.reply ?? "", own, this.#names, this.#texts, this.#takenBy(number));
    const offered = behind ? offeredFor(supplier.reply, text, this.#names) : 0;
    if (offered > already && worth(found.text) === "depends" && worth(found.text, offered) !== "depends") {
      const note = mayOverlap({ offered, added: largestAmount(found.text) });
      return { status: "depends", by: first, quote: this.#ownWordsOn(text, supplier.reply), note };
    }
    if (finding.status === "no" && canCompare(found.text, text) && worth(found.text) !== "depends") {
      return { status: worth(found.text) === "yes" ? "says so" : "depends", by, quote };
    }
    if (finding.status === "no" && isAbout(found.text, text, this.#names) && !isEnough)
      return { status: "no", by, quote };
    if (finding.status === "yes") {
      const status = worth(found.text);
      if (status === "yes") return { status, by, quote };
      const isPlainYes = !hangs(found.text) && !SAYS_NO.test(normal(found.text));
      if (isPlainYes && hours?.status === "yes") return { status: worth(hours.quote), by, quote: hours.quote };
      if (status === "says so") return { status, by, quote };
    }
    return { status: "depends", by, quote, ...(units && { note: unitsDiffer(units) }) };
  }

  /** @returns {{ status: "no" | "says so", quote: string } | null} */
  #publishedOn(text, host) {
    const facts = this.#published.get(host) ?? "";
    if (facts === "" || this.isAboutTheFailure(text)) return null;
    const tooLong = this.#tooLongAWait(facts, text);
    if (tooLong) return { status: "no", quote: tooLong };
    const kind = kindsIn(text);
    if (kind === "when") {
      const hours = hoursFor(facts, text);
      if (hours) return { status: hours.status === "no" ? "no" : "says so", quote: hours.quote };
    }
    if (kind !== "when" && kind !== "amount") return null;
    const isEnough = (one) => isAbout(one, text, this.#names) && canBeYes(one, text, 0);
    const enough = sentencesOf(facts).find(isEnough);
    return enough ? { status: "says so", quote: enough.trim() } : null;
  }

  #tooLittleTogether(text, own, reply) {
    const needed = largestAmount(text);
    if (kindsIn(text) !== "amount" || needed === 0 || own === null) return null;
    const [ours, theirs] = [own, reply].map((one) => offeredFor(one, text, this.#names));
    if (ours === 0 || theirs === 0 || ours + theirs >= needed) return null;
    const about = sentencesOf(reply).filter((one) => largestAmount(one) > 0 && isAbout(one, text, this.#names));
    const isPlain = about.length === 1 && amountsIn(about[0]).length === 1 && !hangs(about[0]);
    return isPlain ? about[0].trim() : null;
  }

  #takenBy(number) {
    return [...this.#findings].flatMap(([other, { status, quote }]) => {
      if (other === number || (status === "yes" && !hangs(quote))) return [];
      const replies = [...this.#companies.values()].map(({ reply }) => reply ?? "");
      return replies.flatMap((reply) => sentencesOf(findSentence(reply, quote)?.text ?? ""));
    });
  }

  #forgotten(text, reply) {
    if (this.#findings.size === 0) return null;
    const isAboutIt = (sentence) =>
      this.isAboutTheFailure(text)
        ? normal(sentence).includes(normal(this.#failure))
        : isAbout(sentence, text, this.#names);
    const known = sentencesOf(reply).filter((sentence) => !DOESNT_KNOW.test(normal(sentence)));
    const quote = this.#tooLongAWait(reply, text) ?? known.find(isAboutIt);
    return quote ? { status: "depends", quote } : null;
  }

  #ownWordsOn(text, reply) {
    const known = sentencesOf(reply).filter((sentence) => !DOESNT_KNOW.test(normal(sentence)));
    return (known.find((sentence) => isAbout(sentence, text, this.#names)) ?? "").trim();
  }

  /** @returns {{ status: Status, quote: string, isMisquoted?: true }} */
  #withoutTheFailedCompany(status, quote, reply) {
    const namesIt = (text) => normal(text).includes(normal(this.#failure));
    if (status === "nobody knows" || !namesIt(quote)) {
      const missed = sentencesOf(reply).find((text) => namesIt(text) && !DOESNT_KNOW.test(normal(text)));
      if (missed) return { status: "depends", quote: missed.trim() };
      if (status === "nobody knows") return { status, quote };
      return { status: "depends", quote, ...(quote === "" && { isMisquoted: true }) };
    }
    const rest = normal(quote).replace(
      new RegExp(`\\b(?:when|whenever|once|after) (?=${escaped(normal(this.#failure))})`, "g"),
      "",
    );
    const isLimited = hangs(rest) || openingHours(quote) !== null || TAKES_DAYS.test(rest);
    if (status === "no") return { status, quote };
    if (status !== "yes" || isLimited || SAYS_NO.test(normal(quote))) return { status: "depends", quote };
    const isRead = isReadInFull(quote, this.#withoutTheFailed, [this.#failure, ...this.#names]);
    return { status: isRead ? "yes" : "says so", quote };
  }
}

const canCompare = (sentence, need) =>
  largestAmount(need) > 0 ? largestAmount(sentence) > 0 : LIMIT.test(need) && waitsIn(sentence).length > 0;

/**
 * @param {Status} status
 * @param {string | null} by
 */
const none = (status, by) => ({ status, by, quote: "" });

const strings = (value) => (Array.isArray(value) ? value.filter((part) => typeof part === "string") : []);

function splitNote(note, parts) {
  const clauses = clausesOf(note);
  const tokens = tokensOf(note);
  const inside = (span, token) => token.start >= span.start && token.end <= span.end;
  const isMixed = (span) => new Set(tokens.filter((token) => inside(span, token)).map(({ kind }) => kind)).size === 2;
  const covers = (span, token) => inside(span, token) && !(token.kind === "when" && isMixed(span));

  /** @type {Span[]} */
  const needs = [];
  const add = (span) => {
    if (!needs.some(({ start, end }) => start === span.start && end === span.end)) needs.push(span);
  };
  for (const span of parts.map((part) => find(note, part)).filter((found) => found !== null)) {
    const own = clauses.filter((clause) => clause.start >= span.start && clause.end <= span.end);
    const around = clauses.find((clause) => inside(clause, span));
    const isOnlyALimit = keyWords(note.slice(span.start, span.end).replace(LIMIT, "")).length === 0;
    if (isMixed(span) && own.length > 1) own.forEach(add);
    else add(isOnlyALimit && LIMIT.test(note.slice(span.start, span.end)) && around ? around : span);
  }
  if (needs.length === 0) {
    const says = (clause) => note.slice(clause.start, clause.end);
    const useful = clauses.filter(
      (one) =>
        !SETS_THE_SCENE.test(says(one)) &&
        (MUST.test(says(one)) || (keyWords(says(one)).length > 0 && !SAYS_WHO.test(says(one)))),
    );
    (useful.length > 0 ? useful : clauses).forEach(add);
  }

  for (const token of tokens) {
    if (needs.some((span) => covers(span, token))) continue;
    const clause = clauses.find((span) => inside(span, token)) ?? { start: 0, end: note.length };
    add(isMixed(clause) && token.kind === "when" ? wholeTime(note, tokens, token) : clause);
  }
  needs.forEach((span, index) => {
    const rest = clauses.find(({ start }) => /^\s+(?:and|or)\s+$/i.test(note.slice(span.end, start)));
    const isLoneWord = rest && !/\s/.test(note.slice(rest.start, rest.end)) && !needs.some((one) => inside(one, rest));
    if (isLoneWord) needs[index] = { start: span.start, end: rest.end };
  });
  const isUsed = (clause) => needs.some(({ start, end }) => start < clause.end && end > clause.start);
  for (const { clause, whole } of whatMustBe(note, clauses)) {
    const parts = needs.filter(({ start, end }) => start < whole.end && end > whole.start);
    const isMeasured = parts.some((part) => tokens.some((token) => inside(part, token)));
    if (whole === clause || isMeasured) {
      if (!isUsed(clause)) add(clause);
    } else if (parts.length === 0) {
      add(whole);
    } else {
      needs.splice(needs.indexOf(parts[0]), 1, whole);
      for (const part of parts.slice(1)) needs.splice(needs.indexOf(part), 1);
    }
  }
  const textOf = ({ start, end }) => note.slice(start, end);
  const needTexts = needs.map((span) => textOf(span).replace(JOINS, ""));
  return { needs: [...new Set(needTexts)], leftOut: clauses.filter((clause) => !isUsed(clause)).map(textOf) };
}

const JOINS = /^(?:(?:and|but|plus)\s+|so\s+(?=(?:we|our|it|they|the)\s))+(?=\S)/i;

const ON_AMOUNTS = /\d|\b(?:more|add|extra|additional|higher|beyond|above|rest|room|capacity)\b/i;

const MUST =
  /\b(?:must|needs?|needed|ha(?:s|ve|d) to|requires?d?|requirements?|should|only|essential|vital|mandatory|necessary|obliged)\b|\b(?:can't|cannot|can not)\b.*\bwithout\b/i;
const POINTS_BACK = /\b(?:as well|too|also|the same|likewise|do so|it|them)\b/i;
const SETS_THE_SCENE = /^(?:and |but |so )?(?:if|when|whenever|once|before|after|while|because|since|as)\b/i;
const SAYS_WHO = /^(?:and |but )?(?:we are|we're|i am|i'm|this is|(?:my|our) (?:name|company|firm))\b/i;
const HAS_A_SUBJECT =
  /^(?:and |but |so )*(?:we|i|you|he|she|it|they|this|that|these|those|the|a|an|our|my|your|all|thanks)\b/i;

/** @returns {{ clause: Span, whole: Span }[]} */
function whatMustBe(note, clauses) {
  const found = [];
  let isList = false;
  clauses.forEach((clause, at) => {
    const text = note.slice(clause.start, clause.end);
    const before = clauses[at - 1];
    const goesOn = before !== undefined && !/[.;!?\n]/.test(note.slice(before.end, clause.start));
    const isMust = MUST.test(text) && !SETS_THE_SCENE.test(text);
    isList = isMust || (goesOn && isList && !HAS_A_SUBJECT.test(text) && !SETS_THE_SCENE.test(text));
    if (!isList || keyWords(text).length === 0) return;
    const beforeText = goesOn ? note.slice(before.start, before.end) : "";
    const isPart = POINTS_BACK.test(text) || (!HAS_A_SUBJECT.test(text) && !MUST.test(beforeText));
    const isWhole = isMust && goesOn && isPart && !SETS_THE_SCENE.test(beforeText) && !SAYS_WHO.test(beforeText);
    found.push({ clause, whole: isWhole ? { start: before.start, end: clause.end } : clause });
  });
  return found;
}

function wholeTime(note, tokens, { start, end }) {
  const whens = tokens.filter(({ kind }) => kind === "when");
  const touches = (from, to) => /^[\s,–-]*(?:(?:and|to|or)\s+)?$/i.test(note.slice(from, to));
  for (const when of whens) if (when.start > end && touches(end, when.start)) end = when.end;
  for (const when of whens.toReversed()) if (when.end < start && touches(when.end, start)) start = when.start;
  return { start, end };
}

function clausesOf(note) {
  const tokens = tokensOf(note);
  const spans = [];
  let start = 0;
  const cut = (end, next) => {
    const text = note.slice(start, end);
    const from = start + text.length - text.trimStart().length;
    if (text.trim() !== "") spans.push({ start: from, end: from + text.trim().length });
    start = next;
  };
  for (const { 0: gap, index } of note.matchAll(/[.;!?]+(?:\s+|$)|,\s+(?:and\s+)?|\n+|\s+and\s+/gi)) {
    const next = index + gap.length;
    const isBetween = tokens.some(({ end }) => end === index) && tokens.some((token) => token.start === next);
    if (!(/and/i.test(gap) && isBetween)) cut(index, next);
  }
  cut(note.length, note.length);
  return spans;
}

const escaped = (text) => text.replace(/[$()*+./?[\\\]^{|}]/g, "\\$&");

function find(note, part) {
  const words = part
    .trim()
    .replace(/[.,;!?]+$/, "")
    .split(/\s+/);
  if (words[0] === "") return null;
  const pattern = words.map((word) => escaped(word)).join("\\s+");
  const match = new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "iu").exec(note);
  return match && { start: match.index, end: match.index + match[0].length };
}

function isAskedIn(question, need) {
  if (normal(question).includes(normal(need))) return true;
  const [asked, words, amounts] = [keyWords(question), keyWords(need), amountsIn(need)];
  const askedAmounts = amountsIn(question).map(({ value }) => value);
  return (
    words.length > 0 &&
    words.every((word) => asked.includes(word)) &&
    amounts.every(({ value }) => askedAmounts.includes(value)) &&
    hasTimesOf(need, question)
  );
}
