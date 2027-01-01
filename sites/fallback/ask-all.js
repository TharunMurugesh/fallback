import { ask } from "./ask.js";
import { answerProblem } from "./core/answer.js";
import { companyId } from "./core/host.js";
import { judge } from "./core/judge.js";
import { companiesOn } from "./core/witness.js";
import { answerInShort } from "./words.js";

const LENGTHS = [30, 240, 1440];
const ACCEPTED = 60;
const AT_ONCE = 5;
const ANOTHER = "another-supplier.example";
const SAYS_WHAT_HAPPENS = ["works", "stops", "recovers"];

/** @typedef {{ failure: string, lasts_minutes: number, says: string, reviewed_on?: string, problem: { missing: string, detail: string } | null, warnings: string[] }} Checked */

/**
 * @param {{ host: string, failures: string[], today: string }} site
 * @returns {Promise<Checked[]>}
 */
export async function askAll({ host, failures, today }) {
  const askedAbout = new Set();
  const needed = new Set();
  const askAbout = async (failure, lengths) => {
    askedAbout.add(failure);
    const questions = lengths.map((lasts_minutes) => ({ failure, lasts_minutes, today }));
    return Promise.all(
      questions.map(async (question) => {
        const answer = await askOnce(host, question);
        for (const { id } of companiesOn(answer)) if (id) needed.add(id);
        return check(host, question, answer);
      }),
    );
  };

  const [first] = await askAbout(failures[0], LENGTHS.slice(0, 1));
  if (["no format", "no answer"].includes(first.problem?.missing)) return [first];
  const checked = [first, ...(await askAbout(failures[0], LENGTHS.slice(1)))];
  for (let rest = failures.slice(1); rest.length > 0; rest = [...needed].filter((id) => !askedAbout.has(id))) {
    for (let from = 0; from < rest.length; from += AT_ONCE) {
      const some = rest.slice(from, from + AT_ONCE);
      checked.push(...(await Promise.all(some.map((failure) => askAbout(failure, LENGTHS)))).flat());
    }
  }
  return checked;
}

export async function reviewDate({ host, failure, lasts_minutes, today }) {
  return (await askOnce(host, { failure, lasts_minutes, today })).reviewed_on ?? null;
}

function askOnce(host, { failure, lasts_minutes, today }) {
  return ask(host, fullQuestion({ failure, lasts_minutes, today }), [host]);
}

const fullQuestion = ({ failure, lasts_minutes, today }) => ({
  ...{ drill: "checker", failure, failure_name: failure, lasts_minutes },
  ...{ accept_minutes: ACCEPTED, today },
});

/** @returns {Checked} */
function check(host, asked, answer) {
  const question = fullQuestion(asked);
  const { failure, lasts_minutes } = asked;
  const missing = answerProblem(answer, question, host);
  const says = answerInShort(answer, question, host).text;
  const isUsable = missing === null;
  const isAllowed = isUsable || missing === "unknown" || missing === "declined";
  return {
    ...{ failure, lasts_minutes, says },
    reviewed_on: answer.reviewed_on,
    problem: isAllowed ? null : { missing, detail: answer.detail ?? `${says}.` },
    warnings: isUsable ? warningsAbout(host, question, answer) : [],
  };
}

function warningsAbout(host, question, answer) {
  const { reasons } = judge({ question, main: host, backup: ANOTHER, answers: { [host]: answer } });
  const isContradicted = ["contradicted", "doesn't add up", "says it is up before something it needs"];
  const failsToo = companiesOn(answer).some(({ id }) => id === companyId(question.failure));
  return [
    ...(failsToo && isContradicted.includes(reasons.main.reason) ? ["contradicts its own list"] : []),
    ...(!answer.needs && SAYS_WHAT_HAPPENS.includes(answer.answer) ? ["lists no company"] : []),
    ...(answer.needs_left_out ? ["leaves out companies it needs"] : []),
    ...(answer.hosting ? [] : ["doesn't say where it runs"]),
  ];
}
