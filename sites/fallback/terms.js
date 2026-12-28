// @ts-check
// Reads the words of a note and of a company's reply: amounts, times, conditions, and what a sentence is about.
// needs.js decides with it what a "yes" is worth. When something isn't clear, the answer here is never "yes".
// It keeps nothing, and has no page and no model in it.

// "Our night team" is a team, not a time.
const WHEN =
  /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\bweek(?:end|day)s?\b|(?<!\b(?:our|your|their|its) )\b(?:morning|afternoon|evening|night)s?\b|\b(?:midnight|noon|overnight)\b|\b\d{1,2}:\d{2}\b|\b\d{1,2}\s?(?:am|pm)\b|\b24\/7\b/gi;
const AMOUNT =
  /\d(?:[\d,.]*\d)?|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|hundred|thousand|million)\b/gi;
export const CONDITION =
  /\b(?:if|unless|until|provided|providing|only|except|assuming|depend(?:s|ing|ent)?|as long as|subject to|on condition)\b/i;
export const DOESNT_KNOW =
  /\b(?:(?:do|did|does) ?n[o']t (?:know|say|have)|not (?:sure|aware|known)|no (?:information|facts?|idea)|unknown|unsure)\b/;
export const SAYS_NO = /\b(?:not|no|never|cannot|unable|closed)\b|n't\b/i;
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
export const LIMIT = new RegExp(`\\b(?:within|in|under|in less than|no later than)\\s+${LENGTH}`, "i");
const WAIT = new RegExp(
  `\\b(waits?|takes?|needs?|within|after|in)\\s+((?:(?:is|of|for|another|about|around|roughly|approximately|at least|at most|up to|under|less than)\\s+)*)${LENGTH}`,
  "gi",
);
const GOES_ON = /^(?:but|however|though|this|that|it|if|unless|only|provided)\b/i;

export const normal = (text) =>
  text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”"*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Numbers, days and times, with where they stand. A time such as 02:00 isn't an amount. */
export function tokensOf(text) {
  const at = (kind) => (match) => ({ kind, start: match.index, end: match.index + match[0].length });
  const whens = [...text.matchAll(WHEN)].map(at("when"));
  const amounts = [...text.matchAll(AMOUNT)].map(at("amount"));
  const isInTime = ({ start }) => whens.some((when) => start >= when.start && start < when.end);
  return [...whens, ...amounts.filter((amount) => !isInTime(amount))].sort((a, b) => a.start - b.start);
}

/**
 * The whole sentence, or sentences, that a quotation comes from. A next sentence that takes something back,
 * such as "This depends on our telecom", belongs to it. Null when the reply doesn't say it.
 */
export function findSentence(reply, quotation) {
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
export const sentencesOf = (reply) => reply.split(/(?<=[.!?][*"”]*)\s+/).filter((sentence) => sentence.trim() !== "");

/** Whether a sentence can prove a "yes": no condition, no "no", and no amount that is too small. */
export function canBeYes(sentence, need, already) {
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
export function isAbout(sentence, need) {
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
export function tooLongAWait(reply, need) {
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
export function hoursFor(reply, need) {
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
export function openingHours(sentence) {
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
export const timesIn = (text) => (text.match(WHEN) ?? []).join(" ");

export const kindsIn = (text) => [...new Set(tokensOf(text).map(({ kind }) => kind))].join();

/** The first five letters are enough to match "sender" with "senders", and "register" with "registered". */
export const keyWords = (text) =>
  (normal(text).match(/\p{L}{4,}/gu) ?? []).filter((word) => !COMMON.has(word)).map((word) => word.slice(0, 5));

export const largestAmount = (text) => Math.max(0, ...amountsIn(text).map(({ value }) => value));

/**
 * The amounts in a text. A year isn't one, nor is a length of time, where less is usually better.
 * @returns {{ text: string, value: number }[]}
 */
export function amountsIn(text) {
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
export function hasTimesOf(need, text) {
  const said = normal(text);
  return (need.match(WHEN) ?? []).every((time) => {
    const word = time.toLowerCase().replace(/(?<=[a-z])s$/, "");
    return said.includes(word) || (/^(?:satur|sun)day$/.test(word) && said.includes("weekend"));
  });
}
