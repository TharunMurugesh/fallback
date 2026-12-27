// @ts-check
// The needs of one challenge, and how far each one got. Models split the note and read the replies. This
// file decides what counts, and it is the only one that sets a status. When in doubt, it isn't a "yes".
// Section 5 of docs/architecture.md. It has no page and no model in it.
//
// It keeps what happened, and works the status out when asked. So a challenge that stops after any step
// has a true status for every need, with nothing to clean up.

import { WITHOUT_A_NOTE } from "./words.js";

export const MAX_QUESTION = 300;
/** A time is asked about in plain words too. On its own, a day got "I don't know" from a company that has hours. */
const ASK_HOURS = " At which hours can you switch a new customer on?";
const FINDINGS = ["yes", "no", "depends", "nobody knows"];

// "Our night team" is a team, not a time.
const WHEN =
  /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\bweek(?:end|day)s?\b|(?<!\b(?:our|your|their|its) )\b(?:morning|afternoon|evening|night)s?\b|\b(?:midnight|noon|overnight)\b|\b\d{1,2}:\d{2}\b|\b\d{1,2}\s?(?:am|pm)\b|\b24\/7\b/gi;
const AMOUNT =
  /\d(?:[\d,.]*\d)?|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|hundred|thousand|million)\b/gi;
const CONDITION =
  /\b(?:if|unless|until|provided|providing|only|except|assuming|depend(?:s|ing|ent)?|as long as|subject to|on condition)\b/i;
const DOESNT_KNOW =
  /\b(?:(?:do|did|does) ?n[o']t (?:know|say|have)|not (?:sure|aware|known)|no (?:information|facts?|idea)|unknown|unsure)\b/;
const SAYS_NO = /\b(?:not|no|never|cannot|unable|closed)\b|n't\b/i;
const NO_LIMIT = /\b(?:no limit|unlimited|without (?:a |any )?limit)\b/i;
/** A range of days belongs to a desk, not to invoices or reports. */
const A_DESK = /\b(?:open|opening|desk|staffed|available|hours|operat\w*|switch\w*)\b/i;
const HOURS = /\b(?:any|every|each|all) (?:hours?|time|days?)\b|\balways\b|\baround the clock\b|\b24\/7\b/i;
/** Words that say nothing about what a need is about. */
const COMMON = new Set(
  "about after also been before can cannot customer customers each every first from have into just more most must need needs only ours over send sends some standby such than that their them then there these they this those very want when which will with within would your".split(
    " ",
  ),
);
/** Being switched on, in the words of a note or a reply. "Live in an hour" and "a new one waits" are about the same. */
const STARTING = /\b(?:live|switch\w*|start\w*|mov(?:e|es|ing)|onboard\w*|running|ready|activat\w*|waits?)\b/i;
const MINUTES = { min: 1, minute: 1, hour: 60, day: 1440, week: 10_080 };
const COUNTS = "half an,a,an,one,two,three,four,five,six,seven,eight,nine,ten,eleven,twelve".split(",");
const LENGTH = `(half an|an?|\\d+(?:\\.\\d+)?|${COUNTS.slice(3).join("|")})[\\s-]+(?:working\\s+)?(min|minute|hour|day|week)s?\\b`;
const LIMIT = new RegExp(`\\b(?:within|in|under|in less than|no later than)\\s+${LENGTH}`, "i");
const WAIT = new RegExp(
  `\\b(waits?|takes?|needs?|within|after|in)\\s+((?:(?:is|of|for|another|about|around|roughly|approximately|at least|at most|up to|under|less than)\\s+)*)${LENGTH}`,
  "gi",
);
const GOES_ON = /^(?:but|however|though|this|that|it|if|unless|only|provided)\b/i;

/** @typedef {"yes" | "no" | "depends" | "nobody knows" | "not asked" | "no reply" | "not worked out"} Status */
/** @typedef {{ text: string, status: Status, by: string | null, quote: string }} Need */
/** @typedef {{ start: number, end: number }} Span */

export class Needs {
  /** Parts of the note that are in no need, so that the page can say so. @type {string[]} */
  leftOut = [];
  #note;
  /** @type {string[]} */
  #texts = [];
  /** @type {Map<string, { question: string, reply: string | null }>} */
  #companies = new Map();
  /** @type {{ host: string, needs: Set<number> } | null} */
  #passedOn = null;
  /** @type {Map<number, { status: string, quote: string }>} */
  #findings = new Map();

  #failure;

  /**
   * @param {string} note What the visitor wrote. Until a model splits it, code does.
   * @param {string} [failure] The name of the company that fails. The drill asked whether the supplier stays up
   *   without it. This asks whether it can also take on a new customer then (FR-76).
   */
  constructor(note, failure = "") {
    this.#note = note.trim();
    this.#failure = failure;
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
    const ending = this.#texts.some((text) => kindsIn(text).includes("when")) ? `.${ASK_HOURS}` : "";
    const fits = [];
    for (const text of this.#texts) {
      if (`${question}${[...fits, text].join("; ")}${ending}`.length <= MAX_QUESTION) fits.push(text);
    }
    question += `${fits.join("; ")}${ending}`;
    return question;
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
   * The supplier's reply depends on this company. Code adds the needs that the model missed: those whose
   * sentence in the reply has a condition that names what the company does, such as "if our telecom agrees".
   * @param {string} host
   * @param {unknown} needs The model's list, counted from 1.
   * @param {string} [job] The company's name, its service and what the supplier uses it for.
   */
  passOn(host, needs, job = "") {
    const passedOn = new Set(Array.isArray(needs) ? needs.map(Number) : []);
    const jobWords = keyWords(job);
    const reply = [...this.#companies.values()][0]?.reply ?? "";
    const conditions = sentencesOf(reply).filter(
      (sentence) => CONDITION.test(sentence) && keyWords(sentence).some((word) => jobWords.includes(word)),
    );
    this.#texts.forEach((text, index) => {
      if (conditions.some((sentence) => isAbout(sentence, text))) passedOn.add(index + 1);
      // The company behind can't shorten the supplier's own wait, so its answer would only hide that "no".
      if (this.isAboutTheFailure(text) || tooLongAWait(reply, text)) passedOn.delete(index + 1);
    });
    this.#passedOn = { host, needs: passedOn };
  }

  /**
   * What to ask the company behind, for each need passed on. Code does the subtraction: told to do it, the
   * free model asked for the whole amount, and got a "no" to something that was possible.
   * @returns {string[]}
   */
  get stillToAsk() {
    const supplier = [...this.#companies].find(([host]) => host !== this.#passedOn?.host)?.[1];
    const already = largestAmount(supplier?.reply ?? "");
    return this.#texts
      .filter((_, index) => this.#passedOn?.needs.has(index + 1))
      .map((text) => {
        if (kindsIn(text) === "when") return `your opening hours, and whether they cover ${timesIn(text)}`;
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
    if (decider.reply === null) return none("no reply", by);

    const finding = this.#findings.get(number);
    if (!finding) return none("not worked out", by);
    const found = findSentence(decider.reply, finding.quote);
    const quote = found?.text ?? "";
    if (this.isAboutTheFailure(text))
      return { ...this.#withoutTheFailedCompany(finding.status, quote, decider.reply), by };
    const tooLong = tooLongAWait(decider.reply, text);
    if (tooLong) return { status: "no", by, quote: tooLong };
    // Code can compare hours itself. It never turns a model's doubt into a "yes", only into a "no".
    const hours = kindsIn(text) === "when" ? hoursFor(decider.reply, text) : null;
    const hasProof = found && finding.status === "no" && isAbout(found.text, text);
    if (hours?.status === "no" && finding.status !== "yes" && !hasProof)
      return { status: "no", by, quote: hours.quote };
    if (finding.status === "nobody knows") return { status: "nobody knows", by, quote };
    if (!found) return none("depends", by);
    const already = behind ? largestAmount(supplier.reply) : 0;
    const isProved =
      isAbout(found.text, text) &&
      (finding.status === "no" || (finding.status === "yes" && canBeYes(found.text, text, already)));
    const isPlainYes = finding.status === "yes" && !CONDITION.test(found.text) && !SAYS_NO.test(normal(found.text));
    if (!isProved && isPlainYes && hours?.status === "yes") return { status: "yes", by, quote: hours.quote };
    return { status: isProved ? /** @type {Status} */ (finding.status) : "depends", by, quote };
  }

  /**
   * "We can switch you on at any hour" says nothing about a day when the failed company is down. So the sentence
   * must name that company, and one that gives only certain hours is no plain "yes". The model sometimes says that
   * nobody knows, or quotes another sentence, when the reply does have one. Then code shows that one, as "depends".
   * @returns {{ status: Status, quote: string }}
   */
  #withoutTheFailedCompany(status, quote, reply) {
    const namesIt = (text) => normal(text).includes(normal(this.#failure));
    if (status === "nobody knows" || !namesIt(quote)) {
      const missed = sentencesOf(reply).find((text) => namesIt(text) && !DOESNT_KNOW.test(normal(text)));
      if (missed) return { status: "depends", quote: missed.trim() };
      return { status: status === "nobody knows" ? status : "depends", quote };
    }
    const isLimited = CONDITION.test(quote) || openingHours(quote) !== null;
    const isYes = status === "yes" && !isLimited && !SAYS_NO.test(normal(quote));
    return { status: isYes || status === "no" ? status : "depends", quote };
  }
}

/** @param {Status} status @param {string | null} by */
const none = (status, by) => ({ status, by, quote: "" });

const strings = (value) => (Array.isArray(value) ? value.filter((part) => typeof part === "string") : []);

const normal = (text) =>
  text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”"*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();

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
  if (needs.length === 0) clauses.forEach(add);

  for (const token of tokens) {
    if (needs.some((span) => covers(span, token))) continue;
    const clause = clauses.find((span) => inside(span, token)) ?? { start: 0, end: note.length };
    add(isMixed(clause) && token.kind === "when" ? wholeTime(note, tokens, token) : clause);
  }
  const isUsed = (clause) => needs.some(({ start, end }) => start < clause.end && end > clause.start);
  const textOf = ({ start, end }) => note.slice(start, end);
  return { needs: needs.map(textOf), leftOut: clauses.filter((clause) => !isUsed(clause)).map(textOf) };
}

/** Numbers, days and times, with where they stand. A time such as 02:00 isn't an amount. */
function tokensOf(text) {
  const at = (kind) => (match) => ({ kind, start: match.index, end: match.index + match[0].length });
  const whens = [...text.matchAll(WHEN)].map(at("when"));
  const amounts = [...text.matchAll(AMOUNT)].map(at("amount"));
  const isInTime = ({ start }) => whens.some((when) => start >= when.start && start < when.end);
  return [...whens, ...amounts.filter((amount) => !isInTime(amount))].sort((a, b) => a.start - b.start);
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

/** Where the note says this, whatever the capitals and spaces. */
function find(note, part) {
  const words = part
    .trim()
    .replace(/[.,;!?]+$/, "")
    .split(/\s+/);
  if (words[0] === "") return null;
  const pattern = words.map((word) => word.replace(/[$()*+./?[\\\]^{|}]/g, "\\$&")).join("\\s+");
  const match = new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "iu").exec(note);
  return match && { start: match.index, end: match.index + match[0].length };
}

// --- The replies ---------------------------------------------------------------------------------

/**
 * The whole sentence, or sentences, that a quotation comes from. A next sentence that takes something back,
 * such as "This depends on our telecom", belongs to it. Null when the reply doesn't say it.
 */
function findSentence(reply, quotation) {
  const wanted = normal(quotation).replace(/^[\s.…]+|[\s.,;…]+$/g, "");
  if (wanted.length < 6 || !wanted.includes(" ")) return null;
  const sentences = sentencesOf(reply);
  let position = 0;
  const places = sentences.map((sentence) => {
    const start = position;
    position += normal(sentence).length + 1;
    return { start, end: position - 1 };
  });
  const at = sentences.map(normal).join(" ").indexOf(wanted);
  if (at === -1) return null;
  const first = places.findIndex(({ end }) => end > at);
  let last = places.findIndex(({ end }) => end >= at + wanted.length);
  const next = normal(sentences[last + 1] ?? "");
  if (GOES_ON.test(next) && CONDITION.test(next)) last += 1;
  return {
    text: sentences
      .slice(first, last + 1)
      .join(" ")
      .trim(),
  };
}

/** A line break alone doesn't end a sentence, or "If our telecom has room:" would lose its list. */
const sentencesOf = (reply) => reply.split(/(?<=[.!?][*"”]*)\s+/).filter((sentence) => sentence.trim() !== "");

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

/** Whether a sentence can prove a "yes": no condition, no "no", and no amount that is too small. */
function canBeYes(sentence, need, already) {
  if (NO_LIMIT.test(sentence)) return !CONDITION.test(sentence);
  const hours = openingHours(sentence);
  if (hours && kindsIn(need) === "when") {
    // "Monday to Friday only" is a yes for a Friday, and without its "only" still no yes for a Saturday.
    const others = sentence.replace(/\bonly\b/gi, "");
    return isOpen(hours, need) && !CONDITION.test(others) && !SAYS_NO.test(normal(others));
  }
  if (CONDITION.test(sentence) || SAYS_NO.test(normal(sentence))) return false;
  const limit = limitIn(need);
  if (limit !== null && waitsIn(sentence).some(({ minutes }) => minutes > limit)) return false;
  // "Day and night" has one word of "Saturday night", and says nothing about a Saturday.
  if (kindsIn(need) === "when") return HOURS.test(sentence) || hasTimesOf(need, sentence);
  const [needed, offered] = [largestAmount(need), largestAmount(sentence)];
  return needed === 0 || (offered > 0 && offered + already >= needed);
}

/**
 * Whether a sentence is about the need at all. A true sentence about something else, such as "In business
 * since 2009", would otherwise prove anything. A day or time needs hours, and the rest a word in common.
 */
function isAbout(sentence, need) {
  if (kindsIn(need) === "when") return HOURS.test(sentence) || sentence.match(WHEN) !== null;
  const said = keyWords(sentence);
  return keyWords(need).some((word) => said.includes(word));
}

/** @param {string} count @param {string} unit */
const minutesOf = (count, unit) => {
  const place = COUNTS.indexOf(count.toLowerCase());
  const number = place === -1 ? Number(count) : place === 0 ? 0.5 : Math.max(1, place - 2);
  return number * MINUTES[unit.toLowerCase()];
};

/** How soon a need must be met, in minutes, such as 60 for "within an hour". Null when it doesn't say. */
function limitIn(need) {
  const found = LIMIT.exec(need);
  return found && largestAmount(need) === 0 ? minutesOf(found[1], found[2]) : null;
}

/** How long a sentence says something takes. "Within two hours" can be sooner, so it is only the most. */
const waitsIn = (sentence) =>
  [...sentence.matchAll(WAIT)].map(([, word, more, count, unit]) => ({
    minutes: minutesOf(count, unit),
    isTheMost: /^within$/i.test(word) || /at most|up to|under|less than/i.test(more),
  }));

/**
 * The sentence with a wait that is longer than the need allows, or null. Code can compare the two, so no
 * model's reading decides it. A sentence with two lengths isn't clear.
 */
function tooLongAWait(reply, need) {
  const limit = limitIn(need);
  if (limit === null) return null;
  const found = sentencesOf(reply).find((sentence) => {
    const [wait, another] = waitsIn(sentence);
    const isSameThing = isAbout(sentence, need) || (STARTING.test(need) && STARTING.test(sentence));
    return wait && !another && !wait.isTheMost && wait.minutes > limit && isSameThing && !CONDITION.test(sentence);
  });
  return found?.trim() ?? null;
}

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/**
 * What the opening hours in a reply say about a day and time, whatever the model made of them. Null when
 * there are none, or when they aren't clear. "At any hour" beside them isn't clear.
 * @returns {{ status: "yes" | "no", quote: string } | null}
 */
function hoursFor(reply, need) {
  const sentences = sentencesOf(reply);
  const plain = (sentence) => sentence.replace(/\bonly\b/gi, "");
  const desks = sentences.filter((sentence) => A_DESK.test(sentence) && openingHours(sentence));
  if (desks.length !== 1 || CONDITION.test(plain(desks[0]))) return null;
  if (sentences.some((sentence) => HOURS.test(sentence))) return null;
  const hours = openingHours(desks[0]);
  if (hours && isOpen(hours, need)) return { status: "yes", quote: desks[0].trim() };
  return hours && isClosed(hours, need) ? { status: "no", quote: desks[0].trim() } : null;
}

/** From when to when a part of the day must be open to count, in hours. A night goes past midnight. */
const PARTS_OF_DAY = { morning: [9, 12], noon: [12, 12], afternoon: [13, 17], evening: [18, 21], night: [21, 26] };

/**
 * The days and hours that a sentence gives as a range, such as "08:00 to 18:00, Monday to Friday".
 * @returns {{ days: Set<number>, from: number, to: number } | null}
 */
function openingHours(sentence) {
  const to = "\\s*(?:to|through|until|till|–|-)\\s*";
  const day = "(mon|tue|wed|thu|fri|sat|sun)[a-z]*";
  const range = new RegExp(`\\b${day}${to}${day}`, "i").exec(sentence);
  const isWeekdays = /\b(?:weekdays|working days)\b/i.test(sentence);
  if (!range && !isWeekdays) return null;
  const [first, last] = range ? [range[1], range[2]].map((name) => DAYS.indexOf(name.toLowerCase())) : [0, 4];
  const days = new Set([first]);
  for (let at = first; at !== last; days.add(at)) at = (at + 1) % 7;

  const hour = "(\\d{1,2})(?::(\\d{2}))?\\s?(am|pm)?";
  const times = new RegExp(`\\b${hour}${to}${hour}\\b`, "i").exec(sentence);
  if (!times) return { days, from: 0, to: 24 };
  const [from, end] = [hourOf(times[1], times[2], times[3]), hourOf(times[4], times[5], times[6])];
  return { days, from, to: end <= from ? end + 24 : end };
}

function hourOf(hours, minutes = "0", half = "") {
  const isAfternoon = half.toLowerCase() === "pm";
  return (half ? (Number(hours) % 12) + (isAfternoon ? 12 : 0) : Number(hours)) + Number(minutes) / 60;
}

/** Whether every day and time of the need is inside the hours. Unsure is no. */
function isOpen({ days, from, to }, need) {
  return (need.match(WHEN) ?? []).every((time) => {
    const word = time.toLowerCase().replace(/(?<=[a-z])s$/, "");
    if (word === "weekend") return days.has(5) && days.has(6);
    if (word === "weekday") return [0, 1, 2, 3, 4].every((day) => days.has(day));
    const day = DAYS.indexOf(word.slice(0, 3));
    if (word.endsWith("day") && day !== -1) return days.has(day);
    const at = /^(\d{1,2})(?::(\d{2}))?\s?(am|pm)?$/.exec(word);
    const [start, end] = at ? Array(2).fill(hourOf(at[1], at[2], at[3])) : (PARTS_OF_DAY[word] ?? [0, 24]);
    return start >= from && end <= to;
  });
}

/** Whether a day or time of the need is surely outside the hours. Unsure is no. */
function isClosed({ days, from, to }, need) {
  return (need.match(WHEN) ?? []).some((time) => {
    const word = time.toLowerCase().replace(/(?<=[a-z])s$/, "");
    if (word === "weekend") return !days.has(5) && !days.has(6);
    const day = DAYS.indexOf(word.slice(0, 3));
    if (word.endsWith("day") && day !== -1) return !days.has(day);
    const at = /^(\d{1,2})(?::(\d{2}))?\s?(am|pm)?$/.exec(word);
    const [start, end] = at ? Array(2).fill(hourOf(at[1], at[2], at[3])) : (PARTS_OF_DAY[word] ?? [0, 24]);
    // Hours past midnight, such as 20:00 to 06:00, also hold the early morning of the next day.
    return [0, 24].every((later) => start + later >= to || end + later <= from);
  });
}

/** The days and times of a need, such as "Sunday morning". */
const timesIn = (text) => (text.match(WHEN) ?? []).join(" ");

const kindsIn = (text) => [...new Set(tokensOf(text).map(({ kind }) => kind))].join();

/** The first five letters are enough to match "sender" with "senders", and "register" with "registered". */
const keyWords = (text) =>
  (normal(text).match(/\p{L}{4,}/gu) ?? []).filter((word) => !COMMON.has(word)).map((word) => word.slice(0, 5));

const largestAmount = (text) => Math.max(0, ...amountsIn(text).map(({ value }) => value));

/**
 * The amounts in a text. A year isn't one, nor is a length of time, where less is usually better.
 * @returns {{ text: string, value: number }[]}
 */
function amountsIn(text) {
  const withoutTimes = text
    .replace(/\b(?:since|in|until|from) (?:19|20)\d{2}\b/gi, " ")
    .replace(WHEN, " ")
    .replace(/\d[\d,.]*\s*-?(?:seconds?|secs?|minutes?|mins?|hours?|days?|weeks?|months?|years?)\b/gi, " ");
  const size = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6 };
  return [...withoutTimes.matchAll(/(\d(?:[\d,.]*\d)?)\s?(k|m|thousand|million)?\b/gi)]
    .map(([found, digits, unit]) => ({
      text: found.trim(),
      value: Number(digits.replaceAll(",", "")) * (size[unit?.toLowerCase() ?? ""] ?? 1),
    }))
    .filter(({ value }) => Number.isFinite(value));
}

/** Whether a text has every day and time of the need: a question that a model wrote, or a sentence of a reply. */
function hasTimesOf(need, text) {
  const said = normal(text);
  return (need.match(WHEN) ?? []).every((time) => {
    const word = time.toLowerCase().replace(/(?<=[a-z])s$/, "");
    return said.includes(word) || (/^(?:satur|sun)day$/.test(word) && said.includes("weekend"));
  });
}
