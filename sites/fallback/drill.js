// Holds the only copy of the drill's state, and is the only code that changes it. The states are
// section 4.1 of docs/architecture.md, and what a change does is section 4.5.
//
// A new run works on a copy. The finished drill is replaced only when the new one is done, so
// cancelling always brings the earlier verdict back.

import { judge, setupProblem } from "./core/judge.js";
import { nextFailures } from "./core/next-failures.js";
import { nextToAsk } from "./core/plan.js";
import { answerFrom, isOpenToReading, knownAnswers, onlyLists } from "./core/reading.js";
import { companiesOn } from "./core/witness.js";

const NOT_ASKED = { missing: "not asked" };

/**
 * @typedef {{ failure: string, failure_name: string, lasts_minutes: number, accept_minutes: number, main: string, backup: string }} Setup
 * @typedef {{ host: string, name: string, neededBy: string[] }} Offered A company on an approval card.
 * @typedef {{ question: object, main: string, backup: string, answers: Record<string, any>, names: Record<string, string>, networks: Record<string, import("./network.js").Network>, asked: Record<string, string>, readings: Record<string, import("./core/reading.js").Reading> }} Run
 *   `answers` holds only what the companies said. `networks` has which of each company's agent
 *   networks a later challenge would ask. `asked` says when each company was asked.
 * @typedef {Record<string, { needs: { host: string, name: string, for?: string }[], source: string, reviewed_on: string }>} Known
 *   What the user knows about a company, whatever fails. It is typed once (FR-70).
 */

/** The most companies the page remembers a list of. */
export const MAX_KNOWN = 20;

export class Drill {
  #ask;
  #today;
  #now;
  #newId;
  #knownNames;
  #onChange;
  #firstSetup;
  #realFailures;
  /** Goes up with every start and cancel. A reply from an earlier run is dropped (FR-28). */
  #run = 0;
  /** Every verdict gets its own, so a doubt can't move to another one. */
  #lastNumber = 0;
  /** @type {Run | null} The run in progress. */
  #working = null;
  #state;

  /**
   * @param {{ ask: (host: string, question: object, approved: string[], foundNetwork: (network: import("./network.js").Network) => void) => Promise<object>, setup: Setup, names: Record<string, string>, realFailures?: { host: string, name: string }[], today: () => string, now?: () => Date, newId: () => string, onChange?: (state: object) => void }} options
   *   `names` are the companies we know. A supplier can name others, but can't rename these. `realFailures` are
   *   what can fail when both suppliers are the visitor's own. The first is where such a drill starts (FR-89).
   */
  constructor({ ask, setup, names, realFailures = [], today, now = () => new Date(), newId, onChange = () => {} }) {
    this.#ask = ask;
    this.#today = today;
    this.#now = now;
    this.#newId = newId;
    this.#knownNames = names;
    this.#realFailures = realFailures;
    this.#onChange = onChange;
    this.#firstSetup = this.#withOurName(setup);
    this.#state = {
      phase: "setup",
      setup: this.#firstSetup,
      card: null,
      asking: [],
      working: null,
      finished: null,
      earlier: null,
      proposal: null,
      known: /** @type {Known} */ ({}),
    };
  }

  /** What the page shows. Read it, never change it. */
  get state() {
    return this.#state;
  }

  get isBusy() {
    return this.#state.phase === "card" || this.#state.phase === "asking";
  }

  /** Why this set-up can't start, or null when it can. */
  get problem() {
    return this.#problemWith(this.#state.setup);
  }

  #problemWith(setup) {
    const { main, backup, failure } = setup;
    // It would be down by definition, so asking it whether it keeps working makes no sense.
    if (failure === main || failure === backup) return "the failure is one of the suppliers";
    return setupProblem({ question: this.#question("check", setup), main, backup });
  }

  /** Changes the set-up. Nobody is asked until `start`. Refused while a run is in progress. */
  change(part) {
    if (this.isBusy) return;
    this.#set({ setup: this.#withOurName(this.#withAFittingFailure({ ...this.#state.setup, ...part }, part)) });
  }

  /** How many of the two suppliers are ours, made up for the demo. */
  #madeUp({ main, backup }) {
    return [main, backup].filter((host) => Object.hasOwn(this.#knownNames, host)).length;
  }

  /** A made-up cloud can't fail for two real suppliers, or a real one for two made-up ones. A failure that the
   * visitor chose in the same step stays. One supplier of each kind is somebody trying the kit, so that stays too. */
  #withAFittingFailure(setup, part) {
    if (part.failure || !(part.main || part.backup) || this.#realFailures.length === 0) return setup;
    const [first] = this.#realFailures;
    const isReal = this.#realFailures.some(({ host }) => host === setup.failure);
    const { failure, failure_name } = this.#firstSetup;
    if (this.#madeUp(setup) === 0 && Object.hasOwn(this.#knownNames, setup.failure))
      return { ...setup, failure: first.host, failure_name: first.name };
    return this.#madeUp(setup) === 2 && isReal ? { ...setup, failure, failure_name } : setup;
  }

  /**
   * Keeps a drill that the assistant suggests, until the visitor accepts it (FR-07). Nothing else changes.
   * Anything else that happens to the drill drops it, because it was a change to the drill before that.
   * @param {Partial<Setup>} part
   * @param {Record<string, number>} asked Each length that was asked for and isn't offered.
   * @returns {string | null} Why it can't be suggested, or null when the visitor now sees it.
   */
  propose(part, asked) {
    if (this.isBusy) return "busy";
    const setup = this.#withOurName(this.#withAFittingFailure({ ...this.#state.setup, ...part }, part));
    const isMadeUpFailure = this.#realFailures.length > 0 && Object.hasOwn(this.#knownNames, setup.failure);
    const problem = this.#madeUp(setup) === 0 && isMadeUpFailure ? "the failure is made up" : this.#problemWith(setup);
    if (!problem) this.#set({ proposal: { setup, asked } });
    return problem;
  }

  /** The visitor's click on it: sets the drill up and starts it. */
  acceptProposal() {
    const { proposal } = this.#state;
    if (!proposal) return;
    this.change(proposal.setup);
    this.start();
  }

  declineProposal() {
    this.#set({ proposal: null });
  }

  /** The visitor can name a failed company of their own, but not rename one that we know. */
  #withOurName(setup) {
    return { ...setup, failure_name: this.#knownNames[setup.failure] ?? setup.failure_name };
  }

  /**
   * Starts a drill, or runs it again. If only the backup or the accepted downtime changed, the
   * companies would get the same question, so the answers they already gave are kept (FR-33).
   */
  start() {
    if (this.isBusy || this.problem) return;
    const { setup, finished } = this.#state;
    const isSameQuestion =
      finished?.question.failure === setup.failure && finished.question.lasts_minutes === setup.lasts_minutes;
    const keepsAnswers = isSameQuestion && !isSameSetup(finished, setup);
    // What happens to a company was said about one failure of one length. Its list holds for every one.
    const readings = { ...this.#state.known, ...(isSameQuestion && finished.readings) };

    this.#run++;
    this.#working = {
      question: this.#question(keepsAnswers ? finished.question.drill : this.#newId()),
      main: setup.main,
      backup: setup.backup,
      answers: keepsAnswers ? answersThatCame(finished.answers) : {},
      networks: keepsAnswers ? { ...finished.networks } : {},
      asked: keepsAnswers ? { ...finished.asked } : {},
      readings,
      names: {
        ...namesInReadings(readings, finished?.question),
        ...(keepsAnswers && finished.names),
        // We know nothing about a pasted supplier but its address, and another company can't name it.
        [setup.main]: setup.main,
        [setup.backup]: setup.backup,
        ...this.#knownNames,
      },
    };
    this.#planNext();
  }

  /**
   * Fills in what a company didn't say with what the user knows, and judges the same drill again
   * (FR-58). Companies on the reading that weren't asked yet get a card first.
   * @param {string} host
   * @param {import("./core/reading.js").Reading} reading
   */
  enterReading(host, reading) {
    const { phase, finished } = this.#state;
    if (phase !== "done" || !isOpenToReading(finished, host)) return;
    const { needs, source, reviewed_on } = reading;
    const { [host]: _, ...others } = this.#state.known;
    // The newest last, so that the oldest go when there are too many.
    const known = Object.fromEntries(
      [...Object.entries(others), [host, { needs, source, reviewed_on }]].slice(-MAX_KNOWN),
    );
    this.#judgeAgain({ ...finished.readings, [host]: reading }, known);
  }

  /** Runs the finished drill again with another failure, from the list under its verdict (FR-36). */
  runNext(failure) {
    const { phase, finished } = this.#state;
    if (phase !== "done") return;
    this.change({ ...setupOf(finished), failure, failure_name: finished.names[failure] ?? failure });
    this.start();
  }

  removeReading(host) {
    const { phase, finished } = this.#state;
    if (phase !== "done" || !Object.hasOwn(finished.readings, host)) return;
    const { [host]: _, ...others } = finished.readings;
    const { [host]: __, ...known } = this.#state.known;
    this.#judgeAgain(others, known);
  }

  /**
   * Answers the card: asks the companies in `hosts`, and records the others on it as not asked.
   * The promise settles when every one of them has answered or run out of time. It never rejects.
   */
  async approve(hosts) {
    if (this.#state.phase !== "card") return;
    const run = this.#run;
    const working = this.#working;
    const offered = this.#state.card.map((company) => company.host);
    const approved = offered.filter((host) => hosts.includes(host));
    for (const host of offered) if (!approved.includes(host)) working.answers[host] = NOT_ASKED;

    try {
      if (approved.length > 0) this.#set({ phase: "asking", card: null, asking: approved });
      const askOne = async (host) => {
        working.asked[host] = this.#now().toISOString();
        const answer = await this.#ask(host, working.question, approved, (network) => {
          working.networks[host] = network;
        });
        if (run !== this.#run) return;
        working.answers[host] = answer;
        this.#set({ asking: this.#state.asking.filter((other) => other !== host) });
      };
      await Promise.all(approved.map(askOne));
      if (run !== this.#run) return;

      // They answered in any order. From here on nothing may depend on who was fastest.
      working.answers = movedToEnd(working.answers, offered);
      for (const host of approved) working.names = { ...namesIn(working.answers[host]), ...working.names };
      this.#planNext();
    } catch (error) {
      console.error(error);
      if (run === this.#run) this.#stop({ failed: error?.name === "OfflineError" ? "offline" : "error" });
    }
  }

  /** Throws the run away, and goes back to the earlier verdict if there is one. */
  cancel() {
    if (this.isBusy) this.#stop();
  }

  /** Puts back what saved.js has already checked. The verdicts are worked out again, never trusted. */
  restore({ finished, earlier, known = {} }) {
    if (this.#run > 0 || this.#state.phase !== "setup") return;
    const withResult = (drill) =>
      drill && { ...drill, names: { ...drill.names, ...this.#knownNames }, result: this.#judge(drill) };
    this.#lastNumber = Math.max(finished.number, earlier?.number ?? 0);
    this.#set({
      phase: "done",
      setup: setupOf(finished),
      finished: withResult(finished),
      earlier: withResult(earlier),
      known,
    });
  }

  /** Forgets every verdict and goes back to the ready-made drill. */
  reset() {
    this.#run++;
    this.#working = null;
    this.#set({
      phase: "setup",
      setup: this.#firstSetup,
      card: null,
      asking: [],
      finished: null,
      earlier: null,
      known: {},
    });
  }

  #judge(drill) {
    const known = { ...drill, answers: knownAnswers(drill), knownNames: this.#knownNames };
    return { ...judge(known), next_failures: nextFailures({ ...known, lists: onlyLists(drill) }) };
  }

  #judgeAgain(readings, known) {
    const { question, main, backup, answers, networks, asked, names } = this.#state.finished;
    this.#run++;
    this.#working = {
      ...{ question, main, backup, readings },
      answers: { ...answers },
      networks: { ...networks },
      asked: { ...asked },
      names: { ...namesInReadings(readings, question), ...names },
    };
    this.#set({ known });
    this.#planNext();
  }

  #planNext() {
    const { question, main, backup, names } = this.#working;
    const answers = knownAnswers(this.#working);
    const next = nextToAsk({ question, main, backup, answers, knownNames: this.#knownNames });
    if (next.length === 0) return this.#finish();
    const card = next.map((host) => ({ host, name: names[host] ?? host, neededBy: this.#whoNeeds(host) }));
    this.#set({ phase: "card", card, asking: [] });
  }

  #finish() {
    const { answers, readings } = this.#working;
    // Lists of companies that aren't in this drill say nothing about it.
    const ours = Object.fromEntries(Object.entries(readings).filter(([host]) => Object.hasOwn(answers, host)));
    const drill = { ...this.#working, readings: ours };
    const finished = { ...drill, number: ++this.#lastNumber, result: this.#judge(drill) };
    // After a reading, the verdict before it was about the same backup. The one to compare stays.
    const { finished: previous, earlier } = this.#state;
    const other = [previous, earlier].find((drill) => drill && differsOnlyInBackup(drill, finished));
    this.#working = null;
    this.#set({
      phase: "done",
      card: null,
      asking: [],
      finished,
      earlier: other ?? null,
    });
  }

  /** @param {{ failed?: false | "offline" | "error" }} [why] */
  #stop({ failed = false } = {}) {
    this.#run++;
    this.#working = null;
    const { finished, setup } = this.#state;
    this.#set({
      phase: finished ? "done" : "setup",
      setup: finished ? setupOf(finished) : setup,
      card: null,
      asking: [],
      failed,
    });
  }

  /** The suppliers in this run that listed a company, for the card. It is never told (QR-33). */
  #whoNeeds(host) {
    const { main, backup } = this.#working;
    const answers = knownAnswers(this.#working);
    return [main, backup].filter((supplier) => companiesOn(answers[supplier]).some((company) => company.id === host));
  }

  #question(drill, { failure, failure_name, lasts_minutes, accept_minutes } = this.#state.setup) {
    return { drill, failure, failure_name, lasts_minutes, accept_minutes, today: this.#today() };
  }

  #set(part) {
    this.#state = {
      ...this.#state,
      failed: false,
      proposal: null,
      ...part,
      working: this.#working && { ...this.#working },
    };
    this.#onChange(this.#state);
  }
}

const setupOf = ({ question, main, backup }) => ({
  failure: question.failure,
  failure_name: question.failure_name,
  lasts_minutes: question.lasts_minutes,
  accept_minutes: question.accept_minutes,
  main,
  backup,
});

const isSameSetup = (finished, setup) =>
  Object.entries(setupOf(finished)).every(([setting, value]) => setup[setting] === value);

/** Two verdicts are only worth comparing when they answer the same question about another backup. */
function differsOnlyInBackup(a, b) {
  return (
    a.question.drill === b.question.drill &&
    a.question.accept_minutes === b.question.accept_minutes &&
    a.main === b.main &&
    a.backup !== b.backup
  );
}

/** Leaves out companies the user chose not to ask, so the next card offers them again. */
function answersThatCame(answers) {
  return Object.fromEntries(Object.entries(answers).filter(([, answer]) => answer.missing !== NOT_ASKED.missing));
}

/** The same answers, with those of `hosts` last and in that order. */
function movedToEnd(answers, hosts) {
  const others = Object.keys(answers).filter((host) => !hosts.includes(host));
  return Object.fromEntries([...others, ...hosts].map((host) => [host, answers[host]]));
}

// Invisible characters that turn the text around them backwards, and line breaks and the like.
const HIDDEN = /[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

function namesInReadings(readings, question) {
  return Object.assign({}, ...Object.values(readings).map((reading) => namesIn(answerFrom(reading, question))));
}

function namesIn(answer) {
  return Object.fromEntries(companiesOn(answer).map(({ id, name }) => [id, name.replace(HIDDEN, "").trim() || id]));
}
