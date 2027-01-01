// @ts-check
// What a company's sentence proves about a need, once a model has read it as a "yes".
//
// It doesn't look for signs of a "no": companies have endless words for those. A "yes" is only for a sentence that
// code has read in full. It must say who it is for, that it is so now, and a value that is enough, and hold no word
// that code doesn't know. So must every other sentence of the reply, since
// any of them can take the offer back. All else is "says so": the visitor sees the sentence and judges it. A need that can't be
// measured, such as "data must stay in India", never gets further than that (FR-96).

import {
  amountsIn,
  canBeYes,
  DOESNT_KNOW,
  GOES_ON,
  hangs,
  isAbout,
  kindsIn,
  LIMIT,
  normal,
  offeredFor,
  openingHours,
  PARTNER,
  SAME,
  SAYS_NO,
  STARTING,
  sentencesOf,
  timesIn,
  waitsIn,
  wordsOf,
} from "./terms.js";

/** The one it is for: the reader, or a new customer. "Existing customers" and "our partners" are someone else. */
const WHO =
  /\b(?:you|your|new(?: standby)? (?:customer|client)s?|(?:any|every|each|all) (?:(?:new|standby|business) )*(?:customer|client)s?)\b/;
/** That it is so now. */
const NOW =
  /\b(?:can|may|are|is|gets?|have|has|limit|takes?|we (?:accept|activate|deliver|give|handle|manage|move|process|offer|onboard|open|send|serve|start|support|switch)|(?:desk|office|line|team) (?:operates|remains|runs|opens))\b/;
const LENGTH =
  /\b(?:\d+(?:\.\d+)?|half an|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[\s-]+(?:working )?(?:min|minute|hour|day|week|month)s?\b/;
const TIME =
  /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\b(?:weekdays?|weekends?|mornings?|afternoons?|evenings?|nights?|noon|midnight)\b|\d\s?(?:am|pm|k|m)\b/g;
/** "This includes Friday morning", after the hours themselves. Code has worked that out, so the sentence adds nothing. */
const REPEATS =
  /^(?:(?:therefore|so|yes),? )?(?:this|it|we|our (?:desk|hours))(?: does| do)? (?:covers?|includes?|means we are open)(?: on)?[\s.!]*$/;
/** That it is so from the start. "From day one of month three" isn't. */
const FROM_THE_START = /\b(?:from|on|starting(?: from| on)?|as of) day (?:one|1)\b(?! of\b)/g;
/** "From month three" and "in week 6" say that it isn't so yet. "From the first day" does say so. */
const LATER = /\b(?:from|in|at|on|by|since|until) (?:day|week|month)s?\b/;
/** Words that change nothing about who, when or how much. A sentence with any other word is for the visitor to read. */
const KNOWN = new Set(
  [
    "a add all also always an and any anyone are around as at be both by can clock do during each even every first for from give given go has have",
    "how in includes including is it its limit live many maximum may more much new no now of off on once one only or our over per",
    "plus ready right running so still straight than that the them then there these they this through to today top up us we what",
    "when while with within without yes you your away available immediately",
    "accept accepts activate activated deliver get gets handle move offer onboard onboarded open operate operates send sends",
    "serve start started starting starts support switch switched switches switching take takes staffed transmit",
    "accommodate allowed between authorized authorised operational permitted receive remain remains store therefore",
    "absolutely certainly definitely easily fully happily indeed simply sure account accounts capacity gateway network platform service system",
    "systems volume volumes assist dedicated help manage process support supports",
    "business client clients company customer customers desk staff standby team",
    "min mins minute minutes hr hrs hour hours day days week weeks month months hourly daily weekly monthly",
    "half two three four five six seven eight nine ten eleven twelve",
  ].flatMap((line) => line.split(" ")),
);
/** A sentence that says nothing about the offer. */
const GREETING =
  /^(?:yes|hello|hi|sure|certainly|absolutely|of course|(?:thanks|thank you)(?: for (?:asking|getting in touch))?)[.!]?$/;
const FOR_US = "(?: for (?:us|you|this|new customers|(?:new )?standby customers))?";
const THEIRS = `${PARTNER}(?: (?:network|carrier|provider|company|agency|supplier|cent(?:re|er)|checker))?`;
/** An amount that is held for the supplier at the company behind it, as in "already set aside for us at our telecom". */
const SET_ASIDE = new RegExp(
  [
    `\\b(?:(?:which|that) )?(?:is|are|been|already) (?:already )?(?:set aside|reserved)${FOR_US} (?:at|with|by) ${THEIRS}`,
    `\\b${THEIRS} (?:has|holds|keeps) (?:already )?(?:set aside|reserved)\\b`,
    `\\b(?:is|are) separate from (?:what )?${THEIRS}`,
  ].join("|"),
  "iu",
);
/** "That is already set aside" is about the sentence before it. */
const POINTS_BACK = /^(?:that|this|it|they|these|those)\b/;
/** "Your need is 30,000 an hour" repeats the note and offers nothing. */
const ASKS = ["need", "needs", "want", "must", "peak", "require"];

/**
 * @param {string} sentence The company's own words.
 * @param {string} need
 * @param {string} reply The whole reply it comes from.
 * @param {number} already What the supplier offers itself, when another company offers the rest.
 * @param {string[]} [names] The companies' own names, which are known words too.
 * @param {string[]} [needs] Every need of the challenge. One reply can answer several.
 * @param {string[]} [taken] Sentences that decide another need, which isn't a "yes". They already count there, so the
 *   answer as a whole is no better for leaving them out here.
 *
 * "I don't know" about another need takes nothing back either, and that need has its own status.
 * @returns {"yes" | "says so" | "depends"}
 */
export function proofOf(sentence, need, reply, already, names = [], needs = [need], taken = []) {
  const kind = LIMIT.test(need) && amountsIn(need).length === 0 ? "limit" : kindsIn(need);
  if (kind === "when") {
    const [hours, rest] = [withoutRepeats(sentence), withoutRepeats(reply)];
    if (hours !== "" && rest !== reply.trim()) return proofOf(hours, need, rest, already, names, needs, taken);
  }
  const isRead = isReadInFull(sentence, need, names);
  // "You can send 50,000 an hour" names no thing, so it can only be about what was asked.
  const isAboutIt =
    isAbout(sentence, need, names) ||
    (kind === "amount" && isRead) ||
    (kind === "limit" && STARTING.test(need) && STARTING.test(sentence));
  if (!isAboutIt || !canBeYes(sentence, need, already)) return "depends";
  const text = normal(sentence);
  const isMeasured = {
    amount: (one) => amountsIn(one).length > 0,
    when: (one) => timesIn(one) !== "",
    limit: (one) => LENGTH.test(normal(one)),
  }[kind];
  if (!isMeasured) return "says so"; // Nothing to measure, or an amount and a day in one.
  // "New customers are limited to 500", said in the next sentence, takes the first one back.
  const others = sentencesOf(reply).filter((other) => !sentence.includes(other.trim()));
  const against = others.filter((other) => isMeasured(other) && !canBeYes(other, need, already));
  // A day in another sentence can be about anything, such as "Invoices go out on Mondays". Opening hours can't.
  if (against.some((other) => kind !== "when" || openingHours(other))) return "depends";

  const hasLength = LENGTH.test(text) || waitsIn(sentence).length > 0;
  const isEnough = {
    amount: WHO.test(text) && !hasLength && timesIn(sentence) === "", // "In three weeks" and "on Sundays" say more.
    limit: WHO.test(text) && hasLength,
    when: true, // A desk is open for everybody.
  }[kind];
  if (!isEnough || !isRead || against.length > 0) return "says so";
  // Code doesn't look for a take-back either: there are endless ways to word one. The rest has to be harmless.
  const isTaken = (other) =>
    taken.some((one) => normal(one) === normal(other)) &&
    !isAbout(other, need, names) &&
    !POINTS_BACK.test(normal(other)) &&
    !GOES_ON.test(normal(other));
  const isHarmless = (other) =>
    isTaken(other) ||
    isDoubtAboutAnother(other, need, needs, names) ||
    GREETING.test(normal(other).trim()) ||
    needs.some((one) => isSetAside(other, one, names) || proofOf(other, one, other, already, names) === "yes");
  // A quote of several sentences is read one sentence at a time, its own included.
  return sentencesOf(reply)
    .filter((other) => other.trim() !== sentence.trim())
    .every(isHarmless)
    ? "yes"
    : "says so";
}

const DOUBT = /\b(?:i|we) (?:do not|don't) (?:know|have (?:any )?information)(?: (?:if|whether|about|on))*\b/g;

/**
 * "I don't know if data stays in India", beside an amount that is enough. Every word of it must be known or from
 * that other need, and it may measure nothing, or "and our limit is 500" could hide behind it.
 */
function isDoubtAboutAnother(sentence, need, needs, names) {
  const text = normal(sentence);
  const rest = text.replace(DOUBT, " ");
  if (rest === text || isAbout(sentence, need, names) || hangs(rest.replace(/^\s*(?:if|whether)\b/, " "))) return false;
  if (amountsIn(sentence).length > 0 || waitsIn(sentence).length > 0 || SAYS_NO.test(rest)) return false;
  return needs.some(
    (one) => one !== need && isAbout(sentence, one, names) && hasOnlyKnownWords(rest.replace(/\bmust\b/g, " "), one),
  );
}

/** Only the days and times of the need can be left out here, because the other sentences still have to hold for them. */
const withoutRepeats = (text) =>
  sentencesOf(text)
    .filter((one) => !REPEATS.test(normal(one).replace(TIME, " ").replace(/\s+/g, " ")))
    .join(" ")
    .trim();

/**
 * Whether code knows every word of a sentence that says how things are now. A question proves nothing, and a year
 * is a date.
 * @param {string} sentence @param {string} need @param {string[]} [names]
 */
export function isReadInFull(sentence, need, names = []) {
  const text = names
    .reduce((left, name) => left.replaceAll(normal(name), " "), normal(sentence))
    .replace(FROM_THE_START, " ")
    .replace(/\bat any time\b/g, " ");
  if (!NOW.test(text) || /\?|\bmay be\b|\b(?:in|from|since|until|by|for) (?:19|20)\d{2}\b/.test(text)) return false;
  return !LATER.test(text) && hasOnlyKnownWords(text, need);
}

/** @param {string} text In the form that `normal` gives. @param {string} need */
function hasOnlyKnownWords(text, need) {
  const own = wordsOf(need).filter((word) => !ASKS.includes(word));
  const rows = SAME.filter((row) => own.some((word) => row.includes(word))).flat();
  const words =
    text
      .replace(/\b(?:about|around) (?=\d+ (?:min|hour|day))/g, "") // The length itself has been compared.
      .replace(TIME, " ")
      .match(/\p{L}[\p{L}'-]*/gu) ?? [];
  return words.every((word) => KNOWN.has(word) || own.includes(word) || rows.includes(word));
}

/** Whether a sentence says that an amount is held for the supplier at the company behind it, and nothing else. */
function isSetAside(sentence, need, names) {
  const text = normal(sentence);
  if (!SET_ASIDE.test(text) || hangs(text) || SAYS_NO.test(text) || DOESNT_KNOW.test(text)) return false;
  // What is left must be known words, or "shared with three other firms" would slip through.
  return isReadInFull(text.replace(SET_ASIDE, " is ").replace(/\b(?:amount|us)\b/g, " "), need, names);
}

/**
 * How much of what the supplier offers may be added to what the company behind it offers: only an amount that is
 * set aside there. Otherwise the two can be one and the same capacity, and the sum would promise too much (FR-98).
 * @param {string} reply The supplier's own. @param {string} need @param {string[]} [names]
 */
export function setAsideFor(reply, need, names = []) {
  const sentences = sentencesOf(reply);
  /** The one amount that a sentence offers. 0 when there is none, or when it names several. */
  const offered = (sentence = "") =>
    hangs(sentence) || SAYS_NO.test(normal(sentence)) || amountsIn(sentence).length !== 1
      ? 0
      : offeredFor(sentence, need, names);
  const amounts = sentences.map((sentence, at) => {
    if (!isSetAside(sentence, need, names)) return 0;
    const [own, ...more] = amountsIn(sentence);
    if (!own) return POINTS_BACK.test(normal(sentence)) ? offered(sentences[at - 1]) : 0;
    // "4,000 are set aside" says nothing about the 10,000 that it offers.
    const others = sentences
      .filter((_, index) => index !== at)
      .map(offered)
      .filter(Boolean);
    const isTheOffer = others.length === 0 ? offered(sentence) > 0 : others.includes(own.value);
    return more.length === 0 && isTheOffer ? own.value : 0;
  });
  return Math.max(0, ...amounts);
}
