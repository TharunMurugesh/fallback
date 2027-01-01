// @ts-check
// The needs of one challenge, and how far each one got. Models split the note and read the replies. This
// file decides what counts, and it is the only one that sets a status. When in doubt, it isn't a "yes".
// Section 5 of docs/architecture.md. It has no page and no model in it.
//
// It keeps what happened, and works the status out when asked. So a challenge that stops after any step
// has a true status for every need, with nothing to clean up.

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
/** A time is asked about in plain words too. On its own, a day got "I don't know" from a company that has hours. */
const ASK_HOURS = " At which hours can you switch a new customer on?";
/** Asked only "within an hour?", a company told us that it switches customers on at any hour, and not that they wait. */
const ASK_WAIT = " What is the longest wait for a new customer?";
/** Until this is answered, the amounts of two companies can't be added (FR-98). */
const ASK_SET_ASIDE = " Is that amount already set aside for you at the company you rely on?";
/** "We switch you on while Cloud X is down in 90 days" is no help in an outage. */
const TAKES_DAYS =
  /\b(?:in|within|takes?) (?:about |around |up to )?(?:\d+|an?|one|two|three|four|five|six|seven|ten) (?:working |business )?(?:days?|weeks?|months?)\b/;
/** A published fact is a sentence. Anything longer isn't one that the page could show beside a need. */
const MAX_FACT = 300;
const FINDINGS = ["yes", "no", "depends", "nobody knows"];

/** "says so": it reads as a yes, and code can't check it. @typedef {"yes" | "says so" | "no" | "depends" | "nobody knows" | "not asked" | "no reply" | "not worked out"} Status */
/** `note` says why code couldn't compare two amounts, or add them. `isUnpublished` comes from published.js. `isPublished`: its assistant didn't know, and its published facts say this. `isMisquoted`: they replied, and our agents' quotation isn't in it. @typedef {{ text: string, status: Status, by: string | null, quote: string, note?: string, isUnpublished?: boolean, isPublished?: true, isMisquoted?: true }} Need */
/** @typedef {{ start: number, end: number }} Span */

export class Needs {
  /** Parts of the note that are in no need, so that the page can say so. @type {string[]} */
  leftOut = [];
  #note;
  /** @type {string[]} */
  #texts = [];
  /** @type {Map<string, { question: string, reply: string | null }>} */
  #companies = new Map();
  /** What each company that was asked publishes, as one text. @type {Map<string, string>} */
  #published = new Map();
  /** @type {{ host: string, needs: Set<number> } | null} */
  #passedOn = null;
  /** @type {Map<number, { status: string, quote: string }>} */
  #findings = new Map();

  #failure;
  #names;
  #reliesOnOthers;

  /**
   * @param {string} note What the visitor wrote. Until a model splits it, code does.
   * @param {string} [failure] The name of the company that fails. The drill asked whether the supplier stays up
   *   without it. This asks whether it can also take on a new customer then (FR-76).
   * @param {string[]} [names] The companies' own names, which prove nothing about a need.
   * @param {boolean} [reliesOnOthers] Whether another company is behind the supplier.
   */
  constructor(note, failure = "", names = [], reliesOnOthers = false) {
    this.#note = note.trim();
    this.#failure = failure;
    this.#names = names;
    this.#reliesOnOthers = reliesOnOthers;
    this.split([]);
  }

  /** @param {unknown} parts The model's list, each part in the user's own words. */
  split(parts) {
    // Last, so that the visitor's own needs come first when a question has no room for all of them.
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

  /** Whether this is the need that code added. Only the supplier knows how it takes customers on. */
  isAboutTheFailure(text) {
    return this.#failure !== "" && text === this.#withoutTheFailed;
  }

  /** The first question. Code writes it, because a model that words a list can drop a line. */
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
    // Last, and only when there is room: a need that isn't asked would cost more than this answer.
    const alsoAsk = ending ? ASK_SET_ASIDE : `.${ASK_SET_ASIDE}`;
    const isUseful = this.#reliesOnOthers && fits.some((text) => kindsIn(text).includes("amount"));
    return isUseful && question.length + alsoAsk.length <= MAX_QUESTION ? question + alsoAsk : question;
  }

  /** @param {string} host @param {string} question What the visitor approved, word for word. */
  asked(host, question) {
    this.#companies.set(host, { question, reply: null });
  }

  /** @param {string} host @param {string} reply */
  replied(host, reply) {
    const company = this.#companies.get(host);
    if (company) company.reply = reply;
  }

  /**
   * A company's assistant can say "I don't know" about something that the company publishes (FR-108).
   * @param {string} host One that the visitor let us ask. @param {string[]} facts
   */
  publishes(host, facts) {
    const sentences = facts.map((fact) => fact.trim()).filter((fact) => fact !== "" && fact.length <= MAX_FACT);
    this.#published.set(host, sentences.map((fact) => (/[.!?]$/.test(fact) ? fact : `${fact}.`)).join(" "));
  }

  /**
   * The supplier's reply depends on this company. Code adds the needs that the model missed: those whose
   * sentence in the reply has a condition that names what the company does, such as "if our telecom agrees".
   * @param {string} host
   * @param {unknown} needs The model's list, counted from 1.
   * @param {string} [job] The company's name, its service and what the supplier uses it for.
   * @returns {boolean} False when the reply leaves nothing to that company. Then the supplier's words stand: a
   *   model once asked a second company anyway, and its "I don't know" replaced a clear answer (FR-83).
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
      // "We get 7 calls a minute" isn't left open by "your own number, once our phone network can move it".
      const hasAnswer =
        kindsIn(text) === "amount" &&
        sentencesOf(reply).some((one) => !hangs(one) && largestAmount(one) > 0 && isAbout(one, text, this.#names));
      const isLeftOpen = (sentence) =>
        isAbout(sentence, text, this.#names) && (!hasAnswer || ON_AMOUNTS.test(sentence));
      if (conditions.some(isLeftOpen)) passedOn.add(index + 1);
      // The company behind can't shorten the supplier's own wait, so its answer would only hide that "no".
      if (this.isAboutTheFailure(text) || this.#tooLongAWait(reply, text) || this.#isCovered(text, reply))
        passedOn.delete(index + 1);
    });
    this.#passedOn = { host, needs: passedOn };
    return true;
  }

  /** Whether the supplier's reply leaves anything to a company with this job. */
  handsOver(job) {
    return sentencesOf(this.#firstReply).some((sentence) => handsOver(sentence, job));
  }

  get #firstReply() {
    return [...this.#companies.values()][0]?.reply ?? "";
  }

  #tooLongAWait(reply, text) {
    return tooLongAWait(reply, text, this.#failure);
  }

  /** Whether the supplier alone offers enough. Then there is nothing to ask for. */
  #isCovered(text, reply) {
    const isEnough = (one) => isAbout(one, text, this.#names) && canBeYes(one, text, 0);
    return kindsIn(text) === "amount" && sentencesOf(reply).some(isEnough);
  }

  /**
   * What to ask the company behind, for each need passed on. Code does the subtraction: told to do it, the
   * free model asked for the whole amount, and got a "no" to something that was possible.
   * @returns {string[]}
   */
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

  /** @param {unknown} findings The model's reading: for each need its number, a status and a quotation. */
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
    // Words that the company didn't say settle nothing, so a published "no" stands against them too.
    const isMisquoted = finding && decider.reply !== null && findSentence(decider.reply, finding.quote) === null;
    if (published && (isOpen || (isMisquoted && published.status === "no")))
      return { ...published, by, isPublished: true };
    // The company behind had nothing to add, so what the supplier said stands (FR-84).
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
    // Code can compare hours itself. It never turns a model's doubt into a "yes", only into a "no".
    const hours = kindsIn(text) === "when" ? hoursFor(decider.reply, text) : null;
    const hasProof = found && finding.status === "no" && isAbout(found.text, text, this.#names);
    if (hours?.status === "no" && finding.status !== "yes" && !hasProof)
      return { status: "no", by, quote: hours.quote };
    if (finding.status === "nobody knows") return { status: "nobody knows", by, quote };
    const tooLittle =
      behind && finding.status !== "yes" ? this.#tooLittleTogether(text, supplier.reply, decider.reply) : null;
    if (tooLittle) return { status: "no", by, quote: tooLittle };
    // A quotation about something else, from a company that said it doesn't know this.
    if (finding.status !== "yes" && found && !isAbout(found.text, text, this.#names)) {
      const doubt = sentencesOf(decider.reply).find(
        (one) => DOESNT_KNOW.test(normal(one)) && isAbout(one, text, this.#names),
      );
      if (doubt) return { status: "nobody knows", by, quote: doubt.trim() };
    }
    if (!found) return { ...none("depends", by), isMisquoted: true };
    const already = behind ? setAsideFor(supplier.reply, text, this.#names) : 0;
    const units = finding.status === "yes" || finding.status === "no" ? differentUnits(found.text, text) : null;
    // The model once ruled out 300 a day because of "up to 17 an hour", which is 408 a day.
    const isEnough = units !== null && units.offered >= units.converted && !SAYS_NO.test(normal(found.text));
    const worth = (sentence, own = already) =>
      proofOf(sentence, text, decider.reply ?? "", own, this.#names, this.#texts, this.#takenBy(number));
    const offered = behind ? offeredFor(supplier.reply, text, this.#names) : 0;
    // Enough only if the two amounts are separate, and nobody said so. The supplier is the one who can.
    if (offered > already && worth(found.text) === "depends" && worth(found.text, offered) !== "depends") {
      const note = mayOverlap({ offered, added: largestAmount(found.text) });
      return { status: "depends", by: first, quote: this.#ownWordsOn(text, supplier.reply), note };
    }
    if (finding.status === "no" && canCompare(found.text, text) && worth(found.text) !== "depends") {
      // The sentence offers enough, so it can't be why this is a "no". Code doesn't turn a model's "no" into a "yes".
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

  /**
   * What a company publishes about a need that its assistant didn't know. Only what code can compare counts: a wait,
   * opening hours or an amount. It is never a "yes", because nobody has promised it to this customer.
   * @returns {{ status: "no" | "says so", quote: string } | null}
   */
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

  /**
   * The sentence of the company behind when its amount and the supplier's aren't enough even if they add up. With a
   * condition or a second amount in it, nobody but the reader knows how much there is.
   */
  #tooLittleTogether(text, own, reply) {
    const needed = largestAmount(text);
    if (kindsIn(text) !== "amount" || needed === 0 || own === null) return null;
    const [ours, theirs] = [own, reply].map((one) => offeredFor(one, text, this.#names));
    if (ours === 0 || theirs === 0 || ours + theirs >= needed) return null;
    const about = sentencesOf(reply).filter((one) => largestAmount(one) > 0 && isAbout(one, text, this.#names));
    const isPlain = about.length === 1 && amountsIn(about[0]).length === 1 && !hangs(about[0]);
    return isPlain ? about[0].trim() : null;
  }

  /**
   * The sentences that our agents gave as the reason why another need isn't a plain "yes". Code never makes such a
   * need a "yes", nor one whose sentence has a condition, so they pull the answer as a whole down already.
   */
  #takenBy(number) {
    return [...this.#findings].flatMap(([other, { status, quote }]) => {
      if (other === number || (status === "yes" && !hangs(quote))) return [];
      const replies = [...this.#companies.values()].map(({ reply }) => reply ?? "");
      return replies.flatMap((reply) => sentencesOf(findSentence(reply, quote)?.text ?? ""));
    });
  }

  /**
   * What code makes of a need that the model left out of its report: the first sentence about it, which decides
   * nothing by itself. Null when there is none, or when nothing was reported, because the reading isn't over then.
   */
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

  /** The supplier's sentence on a need that it left to another company. Empty when it has none about that need. */
  #ownWordsOn(text, reply) {
    const known = sentencesOf(reply).filter((sentence) => !DOESNT_KNOW.test(normal(sentence)));
    return (known.find((sentence) => isAbout(sentence, text, this.#names)) ?? "").trim();
  }

  /**
   * "We can switch you on at any hour" says nothing about a day when the failed company is down. So the sentence
   * must name that company, and one that gives only certain hours is no plain "yes". The model sometimes says that
   * nobody knows, or quotes another sentence, when the reply does have one. Then code shows that one, as "depends".
   * @returns {{ status: Status, quote: string, isMisquoted?: true }}
   */
  #withoutTheFailedCompany(status, quote, reply) {
    const namesIt = (text) => normal(text).includes(normal(this.#failure));
    if (status === "nobody knows" || !namesIt(quote)) {
      const missed = sentencesOf(reply).find((text) => namesIt(text) && !DOESNT_KNOW.test(normal(text)));
      if (missed) return { status: "depends", quote: missed.trim() };
      if (status === "nobody knows") return { status, quote };
      return { status: "depends", quote, ...(quote === "" && { isMisquoted: true }) };
    }
    // "When Cloud X is down, we still switch you on" sets no condition.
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

/** Whether both have an amount, or both a length of time. "About a week" says enough about a sender name, but not in numbers. */
const canCompare = (sentence, need) =>
  largestAmount(need) > 0 ? largestAmount(sentence) > 0 : LIMIT.test(need) && waitsIn(sentence).length > 0;

/** @param {Status} status @param {string | null} by */
const none = (status, by) => ({ status, by, quote: "" });

const strings = (value) => (Array.isArray(value) ? value.filter((part) => typeof part === "string") : []);

// --- The note ------------------------------------------------------------------------------------

/** Splits the note into needs. Each number, day and time ends up in one, whatever the model left out. */
function splitNote(note, parts) {
  const clauses = clausesOf(note);
  const tokens = tokensOf(note);
  const inside = (span, token) => token.start >= span.start && token.end <= span.end;
  const isMixed = (span) => new Set(tokens.filter((token) => inside(span, token)).map(({ kind }) => kind)).size === 2;
  // "Yes" to an amount says nothing about the day, so a day beside an amount isn't covered yet.
  const covers = (span, token) => inside(span, token) && !(token.kind === "when" && isMixed(span));

  /** @type {Span[]} */
  const needs = [];
  const add = (span) => {
    if (!needs.some(({ start, end }) => start === span.start && end === span.end)) needs.push(span);
  };
  for (const span of parts.map((part) => find(note, part)).filter((found) => found !== null)) {
    const own = clauses.filter((clause) => clause.start >= span.start && clause.end <= span.end);
    const around = clauses.find((clause) => inside(clause, span));
    // The free model sometimes copies only "within an hour". A company can't tell what that is about.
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
  // The free model once cut "in hindi and tamil" to "in hindi". A word that "and" joins to a need belongs to it.
  needs.forEach((span, index) => {
    const rest = clauses.find(({ start }) => /^\s+(?:and|or)\s+$/i.test(note.slice(span.end, start)));
    const isLoneWord = rest && !/\s/.test(note.slice(rest.start, rest.end)) && !needs.some((one) => inside(one, rest));
    if (isLoneWord) needs[index] = { start: span.start, end: rest.end };
  });
  const isUsed = (clause) => needs.some(({ start, end }) => start < clause.end && end > clause.start);
  for (const { clause, whole } of whatMustBe(note, clauses)) {
    // "Support has to as well" is a need only together with the clause that it points back to.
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
  // The model sometimes copies the word that joined a need to the one before it.
  const needTexts = needs.map((span) => textOf(span).replace(JOINS, ""));
  return { needs: [...new Set(needTexts)], leftOut: clauses.filter((clause) => !isUsed(clause)).map(textOf) };
}

/** "And we send …". Not "or", which offers a choice, and "so" only before a clause of its own. */
const JOINS = /^(?:(?:and|but|plus)\s+|so\s+(?=(?:we|our|it|they|the)\s))+(?=\S)/i;

/** "We can add more if our telecom has room." */
const ON_AMOUNTS = /\d|\b(?:more|add|extra|additional|higher|beyond|above|rest|room|capacity)\b/i;

/** What must be so. These are few in any language, unlike the ways to describe oneself. */
const MUST =
  /\b(?:must|needs?|needed|ha(?:s|ve|d) to|requires?d?|requirements?|should|only|essential|vital|mandatory|necessary|obliged)\b|\b(?:can't|cannot|can not)\b.*\bwithout\b/i;
const POINTS_BACK = /\b(?:as well|too|also|the same|likewise|do so|it|them)\b/i;
/** "If we have to switch" sets the scene. */
const SETS_THE_SCENE = /^(?:and |but |so )?(?:if|when|whenever|once|before|after|while|because|since|as)\b/i;
/** Who the visitor is stays on the page (QR-33). */
const SAYS_WHO = /^(?:and |but )?(?:we are|we're|i am|i'm|this is|(?:my|our) (?:name|company|firm))\b/i;
const HAS_A_SUBJECT =
  /^(?:and |but |so )*(?:we|i|you|he|she|it|they|this|that|these|those|the|a|an|our|my|your|all|thanks)\b/i;

/**
 * The clauses that say what must be so, for when the model left them out (FR-97). Not every clause: a company
 * shouldn't hear who is asking. `whole` has the clause before it too, when it makes sense only with that one.
 * @returns {{ clause: Span, whole: Span }[]}
 */
function whatMustBe(note, clauses) {
  const found = [];
  let isList = false;
  clauses.forEach((clause, at) => {
    const text = note.slice(clause.start, clause.end);
    const before = clauses[at - 1];
    const goesOn = before !== undefined && !/[.;!?\n]/.test(note.slice(before.end, clause.start));
    const isMust = MUST.test(text) && !SETS_THE_SCENE.test(text);
    // "We need voice calls and reports by email": the second one hangs on the same word.
    isList = isMust || (goesOn && isList && !HAS_A_SUBJECT.test(text) && !SETS_THE_SCENE.test(text));
    if (!isList || keyWords(text).length === 0) return;
    const beforeText = goesOn ? note.slice(before.start, before.end) : "";
    const isPart = POINTS_BACK.test(text) || (!HAS_A_SUBJECT.test(text) && !MUST.test(beforeText));
    const isWhole = isMust && goesOn && isPart && !SETS_THE_SCENE.test(beforeText) && !SAYS_WHO.test(beforeText);
    found.push({ clause, whole: isWhole ? { start: before.start, end: clause.end } : clause });
  });
  return found;
}

/** "Saturday night" from either of its words. */
function wholeTime(note, tokens, { start, end }) {
  const whens = tokens.filter(({ kind }) => kind === "when");
  const touches = (from, to) => /^[\s,–-]*(?:(?:and|to|or)\s+)?$/i.test(note.slice(from, to));
  for (const when of whens) if (when.start > end && touches(end, when.start)) end = when.end;
  for (const when of whens.toReversed()) if (when.end < start && touches(when.end, start)) start = when.start;
  return { start, end };
}

/** The note's clauses. "Saturday and Sunday" and "02:00 and 04:00" stay together. */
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

/** Where the note says this, whatever the capitals and spaces. */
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

/** Whether a question has this need in it. A model that copies a question can change a small word. */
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
