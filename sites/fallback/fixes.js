// @ts-check
// How to put a wrong answer right, for the person who wrote it. The reasons come from the page's own
// code, in ask.js and reply.js, so what a builder reads here is what a visitor's drill ran into.

/** For a reason that is the same whatever the answer looks like. */
const BY_REASON = {
  "no answer":
    "Open the address in a browser. If the site is there, its bridge page didn't open in time: it must be allowed in a frame, so send no X-Frame-Options and no frame-ancestors for it.",
  "another question": "Copy drill, failure and lasts_minutes from the question into your answer, unchanged.",
  "invalid date": "Set reviewed_on to the day a person last checked this answer, written as 2026-12-23.",
  "out of date": "Check the answer again, then set reviewed_on to the day you did.",
  "names no company it needs": "Add needs: every outside company your service can't run without.",
  "failed company says it is up": 'Answer "stops" when the company that fails is your own.',
  "moving date": "Type the date yourself. A date from the clock says that someone checked it when nobody did.",
};

/** For a reason that ask.js words itself. */
const BY_WORDS = [
  [
    /agent-manifest\.json|bridge/,
    "Serve agent-manifest.json from the root of your site, without a redirect and with the header Access-Control-Allow-Origin: *. Set actions.bridge in it to your bridge page, on the same host. The kit does all of this.",
  ],
  [/answer_drill/, 'Register answer_drill in your bridge, with availability "bridge" and callerOrigins ["*"].'],
  [/bytes/, "Send only the fields in the guide. A long note is the usual cause."],
  [
    /own code failed/,
    "Your code stopped while it was answering. Open your bridge page and look in the browser's console.",
  ],
];

/** For a field that breaks the format. The keys are the fields of an answer. */
const BY_FIELD = {
  format: 'Write "fallback-answer/1".',
  question: "Repeat the question back: drill, failure and lasts_minutes.",
  answer: 'Use one of "works", "stops", "recovers", "unknown" and "declined".',
  back_after_minutes: "Give whole minutes from the start of the failure, 1 or more, as a number without quotes.",
  reviewed_on: "Give the day a person last checked this answer, written as 2026-12-23.",
  tested_on: 'Give the day of the test, written as 2026-12-23. Without a test, write { "type": "statement" }.',
  basis: 'Write { "type": "statement" }, or { "type": "test", "tested_on": "2026-12-23" }.',
  applies_to: 'Say what the answer covers: { "service": "Login codes by text", "plan": "All" }.',
  service: "Name what you sell, in 100 characters or fewer.",
  plan: 'Name the plan this answer covers. "All" covers every plan.',
  hosting: 'Write "own" for your own servers, or "listed" when the company you run on is in needs.',
  note: "Keep the note to 200 characters. It is shown to people, and never counts.",
  switch_minutes: "Say how many minutes it takes to move from one of these companies to another. 0 is fine.",
  any_of: "List one to six companies that can stand in for each other.",
  host: "Use the company's public host name alone, such as telecom.example. No https://, path, port or IP address.",
  name: "Give the company's name as people know it.",
  for: 'Say what you need it for, such as "text delivery".',
  needs:
    "List one to six groups of companies you can't run without. Never list yourself. If you need more, list the six that matter most and add needs_left_out: true.",
  needs_left_out:
    "Write true, without quotes, when you need companies that your list doesn't name. Otherwise leave it out.",
};

/**
 * @param {{ missing: string, detail?: string }} problem What `ask` or `answerProblem` said.
 * @returns {string} What to change, in a sentence or two.
 */
export function howToFix({ missing, detail = "" }) {
  const known = BY_REASON[missing] ?? BY_WORDS.find(([words]) => /** @type {RegExp} */ (words).test(detail))?.[1];
  return String(known ?? BY_FIELD[fieldIn(detail)] ?? "Compare your answer with the examples in the guide.");
}

/** The field a reason is about: the one that is missing, the last one in its path, or one it mentions. */
function fieldIn(detail) {
  const isMissing = detail.match(/required property "(\w+)"/);
  if (isMissing) return isMissing[1];
  const path = detail.match(/^#\/([\w/]+):/);
  if (path) return path[1].split("/").findLast((part) => !/^\d+$/.test(part)) ?? "";
  if (/own host/.test(detail)) return "needs";
  return Object.keys(BY_FIELD).find((field) => new RegExp(`\\b${field}\\b`).test(detail)) ?? "";
}
