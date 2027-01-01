// @ts-check

const WHEN =
  /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\bweek(?:end|day)s?\b|(?<!\b(?:our|your|their|its) )\b(?:morning|afternoon|evening|night)s?\b|\b(?:midnight|noon|overnight)\b|\b\d{1,2}:\d{2}\b|\b\d{1,2}\s?(?:am|pm)\b|\b24\/7\b/gi;
const AMOUNT =
  /\d(?:[\d,.]*\d)?|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|hundred|thousand|million)\b/gi;
export const CONDITION =
  /\b(?:if|unless|until|provided|providing|only|except|assuming|depend(?:s|ing|ent)?|as long as|so long as|subject to|on condition)\b/i;
const WAITS_ON =
  /\b(?:(?<!\bat )once(?! (?:an?|per|every|each)\b)|after|when|whenever|pending|as soon as|up to (?:our|the|your)|usually|normally|typically|might|could|planned|planning|plan to|aim to|hope to|expect to|where possible|not yet)\b/i;
export const DOESNT_KNOW =
  /\b(?:(?:do|did|does) ?n[o']t (?:know|say|have)|not (?:sure|aware|known)|no (?:information|facts?|idea)|unknown|unsure)\b/;
export const SAYS_NO = /\b(?:not|no|never|cannot|unable|closed)\b|n't\b/i;
const NO_LIMIT = /\b(?:no limit|unlimited|without (?:a |any )?limit)\b/i;
const A_DESK = /\b(?:open|opening|desk|staffed|available|hours|operat\w*|switch\w*|onboard\w*|activat\w*)\b/i;
const HOURS = /\b(?:any|every|each|all) (?:hours?|time|days?)\b|\balways\b|\baround the clock\b|\b24\/7\b/i;
const COMMON = new Set(
  "hour hours hourly minute minutes second seconds daily week weeks weekly month months monthly about after also been before can cannot customer customers each every first from have into just more most must need needs only ours over send sends some standby such than that their them then there these they this those very want when which will with within would your".split(
    " ",
  ),
);
export const STARTING = /\b(?:live|switch\w*|start\w*|mov(?:e|es|ing)|onboard\w*|running|ready|activat\w*|waits?)\b/i;
const MINUTES = { min: 1, minute: 1, hour: 60, day: 1440, week: 10_080 };
const COUNTS = "half an,a,an,one,two,three,four,five,six,seven,eight,nine,ten,eleven,twelve".split(",");
const LENGTH = `(half an|an?|\\d+(?:\\.\\d+)?|${COUNTS.slice(3).join("|")})[\\s-]+(?:working\\s+)?(min|minute|hour|day|week)s?\\b`;
export const LIMIT = new RegExp(`\\b(?:within|in|under|in less than|no later than)\\s+${LENGTH}`, "i");
const WAIT = new RegExp(
  `\\b(waits?(?:(?: time)? for (?:(?:an?|any|each|every|the|new|standby) )*customers?)?|takes?|needs?|requires?|within|after|in)\\s+((?:(?:is|of|for|another|about|around|roughly|approximately|at least|at most|up to|under|less than)\\s+)*)${LENGTH}`,
  "gi",
);
export const GOES_ON = /^(?:but|however|though|this|that|it|if|unless|only|provided)\b/i;

const OWN =
  "own|teams?|desk|support|staff|sales|services?|night|day|stock|stores?|warehouse|office|contract|terms|policy|plans?|standby|limits?|facts|side|dashboard|portal|api|app|website|site|page|form|account|platform|systems?|servers?|network|software|customers?|clients?";
export const PARTNER = `our (?!(?:${OWN})\\b)\\p{L}+`;
const THE_TRADE =
  "the (?:telecoms?|(?:mobile |phone )?(?:carrier|network)|hauliers?|courier|airline|bank|phone company|hosting company|power company)\\b";
const TO_A_PARTNER = new RegExp(
  `\\b(?:if|unless|until|when|whenever|once|after|as long as|as soon as|depend(?:s|ing)? on|up to|by|through|via|with|from|needs?|provided|only)\\b[^.;]{0,60}\\b(?:${PARTNER}|${THE_TRADE})`,
  "iu",
);
const PARTNER_DECIDES = new RegExp(
  `\\b${PARTNER}(?:'s \\p{L}+)? (?:decides?|approves?|sets?|controls?|handles?|requires?|must|has to|have to|needs? to)\\b`,
  "iu",
);

export const SAME = [
  ["sms", "text", "texts", "message", "messages", "code", "codes", "otp", "otps"],
  ["call", "calls", "voice", "phone"],
  ["parcel", "parcels", "package", "packages", "shipment", "shipments"],
  ["payment", "payments", "transaction", "transactions"],
  ["invoice", "invoices", "invoiced", "bill", "billed", "billing"],
];

const SECONDS = { second: 1, minute: 60, hour: 3600, day: 86_400, week: 604_800, month: 2_592_000 };
const UNIT = "(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?)";
const PER = new RegExp(
  `\\b(?:an?|per|each|every|the)[\\s-]+${UNIT}\\b|/\\s?(?:${UNIT}|([smhd]))\\b|\\b(hourly|daily|weekly|monthly|tps|rps)\\b`,
  "gi",
);
const EVERY_FEW = new RegExp(`\\b(?:every|per|each)\\s+\\d+\\s+${UNIT}\\b`, "i");
const SHORT = { s: "second", sec: "second", tps: "second", rps: "second", m: "minute", min: "minute" };
Object.assign(SHORT, {
  h: "hour",
  hr: "hour",
  hourly: "hour",
  d: "day",
  daily: "day",
  weekly: "week",
  monthly: "month",
});

export const normal = (text) =>
  text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”"*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export function tokensOf(text) {
  const at = (kind) => (match) => ({ kind, start: match.index, end: match.index + match[0].length });
  const whens = [...text.matchAll(WHEN)].map(at("when"));
  const amounts = [...text.matchAll(AMOUNT)].map(at("amount"));
  const isInTime = ({ start }) => whens.some((when) => start >= when.start && start < when.end);
  return [...whens, ...amounts.filter((amount) => !isInTime(amount))].sort((a, b) => a.start - b.start);
}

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

export const sentencesOf = (reply) => reply.split(/(?<=[.!?][*"”]*)\s+/).filter((sentence) => sentence.trim() !== "");

/**
 * @param {string} sentence
 * @param {string} job
 */
export function handsOver(sentence, job) {
  if (DOESNT_KNOW.test(normal(sentence))) return false;
  if (TO_A_PARTNER.test(sentence) || PARTNER_DECIDES.test(sentence)) return true;
  const jobWords = keyWords(job);
  return hangs(sentence) && keyWords(sentence).some((word) => jobWords.includes(word));
}

export const hangs = (sentence) => CONDITION.test(sentence) || WAITS_ON.test(sentence);

/** @returns {string | null} */
function periodOf(text) {
  if (EVERY_FEW.test(text)) return null;
  const units = [...text.matchAll(PER)].map((match) => {
    const word = /** @type {string} */ (match.slice(1).find(Boolean)).toLowerCase();
    const single = word.length > 1 ? word.replace(/s$/, "") : word;
    return SHORT[word] ?? SHORT[single] ?? single;
  });
  if (new Set(units).size > 1) return null;
  if (units.length === 1 || new Set(units).size === 1) return units[0];
  return largestAmount(text) > 0 && new RegExp(`\\b${UNIT}\\b`, "i").test(text) ? null : "";
}

function isSamePeriod(sentence, need) {
  const [offered, needed] = [periodOf(sentence), periodOf(need)];
  return offered !== null && needed !== null && (offered === "" || offered === needed);
}

export function offeredFor(reply, need, names = []) {
  const about = sentencesOf(reply).filter(
    (sentence) => !DOESNT_KNOW.test(normal(sentence)) && isAbout(sentence, need, names) && isSamePeriod(sentence, need),
  );
  return Math.max(0, ...about.map(largestAmount));
}

/** @returns {{ needed: number, per: string, converted: number, offered: number, offeredPer: string } | null} */
export function differentUnits(sentence, need) {
  const [per, offeredPer] = [periodOf(need), periodOf(sentence)];
  const [needed, offered] = [largestAmount(need), largestAmount(sentence)];
  if (!per || !offeredPer || per === offeredPer || !needed || !offered) return null;
  return { needed, per, converted: (needed * SECONDS[offeredPer]) / SECONDS[per], offered, offeredPer };
}

export function canBeYes(sentence, need, already) {
  if (hasUnclearAmount(need) || hasUnclearAmount(sentence)) return false;
  if (NO_LIMIT.test(sentence) && largestAmount(sentence) === 0) return !hangs(sentence);
  const hours = openingHours(sentence);
  if (hours && kindsIn(need) === "when") {
    const others = sentence.replace(/\bonly\b/gi, "");
    return isOpen(hours, need) && !hangs(others) && !SAYS_NO.test(normal(others));
  }
  if (hangs(sentence)) return false;
  const isRefusal = /\b(?:no|without) (?!more|less|later|fewer|earlier)/.test(normal(need));
  if ((isRefusal || SAYS_NO.test(normal(sentence))) && !refusesTheSame(sentence, need)) return false;
  const limit = limitIn(need);
  if (limit !== null && waitsIn(sentence).some(({ minutes }) => minutes > limit)) return false;
  if (kindsIn(need) === "when") return HOURS.test(sentence) || hasTimesOf(need, sentence);
  const needed = largestAmount(need);
  if (needed === 0) return true;
  const offers = amountsIn(sentence).map(({ value }) => value);
  return offers.length > 0 && isSamePeriod(sentence, need) && offers.every((offer) => offer + already >= needed);
}

function refusesTheSame(sentence, need) {
  const refused = (text) =>
    [...normal(text).matchAll(/(?:\b(?:no|never|not|without|cannot)|n't)\b((?:\s+[\p{L}'-]+){1,4})/gu)].map(
      ([, words]) => keyWords(words),
    );
  const [wanted, said] = [refused(need).flat(), refused(sentence)];
  return said.length > 0 && said.every(([first]) => wanted.includes(first));
}

function hasUnclearAmount(text) {
  const words =
    /\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|lakhs?|crores?|dozens?)\b/i;
  const numbers = text.replace(NUMBER, " ");
  return /\d\.\d{3}(?!\d)/.test(text) || words.test(numbers.replace(new RegExp(`[\\w-]+[\\s-]+${UNIT}\\b`, "gi"), " "));
}

/**
 * @param {string} sentence
 * @param {string} need
 * @param {string[]} [names]
 */
export function isAbout(sentence, need, names = []) {
  if (kindsIn(need) === "when") return HOURS.test(sentence) || sentence.match(WHEN) !== null;
  const text = names.reduce((left, name) => left.replaceAll(normal(name), " "), normal(sentence));
  const [wanted, said] = [keyWords(need), keyWords(text)];
  if (wanted.length === 0 && largestAmount(need) > 0) return largestAmount(text) > 0 && Boolean(periodOf(text));
  const rows = SAME.filter((row) => wordsOf(need).some((word) => row.includes(word)));
  return (
    wanted.some((word) => said.includes(word)) || wordsOf(text).some((word) => rows.some((row) => row.includes(word)))
  );
}

/**
 * @param {string} count
 * @param {string} unit
 */
const minutesOf = (count, unit) => {
  const place = COUNTS.indexOf(count.toLowerCase());
  const number = place === -1 ? Number(count) : place === 0 ? 0.5 : Math.max(1, place - 2);
  return number * MINUTES[unit.toLowerCase()];
};

const FROM_DAY_ONE = /\b(?:from|on) (?:the (?:very )?first day|day one)\b(?! of\b)/i;

function limitIn(need) {
  if (largestAmount(need) > 0) return null;
  const found = LIMIT.exec(need);
  if (found) return minutesOf(found[1], found[2]);
  return FROM_DAY_ONE.test(need) ? MINUTES.day : null;
}

export const isHowSoon = (need) => STARTING.test(need) && LIMIT.test(need) && limitIn(need) !== null;

export const waitsIn = (sentence) =>
  [...sentence.matchAll(WAIT)].map(([, word, more, count, unit]) => ({
    minutes: minutesOf(count, unit),
    isTheMost: /^within$/i.test(word) || /at most|up to|under|less than/i.test(more),
  }));

const IF_CLAUSE = /\b(?:only )?(?:if|in case|assuming)\b[^,.;]*/gi;
const AN_OUTAGE = /\boutages?\b|\bmany (?:firms|companies|customers|businesses)\b/i;
const ANOTHER_CASE = /\b(?:our|no|not|without|unless|lasts?)\b|n't\b|\d/i;

/**
 * @param {string} sentence
 * @param {string} failure
 */
function inAnOutage(sentence, failure) {
  const isTheDrill = (clause) => {
    const isNamed = failure !== "" && normal(clause).includes(normal(failure));
    return (isNamed || AN_OUTAGE.test(clause)) && !ANOTHER_CASE.test(clause.replaceAll(failure || "\n", " "));
  };
  return sentence.replace(IF_CLAUSE, (clause) => (isTheDrill(clause) ? " " : clause));
}

/**
 * @param {string} reply
 * @param {string} need
 * @param {string} [failure]
 */
export function tooLongAWait(reply, need, failure = "") {
  const limit = limitIn(need);
  if (limit === null) return null;
  const found = sentencesOf(reply).find((sentence) => {
    const [wait, another] = waitsIn(sentence);
    const isSameThing = isAbout(sentence, need) || (STARTING.test(need) && STARTING.test(sentence));
    return (
      wait &&
      !another &&
      !wait.isTheMost &&
      wait.minutes > limit &&
      isSameThing &&
      !CONDITION.test(inAnOutage(sentence, failure))
    );
  });
  return found?.trim() ?? null;
}

/** @returns {string[]} */
export function measuresIn(text) {
  const lengths = [...text.matchAll(new RegExp(`\\b${LENGTH}`, "gi"))].filter(([, count]) => !/^an?$/i.test(count));
  return [
    ...lengths.map(([, count, unit]) => `${minutesOf(count, unit)} minutes`),
    ...amountsIn(text).map(({ value }) => String(value)),
    ...(text.match(WHEN) ?? []).map((time) => time.toLowerCase().replace(/(?<=[a-z])s$/, "")),
  ];
}

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** @returns {{ status: "yes" | "no", quote: string } | null} */
export function hoursFor(reply, need) {
  const sentences = sentencesOf(reply);
  const plain = (sentence) => sentence.replace(/\bonly\b/gi, "");
  const desks = sentences.filter((sentence) => A_DESK.test(sentence) && openingHours(sentence));
  if (desks.length !== 1 || CONDITION.test(plain(desks[0]))) return null;
  if (sentences.some((sentence) => HOURS.test(sentence))) return null;
  const hours = openingHours(desks[0]);
  if (hours && isOpen(hours, need) && !hangs(plain(desks[0]))) return { status: "yes", quote: desks[0].trim() };
  return hours && isClosed(hours, need) ? { status: "no", quote: desks[0].trim() } : null;
}

const PARTS_OF_DAY = { morning: [9, 12], noon: [12, 12], afternoon: [13, 17], evening: [18, 21], night: [21, 26] };

/** @returns {{ days: Set<number>, from: number, to: number } | null} */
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
  const times =
    new RegExp(`\\b${hour}${to}${hour}\\b`, "i").exec(sentence) ??
    new RegExp(`\\bbetween ${hour}\\s+and\\s+${hour}\\b`, "i").exec(sentence);
  if (!times) return { days, from: 0, to: 24 };
  const [from, end] = [hourOf(times[1], times[2], times[3]), hourOf(times[4], times[5], times[6])];
  return { days, from, to: end <= from ? end + 24 : end };
}

function hourOf(hours, minutes = "0", half = "") {
  const isAfternoon = half.toLowerCase() === "pm";
  return (half ? (Number(hours) % 12) + (isAfternoon ? 12 : 0) : Number(hours)) + Number(minutes) / 60;
}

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

function isClosed({ days, from, to }, need) {
  return (need.match(WHEN) ?? []).some((time) => {
    const word = time.toLowerCase().replace(/(?<=[a-z])s$/, "");
    if (word === "weekend") return !days.has(5) && !days.has(6);
    const day = DAYS.indexOf(word.slice(0, 3));
    if (word.endsWith("day") && day !== -1) return !days.has(day);
    const at = /^(\d{1,2})(?::(\d{2}))?\s?(am|pm)?$/.exec(word);
    const [start, end] = at ? Array(2).fill(hourOf(at[1], at[2], at[3])) : (PARTS_OF_DAY[word] ?? [0, 24]);
    return [0, 24].every((later) => start + later >= to || end + later <= from);
  });
}

export const timesIn = (text) => (text.match(WHEN) ?? []).join(" ");

export const kindsIn = (text) => [...new Set(tokensOf(text).map(({ kind }) => kind))].join();

export const wordsOf = (text) => normal(text).match(/\p{L}{3,}/gu) ?? [];

export const keyWords = (text) =>
  (normal(text).match(/\p{L}{4,}/gu) ?? []).filter((word) => !COMMON.has(word)).map((word) => word.slice(0, 5));

const NUMBER = /(\d(?:[\d,.]*\d)?)\s?(k|m|thousand|million|lakhs?|crores?)?\b/gi;

export const largestAmount = (text) => Math.max(0, ...amountsIn(text).map(({ value }) => value));

/** @returns {{ text: string, value: number }[]} */
export function amountsIn(text) {
  const withoutTimes = text
    .replace(/(?<=(?<![\d,.])\d{1,3}(?:[\s]\d{3})*)\s(?=\d{3}(?![\d,]))/g, "")
    .replace(/\b(?:since|in|until|from) (?:19|20)\d{2}\b/gi, " ")
    .replace(WHEN, " ")
    .replace(/\d[\d,.]*\s*-?(?:seconds?|secs?|minutes?|mins?|hours?|days?|weeks?|months?|years?)\b/gi, " ");
  const size = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, lakh: 1e5, lakhs: 1e5, crore: 1e7, crores: 1e7 };
  return [...withoutTimes.matchAll(NUMBER)]
    .map(([found, digits, unit]) => ({
      text: found.trim(),
      value: Number(digits.replaceAll(",", "")) * (size[unit?.toLowerCase() ?? ""] ?? 1),
    }))
    .filter(({ value }) => Number.isFinite(value));
}

export function hasTimesOf(need, text) {
  const said = normal(text);
  return (need.match(WHEN) ?? []).every((time) => {
    const word = time.toLowerCase().replace(/(?<=[a-z])s$/, "");
    return said.includes(word) || (/^(?:satur|sun)day$/.test(word) && said.includes("weekend"));
  });
}
