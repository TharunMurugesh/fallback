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
  isAbout,
  kindsIn,
  LIMIT,
  normal,
  openingHours,
  SAME,
  STARTING,
  sentencesOf,
  timesIn,
  waitsIn,
  wordsOf,
} from "./terms.js";

/** The one it is for: the reader, or a new customer. "Existing customers" and "our partners" are someone else. */
const WHO =
  /\b(?:you|your|new(?: standby)? customers?|(?:any|every|each|all) (?:(?:new|standby|business) )*customers?)\b/;
/** That it is so now. */
const NOW =
  /\b(?:can|may|are|is|gets?|have|has|limit|takes?|we (?:accept|activate|deliver|give|handle|manage|move|process|offer|onboard|open|send|serve|start|support|switch))\b/;
const LENGTH =
  /\b(?:\d+(?:\.\d+)?|half an|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[\s-]+(?:working )?(?:min|minute|hour|day|week|month)s?\b/;
const TIME =
  /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\b(?:weekdays?|weekends?|mornings?|afternoons?|evenings?|nights?|noon|midnight)\b|\d\s?(?:am|pm|k|m)\b/g;
/** Words that change nothing about who, when or how much. A sentence with any other word is for the visitor to read. */
const KNOWN = new Set(
  [
    "a add all also always an and any anyone are around as at be both by can clock do during each even every first for from give given go has have",
    "how in includes including is it its limit live many maximum may more much new no now of off on once one only or our over per",
    "plus ready right running so still straight than that the them then there these they this through to today top up us we what",
    "when while with within without yes you your away available immediately",
    "accept accepts activate activated deliver get gets handle move offer onboard onboarded open operate operates send sends",
    "serve start started starting starts support switch switched switches switching take takes staffed transmit",
    "absolutely certainly definitely easily fully happily indeed simply sure account accounts capacity gateway network platform service system",
    "systems volume volumes assist dedicated help manage process support supports",
    "business company customer customers desk staff standby team",
    "min mins minute minutes hr hrs hour hours day days week weeks month months hourly daily weekly monthly",
    "half two three four five six seven eight nine ten eleven twelve",
  ].flatMap((line) => line.split(" ")),
);
/** A sentence that says nothing about the offer. */
const GREETING =
  /^(?:yes|hello|hi|sure|certainly|absolutely|of course|(?:thanks|thank you)(?: for (?:asking|getting in touch))?)[.!]?$/;
/** "Your need is 30,000 an hour" repeats the note and offers nothing. */
const ASKS = ["need", "needs", "want", "must", "peak", "require"];

/**
 * @param {string} sentence The company's own words.
 * @param {string} need
 * @param {string} reply The whole reply it comes from.
 * @param {number} already What the supplier offers itself, when another company offers the rest.
 * @param {string[]} [names] The companies' own names, which are known words too.
 * @param {string[]} [needs] Every need of the challenge. One reply can answer several.
 * @returns {"yes" | "says so" | "depends"}
 */
export function proofOf(sentence, need, reply, already, names = [], needs = [need]) {
  const kind = LIMIT.test(need) && amountsIn(need).length === 0 ? "limit" : kindsIn(need);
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
  const isHarmless = (other) =>
    GREETING.test(normal(other).trim()) || needs.some((one) => proofOf(other, one, other, already, names) === "yes");
  // A quote of several sentences is read one sentence at a time, its own included.
  return sentencesOf(reply)
    .filter((other) => other.trim() !== sentence.trim())
    .every(isHarmless)
    ? "yes"
    : "says so";
}

/**
 * Whether code knows every word of a sentence that says how things are now. A question proves nothing, and a year
 * is a date.
 * @param {string} sentence @param {string} need @param {string[]} [names]
 */
export function isReadInFull(sentence, need, names = []) {
  const text = names.reduce((left, name) => left.replaceAll(normal(name), " "), normal(sentence));
  if (!NOW.test(text) || /\?|\bmay be\b|\b(?:in|from|since|until|by|for) (?:19|20)\d{2}\b/.test(text)) return false;
  const own = wordsOf(need).filter((word) => !ASKS.includes(word));
  const rows = SAME.filter((row) => own.some((word) => row.includes(word))).flat();
  const words =
    text
      .replace(/\b(?:about|around) (?=\d+ (?:min|hour|day))/g, "") // The length itself has been compared.
      .replace(TIME, " ")
      .match(/\p{L}[\p{L}'-]*/gu) ?? [];
  return words.every((word) => KNOWN.has(word) || own.includes(word) || rows.includes(word));
}
