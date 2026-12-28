// Made-up drills with known answers (QR-01). `area` is the row in section 16 of the architecture,
// and `rules` are the rows and rules of section 8 of the requirements that the case covers.
//
// Unless a case says otherwise: Cloud X fails for 240 minutes, the user accepts 60, the main
// supplier runs on Cloud X and stops, and the date is 2026-12-23.

export const MAIN = "main.example";
export const BACKUP = "backup.example";

const NAMES = {
  "cloud-x": "Cloud X",
  "cloud-y": "Cloud Y",
  t: "Telecom T",
  u: "Telecom U",
  main: "Main",
  backup: "Backup",
  "cloud-x-eu": "X Cloud Ltd.",
  "fake-t": "Telecom T", // A false company under a real one's name.
  "hidden-t": "Tele\u200bcom T", // The same, with a character nobody can see.
  "cyrillic-t": "T\u0435lecom T", // The same, with a Cyrillic letter that looks like an e.
  "accent-t": "Tel\u00e9com T",
  "digit-t": "Te1ecom T",
  "mixed-v": "Tel\u0435com V", // Like no name we know, but no honest name has two alphabets in one word.
  "own.backup": "Telecom T of Backup", // On the backup's own site.
  shill: "Telecom Z", // A false company with a name of its own.
};
/** The page's own list, as `knownNames`. */
const PAGE_LIST = { "t.example": "Telecom T", "u.example": "Telecom U" };
const QUESTION = {
  drill: "d1",
  failure: "cloud-x.example",
  failure_name: "Cloud X",
  lasts_minutes: 240,
  accept_minutes: 60,
  today: "2026-12-23",
};

const company = (key) => ({ host: `${key}.example`, name: NAMES[key] });
/** A group of companies that can stand in for each other. */
const oneOf = (switchMinutes, ...keys) => ({ for: "x", any_of: keys.map(company), switch_minutes: switchMinutes });
const only = (key) => ({ for: "x", any_of: [company(key)] });

const answer = (says, needs, more = {}) => ({
  format: "fallback-answer/1",
  question: { drill: "d1", failure: "cloud-x.example", lasts_minutes: 240 },
  answer: says,
  reviewed_on: "2026-11-01",
  hosting: "own",
  ...(needs && { needs }),
  ...more,
});
const works = (...needs) => answer("works", needs.length > 0 ? needs : undefined);
const stops = (...needs) => answer("stops", needs.length > 0 ? needs : undefined);
const backAfter = (minutes, ...needs) =>
  answer("recovers", needs.length > 0 ? needs : undefined, { back_after_minutes: minutes });
const changed = (original, change) => ({ ...original, ...change });

const NO_ANSWER = { missing: "no answer" };
const NOT_ASKED = { missing: "not asked" };
const MAIN_STOPS = stops(only("cloud-x"));

/** Fills in the usual question and main supplier, and turns short names into hosts. */
function drill({ main = MAIN_STOPS, backup, question = {}, knownNames, ...others }) {
  const answers = { main, backup, ...others };
  return {
    question: { ...QUESTION, ...question },
    main: MAIN,
    backup: BACKUP,
    ...(knownNames && { knownNames }),
    answers: Object.fromEntries(
      Object.entries(answers)
        .filter(([, given]) => given)
        .map(([key, given]) => [`${key}.example`, given]),
    ),
  };
}

const shortFailure = { lasts_minutes: 30 };
const inShort = (given) => changed(given, { question: { drill: "d1", failure: "cloud-x.example", lasts_minutes: 30 } });

export const CASES = [
  // Needed companies
  {
    area: "Needed companies",
    rules: ["Row 2"],
    name: "its only telecom works",
    drill: drill({ backup: works(only("t")), t: works() }),
    verdict: "holds",
  },
  {
    area: "Needed companies",
    rules: ["Row 2"],
    name: "one of two telecoms is down and the switch is quick",
    drill: drill({ backup: works(oneOf(0, "t", "u")), t: stops(), u: works() }),
    verdict: "holds",
  },
  {
    area: "Needed companies",
    rules: ["Row 6"],
    name: "one of two is down and switching takes too long",
    drill: drill({ backup: works(oneOf(90, "t", "u")), t: stops(), u: works() }),
    verdict: "not_known",
  },
  {
    area: "Needed companies",
    rules: ["Row 6", "BR-3"],
    name: "its telecom was never asked",
    drill: drill({ backup: works(only("t")) }),
    verdict: "not_known",
  },
  {
    area: "Needed companies",
    rules: ["Row 6", "BR-3"],
    name: "one of its two needs won't say",
    drill: drill({ backup: works(only("cloud-y"), only("t")), "cloud-y": works(), t: answer("declined") }),
    verdict: "not_known",
  },
  {
    area: "Needed companies",
    rules: ["Row 2"],
    name: "both the backup and its telecom are back in time",
    drill: drill({ backup: backAfter(45, only("t")), t: backAfter(30) }),
    verdict: "holds",
  },
  {
    area: "Needed companies",
    rules: ["Row 5"],
    name: "its telecom is back too late",
    drill: drill({ backup: works(only("t")), t: backAfter(90) }),
    verdict: "dont_count",
  },
  {
    area: "Needed companies",
    rules: ["Row 2"],
    name: "back exactly at the accepted downtime counts as in time",
    drill: drill({ backup: backAfter(60, only("t")), t: backAfter(60) }),
    verdict: "holds",
  },
  {
    area: "Needed companies",
    rules: ["Row 3"],
    name: "back one minute after the accepted downtime is too late",
    drill: drill({ backup: backAfter(61, only("t")), t: works() }),
    verdict: "fails_too",
  },

  // The table
  {
    area: "Verdict table",
    rules: ["Row 1"],
    name: "the main supplier is fine",
    drill: drill({ main: works(only("u")), backup: works(only("t")), t: works(), u: works() }),
    verdict: "not_needed",
  },
  {
    area: "Verdict table",
    rules: ["Row 1", "BR-4"],
    name: "the main supplier is fine and the backup is down",
    drill: drill({ main: works(only("u")), backup: stops(only("t")), u: works() }),
    verdict: "not_needed",
    warns: ["backup is down"],
  },
  {
    area: "Verdict table",
    rules: ["Row 1", "BR-4"],
    name: "the main supplier is fine and the backup is silent",
    drill: drill({ main: works(only("u")), backup: NO_ANSWER, u: works() }),
    verdict: "not_needed",
    warns: ["backup is unclear"],
  },
  {
    area: "Verdict table",
    rules: ["Row 3"],
    name: "both stop",
    drill: drill({ backup: stops(only("cloud-x")) }),
    verdict: "fails_too",
  },

  // Hidden links
  {
    area: "Hidden links",
    rules: ["BR-6"],
    name: "its telecom says it works but runs on the failed cloud",
    drill: drill({ backup: works(only("t")), t: works(only("cloud-x")) }),
    verdict: "not_known",
  },
  {
    area: "Hidden links",
    rules: ["Row 6"],
    name: "two needs and only one confirmed",
    drill: drill({ backup: works(only("cloud-y"), only("t")), "cloud-y": works(), t: NO_ANSWER }),
    verdict: "not_known",
  },
  {
    area: "Hidden links",
    rules: ["Row 5"],
    name: "the backup relies on the main supplier, which stops",
    drill: drill({ backup: works(only("main")) }),
    verdict: "dont_count",
  },
  {
    area: "Hidden links",
    rules: ["BR-6"],
    name: "its telecom needs a cloud that another answer says is down",
    drill: drill({
      backup: works(only("t"), oneOf(5, "cloud-y", "u")),
      t: works(only("cloud-y")),
      "cloud-y": stops(),
      u: works(),
    }),
    verdict: "not_known",
  },

  // Loops
  {
    area: "Loops",
    rules: ["BR-7"],
    name: "a supplier lists itself",
    drill: drill({ backup: works(only("backup")) }),
    verdict: "not_known",
  },
  {
    area: "Loops",
    rules: ["BR-7"],
    name: "a supplier lists itself as one of two",
    drill: drill({ backup: works(oneOf(0, "t", "backup")), t: works() }),
    verdict: "not_known",
  },
  {
    area: "Loops",
    rules: ["BR-7"],
    name: "both suppliers vouch only for each other",
    drill: drill({ main: works(only("backup")), backup: works(only("main")) }),
    verdict: "not_known",
  },
  {
    area: "Loops",
    rules: ["BR-7"],
    name: "the backup and its telecom vouch only for each other",
    drill: drill({ backup: works(only("t")), t: works(only("backup")) }),
    verdict: "not_known",
  },
  {
    area: "Loops",
    rules: ["BR-7", "BR-1"],
    name: "the same, with a silent company beside them",
    drill: drill({ main: NO_ANSWER, backup: works(oneOf(0, "t", "main")), t: works(only("backup")) }),
    verdict: "not_known",
  },

  // The failed company
  {
    area: "Failed company",
    rules: ["Row 5", "BR-8"],
    name: "the backup says it works but lists only the failed cloud",
    drill: drill({ backup: works(only("cloud-x")) }),
    verdict: "dont_count",
  },
  {
    area: "Failed company",
    rules: ["BR-8"],
    name: "a short failure of a company it needs ends in time",
    drill: drill({
      question: shortFailure,
      main: inShort(MAIN_STOPS),
      backup: inShort(backAfter(40, only("cloud-x"))),
    }),
    verdict: "holds",
  },
  {
    area: "Failed company",
    rules: ["BR-8"],
    name: "a needed company is the failed one and claims to work",
    drill: drill({ backup: works(only("cloud-x")), "cloud-x": works() }),
    verdict: "dont_count",
  },
  {
    area: "Failed company",
    rules: ["BR-2"],
    name: "a company with a like name and another host says it works",
    drill: drill({ backup: works(only("cloud-x-eu")), "cloud-x-eu": works() }),
    verdict: "not_known",
  },

  // Times
  {
    area: "Times",
    rules: ["BR-5"],
    name: "the backup says it is back before its telecom is",
    drill: drill({ backup: works(only("t")), t: backAfter(5) }),
    verdict: "not_known",
  },
  {
    area: "Times",
    rules: ["BR-6"],
    name: "its telecom says it is back before something it needs is",
    drill: drill({ backup: backAfter(30, only("t")), t: backAfter(10, only("cloud-y")), "cloud-y": backAfter(20) }),
    verdict: "not_known",
  },
  {
    area: "Times",
    rules: ["BR-5"],
    name: "the slow company of a group may be the one in use",
    drill: drill({ backup: backAfter(10, oneOf(30, "t", "u")), t: works(), u: backAfter(50) }),
    verdict: "not_known",
  },
  {
    area: "Times",
    rules: ["Row 2"],
    name: "the same, when the backup allows for the switch",
    drill: drill({ backup: backAfter(30, oneOf(30, "t", "u")), t: works(), u: backAfter(50) }),
    verdict: "holds",
  },
  {
    area: "Times",
    rules: ["BR-8"],
    name: "the backup is back before the failure it depends on ends",
    drill: drill({
      question: shortFailure,
      main: inShort(MAIN_STOPS),
      backup: inShort(backAfter(20, only("cloud-x"))),
    }),
    verdict: "not_known",
  },

  // Bad input
  {
    area: "Bad input",
    rules: ["BR-1"],
    name: "the switch time is text",
    drill: drill({ backup: works(oneOf("soon", "t", "u")), t: works(), u: works() }),
    verdict: "not_known",
  },
  {
    area: "Bad input",
    rules: ["BR-1"],
    name: "the switch time is negative",
    drill: drill({ backup: works(oneOf(-500, "t", "cloud-x")), t: works() }),
    verdict: "not_known",
  },
  {
    area: "Bad input",
    rules: ["BR-1"],
    name: "the switch time is missing",
    drill: drill({ backup: works(oneOf(undefined, "t", "u")), t: works(), u: works() }),
    verdict: "not_known",
  },
  {
    area: "Bad input",
    rules: ["BR-1"],
    name: "a group is empty",
    drill: drill({ backup: works({ for: "x", any_of: [] }) }),
    verdict: "not_known",
  },
  {
    area: "Bad input",
    rules: ["BR-1"],
    name: "a group has no companies field",
    drill: drill({ backup: works({ for: "x" }) }),
    verdict: "not_known",
  },
  {
    area: "Bad input",
    rules: ["BR-1"],
    name: "a group is null",
    drill: drill({ backup: works(null) }),
    verdict: "not_known",
  },
  {
    area: "Bad input",
    rules: ["BR-1"],
    name: "the needs aren't a list",
    drill: drill({ backup: answer("works", "none") }),
    verdict: "not_known",
  },
  {
    area: "Bad input",
    rules: ["BR-1"],
    name: "a needed company has no name",
    drill: drill({ backup: works({ for: "x", any_of: [{ host: "t.example" }] }), t: works() }),
    verdict: "not_known",
  },
  {
    area: "Bad input",
    rules: ["BR-7"],
    name: "a supplier says it works and lists nothing",
    drill: drill({ backup: works() }),
    verdict: "not_known",
  },
  {
    area: "Bad input",
    rules: ["Row 2"],
    name: "a needed company lists nothing",
    drill: drill({ backup: works(only("t")), t: works() }),
    verdict: "holds",
  },
  {
    area: "Bad input",
    rules: ["Row 2"],
    name: "a host in capitals is the same company",
    drill: drill({ backup: works({ for: "x", any_of: [{ host: "T.Example", name: "Telecom T" }] }), t: works() }),
    verdict: "holds",
  },
  {
    area: "Bad input",
    rules: ["BR-8"],
    name: "the failed company in capitals is still the failed company",
    drill: drill({ backup: works({ for: "x", any_of: [{ host: "CLOUD-X.example", name: "Hosting" }] }) }),
    verdict: "dont_count",
  },
  {
    area: "Bad input",
    rules: ["BR-1"],
    name: "it recovers but gives no time",
    drill: drill({ backup: answer("recovers", [only("t")]), t: works() }),
    verdict: "not_known",
  },

  {
    area: "Bad input",
    rules: ["Row 3", "BR-1"],
    name: "it says stops, and a stray recovery time doesn't soften that",
    drill: drill({ backup: changed(stops(only("t")), { back_after_minutes: 5 }), t: works() }),
    verdict: "fails_too",
  },

  // Main supplier unclear
  {
    area: "Main supplier unclear",
    rules: ["Row 2"],
    name: "the main supplier is silent and the backup is fine",
    drill: drill({ main: NO_ANSWER, backup: works(only("t")), t: works() }),
    verdict: "holds",
    warns: ["main supplier not confirmed"],
  },
  {
    area: "Main supplier unclear",
    rules: ["Row 4"],
    name: "the main supplier is silent and the backup stops",
    drill: drill({ main: NO_ANSWER, backup: stops(only("t")) }),
    verdict: "dont_count",
  },
  {
    area: "Main supplier unclear",
    rules: ["Row 6"],
    name: "the backup needs the silent main supplier",
    drill: drill({ main: NO_ANSWER, backup: works(only("main")) }),
    verdict: "not_known",
  },
  {
    area: "Main supplier unclear",
    rules: ["Row 6", "BR-11"],
    name: "both are silent",
    drill: drill({ main: NO_ANSWER, backup: NO_ANSWER }),
    verdict: "not_known",
  },
  {
    area: "Main supplier unclear",
    rules: ["Row 2"],
    name: "the main supplier is contradicted and the backup is fine",
    drill: drill({ main: works(only("u")), backup: works(only("t")), t: works(), u: stops() }),
    verdict: "holds",
  },

  // Contradicted or only unclear
  {
    area: "Contradicted or only unclear",
    rules: ["Row 5"],
    name: "its only telecom stops",
    drill: drill({ backup: works(only("t")), t: stops() }),
    verdict: "dont_count",
  },
  {
    area: "Contradicted or only unclear",
    rules: ["Row 5"],
    name: "both of its telecoms stop",
    drill: drill({ backup: works(oneOf(5, "t", "u")), t: stops(), u: stops() }),
    verdict: "dont_count",
  },
  {
    area: "Contradicted or only unclear",
    rules: ["BR-11"],
    name: "one stops and the other is silent",
    drill: drill({ backup: works(oneOf(5, "t", "u")), t: stops(), u: NO_ANSWER }),
    verdict: "not_known",
  },
  {
    area: "Contradicted or only unclear",
    rules: ["BR-11"],
    name: "its only telecom is silent",
    drill: drill({ backup: works(only("t")), t: NO_ANSWER }),
    verdict: "not_known",
  },
  {
    area: "Contradicted or only unclear",
    rules: ["BR-2", "BR-11"],
    name: "a company with a like name stops",
    drill: drill({ backup: works(only("cloud-x-eu")), "cloud-x-eu": stops() }),
    verdict: "not_known",
  },

  // Asking less
  {
    area: "Asking less",
    rules: ["BR-14"],
    name: "unticking the telecom that disagrees hides the bad news, and is named",
    drill: drill({ backup: works(only("t")), t: NOT_ASKED }),
    verdict: "not_known",
    warns: ["you chose not to ask"],
  },
  {
    area: "Asking less",
    rules: ["BR-14"],
    name: "an unticked company one step further back counts as down",
    drill: drill({
      backup: works(only("t"), oneOf(0, "u", "cloud-y")),
      t: works(only("cloud-y")),
      u: works(),
      "cloud-y": NOT_ASKED,
    }),
    verdict: "not_known",
  },
  {
    area: "Asking less",
    rules: ["BR-6", "BR-21"],
    name: "a silent company one step further back isn't held against the telecom, and is the condition",
    drill: drill({ backup: works(only("t")), t: works(only("cloud-y")) }),
    verdict: "holds",
    unchecked: [{ company: "t.example", needs: "cloud-y.example" }],
    ifUp: ["cloud-y.example"],
  },
  {
    area: "Asking less",
    rules: ["BR-6", "BR-21"],
    name: "it is no condition when another company in its place is known to stay up",
    drill: drill({ backup: works(only("t")), t: works(oneOf(0, "cloud-y", "u")), u: works() }),
    verdict: "holds",
    unchecked: [{ company: "t.example", needs: "cloud-y.example" }],
    ifUp: [],
  },
  {
    area: "Asking less",
    rules: ["BR-6"],
    name: "the same when that company was asked and stayed silent",
    drill: drill({ backup: works(only("t")), t: works(only("cloud-y")), "cloud-y": NO_ANSWER }),
    verdict: "holds",
    unchecked: [{ company: "t.example", needs: "cloud-y.example" }],
  },

  // Conditions on a "not known"
  {
    area: "Conditions",
    rules: ["BR-15"],
    name: "a silent cloud is named",
    drill: drill({ backup: works(only("cloud-y"), only("t")), t: works(), "cloud-y": NO_ANSWER }),
    verdict: "not_known",
    condition: { verdict: "holds", companies: ["cloud-y.example"] },
  },
  {
    area: "Conditions",
    rules: ["BR-15"],
    name: "only the silent company that matters is named",
    drill: drill({
      backup: backAfter(5, only("cloud-y"), oneOf(5, "t", "u")),
      t: works(),
      u: NO_ANSWER,
      "cloud-y": NO_ANSWER,
    }),
    verdict: "not_known",
    condition: { verdict: "holds", companies: ["cloud-y.example"] },
  },
  {
    area: "Conditions",
    rules: ["BR-15", "BR-5"],
    name: "both are named when the backup allows no time to switch",
    drill: drill({
      backup: works(only("cloud-y"), oneOf(5, "t", "u")),
      t: works(),
      u: NO_ANSWER,
      "cloud-y": NO_ANSWER,
    }),
    verdict: "not_known",
    condition: { verdict: "holds", companies: ["cloud-y.example", "u.example"] },
  },
  {
    area: "Conditions",
    rules: ["BR-15"],
    name: "no condition when another company rules it out",
    drill: drill({ backup: works(only("cloud-y"), only("t")), t: stops(), "cloud-y": NO_ANSWER }),
    verdict: "dont_count",
    condition: null,
  },
  {
    area: "Conditions",
    rules: ["BR-15", "BR-2"],
    name: "no condition on a company with a like name",
    drill: drill({ backup: works(only("cloud-x-eu")), "cloud-x-eu": NO_ANSWER }),
    verdict: "not_known",
    condition: null,
  },
  {
    area: "Conditions",
    rules: ["BR-15"],
    name: "the main supplier's silent cloud would make the backup unneeded",
    drill: drill({ main: works(only("cloud-y")), backup: NO_ANSWER, "cloud-y": NO_ANSWER }),
    verdict: "not_known",
    condition: { verdict: "not_needed", companies: ["cloud-y.example"] },
  },

  // Where it runs
  {
    area: "Where it runs",
    rules: ["BR-16"],
    name: "on its own servers: no warning",
    drill: drill({ backup: works(only("t")), t: works() }),
    verdict: "holds",
    warns: [],
  },
  {
    area: "Where it runs",
    rules: ["BR-16"],
    name: "on a company in its list: no warning",
    drill: drill({ backup: changed(works(only("t")), { hosting: "listed" }), t: works() }),
    verdict: "holds",
    warns: [],
  },
  {
    area: "Where it runs",
    rules: ["BR-16"],
    name: "left out: the same verdict, with a warning",
    drill: drill({ backup: changed(works(only("t")), { hosting: undefined }), t: works() }),
    verdict: "holds",
    warns: ["doesn't say where it runs"],
  },

  // A list that says it isn't complete
  {
    area: "Incomplete lists",
    rules: ["Row 6", "BR-20"],
    name: "the backup leaves out a company it needs, and everyone it lists works",
    drill: drill({ backup: changed(works(only("t")), { needs_left_out: true }), t: works() }),
    verdict: "not_known",
    condition: null,
  },
  {
    area: "Incomplete lists",
    rules: ["Row 5", "BR-20"],
    name: "bad news on such a list still counts",
    drill: drill({ backup: changed(works(only("t")), { needs_left_out: true }), t: stops() }),
    verdict: "dont_count",
  },
  {
    area: "Incomplete lists",
    rules: ["Row 4", "BR-20"],
    name: "the main supplier leaves one out, so the backup may still be needed",
    drill: drill({ main: changed(works(only("t")), { needs_left_out: true }), backup: stops(only("t")), t: works() }),
    verdict: "dont_count",
  },
  {
    area: "Incomplete lists",
    rules: ["Row 2", "BR-6", "BR-20"],
    name: "a telecom behind the backup leaves one out: the same verdict, with a warning",
    drill: drill({ backup: works(only("t")), t: changed(works(only("u")), { needs_left_out: true }) }),
    verdict: "holds",
    warns: ["leaves out companies it needs"],
  },
  {
    area: "Incomplete lists",
    rules: ["Row 2", "BR-20"],
    name: "false means the same as leaving the field out",
    drill: drill({ backup: changed(works(only("t")), { needs_left_out: false }), t: works() }),
    verdict: "holds",
    warns: [],
  },
  {
    area: "Incomplete lists",
    rules: ["Row 6", "BR-1"],
    name: "text instead of true or false makes the answer unusable",
    drill: drill({ backup: changed(works(only("t")), { needs_left_out: "yes" }), t: works() }),
    verdict: "not_known",
  },

  // The user's own readings
  {
    area: "Own readings",
    rules: ["BR-13"],
    name: "a reading of the telecom replaces silence",
    drill: drill({ backup: works(only("t")), t: changed(works(), { from: "user" }) }),
    verdict: "holds",
    readings: ["t.example"],
  },
  {
    area: "Own readings",
    rules: ["BR-13"],
    name: "a real answer rests on no reading",
    drill: drill({ backup: works(only("t")), t: works() }),
    verdict: "holds",
    readings: [],
  },
  {
    area: "Own readings",
    rules: ["BR-13"],
    name: "a reading of the backup rules it out",
    drill: drill({ main: NO_ANSWER, backup: changed(stops(only("t")), { from: "user" }) }),
    verdict: "dont_count",
    readings: ["backup.example"],
  },
  {
    area: "Own readings",
    rules: ["BR-13"],
    name: "a reading that is out of date counts for nothing",
    drill: drill({ backup: works(only("t")), t: changed(works(), { from: "user", reviewed_on: "2025-01-01" }) }),
    verdict: "not_known",
    readings: [],
  },

  // Age and identity
  {
    area: "Age and identity",
    rules: ["Row 2"],
    name: "reviewed exactly 365 days ago still counts",
    drill: drill({ backup: changed(works(only("t")), { reviewed_on: "2025-12-23" }), t: works() }),
    verdict: "holds",
  },
  {
    area: "Age and identity",
    rules: ["Row 6"],
    name: "reviewed 366 days ago is out of date",
    drill: drill({ backup: changed(works(only("t")), { reviewed_on: "2025-12-22" }), t: works() }),
    verdict: "not_known",
  },
  {
    area: "Age and identity",
    rules: ["Row 2"],
    name: "dated tomorrow is fine, because of time zones",
    drill: drill({ backup: changed(works(only("t")), { reviewed_on: "2026-12-24" }), t: works() }),
    verdict: "holds",
  },
  {
    area: "Age and identity",
    rules: ["Row 6"],
    name: "dated two days ahead is invalid",
    drill: drill({ backup: changed(works(only("t")), { reviewed_on: "2026-12-25" }), t: works() }),
    verdict: "not_known",
  },
  {
    area: "Age and identity",
    rules: ["Row 6"],
    name: "a date that doesn't exist is invalid",
    drill: drill({ backup: changed(works(only("t")), { reviewed_on: "2026-02-31" }), t: works() }),
    verdict: "not_known",
  },
  {
    area: "Age and identity",
    rules: ["Row 6"],
    name: "an answer from an earlier drill counts for nothing",
    drill: drill({
      backup: changed(works(only("t")), { question: { drill: "d0", failure: "cloud-x.example", lasts_minutes: 240 } }),
      t: works(),
    }),
    verdict: "not_known",
  },

  // False witnesses. The supplier writes its own list, so it can name a company that it controls.
  {
    area: "False witnesses",
    rules: ["Row 6", "BR-2"],
    name: "a false telecom has the name of the real one that the main supplier needs",
    drill: drill({ main: stops(only("t")), backup: works(only("fake-t")), t: stops(), "fake-t": works() }),
    verdict: "not_known",
    warns: ["two sites use one name"],
    condition: null,
  },
  {
    area: "False witnesses",
    rules: ["Row 6", "BR-2"],
    name: "a false telecom has the name of one on the page's list",
    drill: drill({ backup: works(only("fake-t")), "fake-t": works(), knownNames: PAGE_LIST }),
    verdict: "not_known",
    warns: ["two sites use one name"],
    condition: null,
  },
  {
    area: "False witnesses",
    rules: ["Row 6", "BR-2"],
    name: "the false name differs only by an invisible character",
    drill: drill({ backup: works(only("hidden-t")), "hidden-t": works(), knownNames: PAGE_LIST }),
    verdict: "not_known",
  },
  ...["cyrillic-t", "accent-t", "digit-t"].map((fake) => ({
    area: "False witnesses",
    rules: ["Row 6", "BR-2"],
    name: `the false name only looks like the real one: ${fake}`,
    drill: drill({ backup: works(only(fake)), [fake]: works(), knownNames: PAGE_LIST }),
    verdict: "not_known",
    warns: ["two sites use one name"],
    condition: null,
  })),
  {
    area: "False witnesses",
    rules: ["Row 6", "BR-2"],
    name: "a new name mixes two alphabets in one word",
    drill: drill({ backup: works(only("mixed-v")), "mixed-v": works(), knownNames: PAGE_LIST }),
    verdict: "not_known",
    warns: ["name mixes two alphabets"],
    condition: null,
  },
  {
    area: "False witnesses",
    rules: ["Row 5", "BR-2"],
    name: "a false telecom beside the real one doesn't hide that the real one stops",
    drill: drill({
      backup: works(only("t"), only("fake-t")),
      t: stops(),
      "fake-t": works(),
      knownNames: PAGE_LIST,
    }),
    verdict: "dont_count",
    warns: ["two sites use one name"],
  },
  {
    area: "False witnesses",
    rules: ["Row 2", "BR-2"],
    name: "the real telecom still counts when a false one stands in for it",
    drill: drill({ backup: works(oneOf(0, "t", "fake-t")), t: works(), "fake-t": works(), knownNames: PAGE_LIST }),
    verdict: "holds",
    basedOn: ["backup.example", "t.example"],
    warns: ["two sites use one name"],
  },
  {
    area: "False witnesses",
    rules: ["Row 6", "BR-2"],
    name: "a false telecom that nobody has asked is no condition",
    drill: drill({ backup: works(only("fake-t")), knownNames: PAGE_LIST }),
    verdict: "not_known",
    condition: null,
  },
  {
    area: "False witnesses",
    rules: ["Row 6", "BR-17"],
    name: "a witness is on the supplier's own site",
    drill: drill({ backup: works(only("own.backup")), "own.backup": works() }),
    verdict: "not_known",
    warns: ["on the supplier's own site"],
    condition: null,
  },
  {
    area: "False witnesses",
    rules: ["Row 5", "BR-17"],
    name: "a witness on the supplier's own site can still give bad news",
    drill: drill({ backup: works(only("own.backup")), "own.backup": stops() }),
    verdict: "dont_count",
  },
  {
    area: "False witnesses",
    rules: ["Row 2", "BR-18"],
    name: "both the backup and its telecom state the link",
    drill: drill({ backup: works(only("t")), t: { ...works(), serves: ["Backup.example"] } }),
    verdict: "holds",
    oneSided: [],
  },
  {
    area: "False witnesses",
    rules: ["Row 2", "BR-18"],
    name: "only the backup states the link",
    drill: drill({ backup: works(only("t"), only("u")), t: { ...works(), serves: ["other.example"] }, u: works() }),
    verdict: "holds",
    oneSided: ["t.example", "u.example"],
  },
  {
    area: "False witnesses",
    rules: ["Row 1", "BR-18"],
    name: "only the main supplier states the link, and the backup isn't needed",
    drill: drill({ main: works(only("t")), backup: works(only("u")), t: works(), u: works() }),
    verdict: "not_needed",
    oneSided: ["t.example"],
  },

  // Known limits: wrong in the real world, and no rule can tell from the answers.
  {
    area: "Known limit",
    rules: ["Known limits"],
    isKnownLimit: true,
    name: "the backup's false telecom has a name of its own, and the page shows whose word it is",
    drill: drill({ backup: works(only("shill")), shill: works(), knownNames: PAGE_LIST }),
    verdict: "holds",
    oneSided: ["shill.example"],
  },
  {
    area: "Known limit",
    rules: ["Known limits"],
    isKnownLimit: true,
    name: "the backup names a real telecom that it doesn't use",
    drill: drill({ backup: works(only("u")), u: works(), t: stops(), knownNames: PAGE_LIST }),
    verdict: "holds",
    oneSided: ["u.example"],
  },
  {
    area: "Known limit",
    rules: ["Known limits"],
    isKnownLimit: true,
    name: "the backup leaves out the telecom that stops",
    drill: drill({ backup: works(only("cloud-y")), "cloud-y": works(), t: stops() }),
    verdict: "holds",
    basedOn: ["backup.example", "cloud-y.example"],
  },
];
