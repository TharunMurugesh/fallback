// @ts-check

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

const WHO =
  /\b(?:you|your|new(?: standby)? (?:customer|client)s?|(?:any|every|each|all) (?:(?:new|standby|business) )*(?:customer|client)s?)\b/;
const NOW =
  /\b(?:can|may|are|is|gets?|have|has|limit|takes?|we (?:accept|activate|deliver|give|handle|manage|move|process|offer|onboard|open|send|serve|start|support|switch)|(?:desk|office|line|team) (?:operates|remains|runs|opens))\b/;
const LENGTH =
  /\b(?:\d+(?:\.\d+)?|half an|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[\s-]+(?:working )?(?:min|minute|hour|day|week|month)s?\b/;
const TIME =
  /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\b(?:weekdays?|weekends?|mornings?|afternoons?|evenings?|nights?|noon|midnight)\b|\d\s?(?:am|pm|k|m)\b/g;
const REPEATS =
  /^(?:(?:therefore|so|yes),? )?(?:this|it|we|our (?:desk|hours))(?: does| do)? (?:covers?|includes?|means we are open)(?: on)?[\s.!]*$/;
const FROM_THE_START = /\b(?:from|on|starting(?: from| on)?|as of) day (?:one|1)\b(?! of\b)/g;
const LATER = /\b(?:from|in|at|on|by|since|until) (?:day|week|month)s?\b/;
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
const GREETING =
  /^(?:yes|hello|hi|sure|certainly|absolutely|of course|(?:thanks|thank you)(?: for (?:asking|getting in touch))?)[.!]?$/;
const FOR_US = "(?: for (?:us|you|this|new customers|(?:new )?standby customers))?";
const THEIRS = `${PARTNER}(?: (?:network|carrier|provider|company|agency|supplier|cent(?:re|er)|checker))?`;
const SET_ASIDE = new RegExp(
  [
    `\\b(?:(?:which|that) )?(?:is|are|been|already) (?:already )?(?:set aside|reserved)${FOR_US} (?:at|with|by) ${THEIRS}`,
    `\\b${THEIRS} (?:has|holds|keeps) (?:already )?(?:set aside|reserved)\\b`,
    `\\b(?:is|are) separate from (?:what )?${THEIRS}`,
  ].join("|"),
  "iu",
);
const POINTS_BACK = /^(?:that|this|it|they|these|those)\b/;
const ASKS = ["need", "needs", "want", "must", "peak", "require"];

/**
 * @param {string} sentence
 * @param {string} need
 * @param {string} reply
 * @param {number} already
 * @param {string[]} [names]
 * @param {string[]} [needs]
 * @param {string[]} [taken]
 * @returns {"yes" | "says so" | "depends"}
 */
export function proofOf(sentence, need, reply, already, names = [], needs = [need], taken = []) {
  const kind = LIMIT.test(need) && amountsIn(need).length === 0 ? "limit" : kindsIn(need);
  if (kind === "when") {
    const [hours, rest] = [withoutRepeats(sentence), withoutRepeats(reply)];
    if (hours !== "" && rest !== reply.trim()) return proofOf(hours, need, rest, already, names, needs, taken);
  }
  const isRead = isReadInFull(sentence, need, names);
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
  if (!isMeasured) return "says so";
  const others = sentencesOf(reply).filter((other) => !sentence.includes(other.trim()));
  const against = others.filter((other) => isMeasured(other) && !canBeYes(other, need, already));
  if (against.some((other) => kind !== "when" || openingHours(other))) return "depends";

  const hasLength = LENGTH.test(text) || waitsIn(sentence).length > 0;
  const isEnough = {
    amount: WHO.test(text) && !hasLength && timesIn(sentence) === "",
    limit: WHO.test(text) && hasLength,
    when: true,
  }[kind];
  if (!isEnough || !isRead || against.length > 0) return "says so";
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
  return sentencesOf(reply)
    .filter((other) => other.trim() !== sentence.trim())
    .every(isHarmless)
    ? "yes"
    : "says so";
}

const DOUBT = /\b(?:i|we) (?:do not|don't) (?:know|have (?:any )?information)(?: (?:if|whether|about|on))*\b/g;

function isDoubtAboutAnother(sentence, need, needs, names) {
  const text = normal(sentence);
  const rest = text.replace(DOUBT, " ");
  if (rest === text || isAbout(sentence, need, names) || hangs(rest.replace(/^\s*(?:if|whether)\b/, " "))) return false;
  if (amountsIn(sentence).length > 0 || waitsIn(sentence).length > 0 || SAYS_NO.test(rest)) return false;
  return needs.some(
    (one) => one !== need && isAbout(sentence, one, names) && hasOnlyKnownWords(rest.replace(/\bmust\b/g, " "), one),
  );
}

const withoutRepeats = (text) =>
  sentencesOf(text)
    .filter((one) => !REPEATS.test(normal(one).replace(TIME, " ").replace(/\s+/g, " ")))
    .join(" ")
    .trim();

/**
 * @param {string} sentence
 * @param {string} need
 * @param {string[]} [names]
 */
export function isReadInFull(sentence, need, names = []) {
  const text = names
    .reduce((left, name) => left.replaceAll(normal(name), " "), normal(sentence))
    .replace(FROM_THE_START, " ")
    .replace(/\bat any time\b/g, " ");
  if (!NOW.test(text) || /\?|\bmay be\b|\b(?:in|from|since|until|by|for) (?:19|20)\d{2}\b/.test(text)) return false;
  return !LATER.test(text) && hasOnlyKnownWords(text, need);
}

/**
 * @param {string} text
 * @param {string} need
 */
function hasOnlyKnownWords(text, need) {
  const own = wordsOf(need).filter((word) => !ASKS.includes(word));
  const rows = SAME.filter((row) => own.some((word) => row.includes(word))).flat();
  const words =
    text
      .replace(/\b(?:about|around) (?=\d+ (?:min|hour|day))/g, "")
      .replace(TIME, " ")
      .match(/\p{L}[\p{L}'-]*/gu) ?? [];
  return words.every((word) => KNOWN.has(word) || own.includes(word) || rows.includes(word));
}

function isSetAside(sentence, need, names) {
  const text = normal(sentence);
  if (!SET_ASIDE.test(text) || hangs(text) || SAYS_NO.test(text) || DOESNT_KNOW.test(text)) return false;
  return isReadInFull(text.replace(SET_ASIDE, " is ").replace(/\b(?:amount|us)\b/g, " "), need, names);
}

/**
 * @param {string} reply
 * @param {string} need
 * @param {string[]} [names]
 */
export function setAsideFor(reply, need, names = []) {
  const sentences = sentencesOf(reply);
  const offered = (sentence = "") =>
    hangs(sentence) || SAYS_NO.test(normal(sentence)) || amountsIn(sentence).length !== 1
      ? 0
      : offeredFor(sentence, need, names);
  const amounts = sentences.map((sentence, at) => {
    if (!isSetAside(sentence, need, names)) return 0;
    const [own, ...more] = amountsIn(sentence);
    if (!own) return POINTS_BACK.test(normal(sentence)) ? offered(sentences[at - 1]) : 0;
    const others = sentences
      .filter((_, index) => index !== at)
      .map(offered)
      .filter(Boolean);
    const isTheOffer = others.length === 0 ? offered(sentence) > 0 : others.includes(own.value);
    return more.length === 0 && isTheOffer ? own.value : 0;
  });
  return Math.max(0, ...amounts);
}
