// @ts-check
// Runs one challenge: our agents ask the supplier's own assistant, then the company that its reply depends on.
// It takes over the runtime's three prompts and never edits its files. Section 5 of docs/architecture.md.

import { setDesk } from "./challenge-desk.js";
import { originOf } from "./core/host.js";
import { GuardedTurn } from "./guarded-turn.js";
import { Needs } from "./needs.js";
import { agentFacts } from "./published.js";
import { setActionWindowPrompt } from "./runtime/action-transport.js";
import { conclusion } from "./words.js";

const SLOTS = ["supplier", "company_behind"]; // The names in fallback_assistant.hocon.
const MESSAGE = "Challenge the result on the page.";
const CHALLENGER = "challenger"; // Our own agent, in the same file.

/** @typedef {{ host: string, name: string, network: string }} Company */
/** @typedef {{ supplier: Company, behind: (Company & { for: string, canBeAsked: boolean })[] }} Companies */
/** @typedef {import("./needs.js").Need} Need */
/** @typedef {{ host: string, question: string, asked_at: string, reply: string | null }} Reply */

/**
 * @typedef {object} Outcome
 * @property {string} handover What the lead asked the challenger for.
 * @property {Reply[]} replies One for each company asked, in order. `reply` is null when none came.
 * @property {{ host: string, question: string, by: "visitor" | "page", why: string }[]} notAsked
 * @property {Need[]} needs How far each need of the visitor got. True after any step, also when it was stopped.
 * @property {string[]} leftOut Parts of the note that nobody took for a need.
 * @property {import("./guard.js").StopReason | "error" | null} stopped
 * @property {{ status?: number, message: string } | null} error What the model's provider answered, for example.
 * @property {number} modelCalls
 * @property {string} model
 *
 * What our own agents say at the end isn't here. Nobody checks that text, and a tester was once told that a
 * need was met when the list said otherwise. Code writes the closing words instead, from the needs.
 */

export class Challenger {
  /** True until the runtime's turn has really ended, which can be later than the outcome. */
  busy = false;
  #engine;
  #showCard;
  #onProgress;
  #onIdle;
  #run = /** @type {any} */ (null);

  /**
   * @param {any} engine The runtime's engine, with its network loaded.
   * @param {object} page
   * @param {(card: { host: string, question: string }) => Promise<boolean>} page.showCard Asks the visitor.
   * @param {(progress: { replies: Reply[], needs: Need[], leftOut: string[] }) => void} [page.onProgress]
   *   Told after every step: the note is split, a company is asked, it replies, the findings are in.
   * @param {() => void} [page.onIdle] Told when another challenge can start.
   */
  constructor(engine, { showCard, onProgress = () => {}, onIdle = () => {} }) {
    this.#engine = engine;
    this.#showCard = showCard;
    this.#onProgress = onProgress;
    this.#onIdle = onIdle;
    engine.onConsent = (info) => this.#onConsent(info);
    engine.onLinkRequired = async () => null; // Never ask the visitor to type an address.
    // The runtime would write down whom it links to, and a tab closed during a challenge would leave the
    // visitor's suppliers in the browser. It reads the link from memory first, so nothing needs it.
    engine._persistLink = async () => {};
    setActionWindowPrompt(() => Promise.reject(new Error("Pop-ups aren't allowed here")));
    this.#emptySlots();
  }

  /**
   * @param {Companies} companies
   * @param {string} note What the visitor wrote about how they use the supplier.
   * @param {string | null} [ticket] What the free model's proxy set aside for it.
   * @param {string} [failure] The name of the company that fails, to ask whether they can take a new customer
   *   on without it (FR-76). Without a name, that isn't asked.
   * @returns {Promise<Outcome>} It settles as soon as the challenge is stopped, and never rejects.
   */
  run({ supplier, behind }, note, ticket = null, failure = "") {
    if (this.busy) throw new Error("A challenge is still running");
    this.busy = true;
    const engine = this.#engine;
    const turn = new GuardedTurn(engine, ticket);
    const { guard } = turn;
    const run = {
      supplier,
      behind,
      /** The company that the reply depends on, once our challenger has named it. */
      followed: /** @type {Company | null} */ (null),
      wasSentBack: false, // It reported that something depends on a company it didn't ask.
      needs: new Needs(
        note,
        failure,
        [supplier, ...behind].map(({ name }) => name),
        behind.length > 0,
      ),
      guard,
      replies: [],
      notAsked: [],
      /** Each company's published facts, on their way. They never reject. @type {Promise<void>[]} */
      reading: [],
      calls: new Map(),
      handover: "",
    };
    this.#run = run;
    this.#fillSlot("supplier", supplier);
    setDesk(this.#deskFor(run));
    const listen = (event) => this.#onTrace(event.detail);
    engine.trace.addEventListener("event", listen);

    const settled = turn.run(
      MESSAGE,
      () => closingWords(run, note),
      () => {
        engine.trace.removeEventListener("event", listen);
        setDesk(null);
        this.#emptySlots();
        this.#run = null;
        this.busy = false;
        this.#onIdle();
      },
    );
    // A stopped challenge has to end at once, so it goes without what hasn't arrived.
    const ready = settled.then(() => (guard.stopped ? undefined : Promise.all(run.reading)));
    return ready.then(() => ({
      handover: run.handover,
      replies: structuredClone(run.replies),
      notAsked: structuredClone(run.notAsked),
      needs: run.needs.list,
      leftOut: [...run.needs.leftOut],
      stopped: guard.stopped ?? (turn.error ? "error" : null),
      error: guard.stopped ? null : turn.error,
      modelCalls: guard.modelCalls,
      model: guard.model,
    }));
  }

  /** Stops the running challenge, for example because the visitor changed the drill. */
  stop() {
    this.#run?.guard.stop("user");
  }

  /** The runtime asks this before it contacts another site. Outside a challenge the answer is no. */
  async #onConsent({ kind, peerOrigin: host, requestText: question }) {
    const run = this.#run;
    if (!run || run.guard.stopped) return "decline";
    const why = kind === "network" ? refusal(run, host, question) : "it isn't a company in this drill";
    if (why) {
      run.notAsked.push({ host, question, by: "page", why });
      return "decline";
    }
    run.guard.pause();
    try {
      const approved = await this.#showCard({ host, question });
      if (run.guard.stopped) return "decline";
      if (!approved) {
        run.notAsked.push({ host, question, by: "visitor", why: "you chose not to" });
        return "decline";
      }
    } finally {
      run.guard.resume();
    }
    run.guard.approve(originOf(host));
    run.replies.push({ host, question, asked_at: new Date().toISOString(), reply: null });
    run.needs.asked(host, question);
    const reading = agentFacts(originOf(host), new AbortController().signal);
    run.reading.push(reading.then((facts) => run.needs.publishes(host, facts)));
    this.#tell(run);
    return "allow";
  }

  /**
   * Copies each reply from the runtime's record of the call, not from our agents' retelling. Only the
   * company's front agent counts, and that is the one the call itself started.
   */
  #onTrace(event) {
    const run = this.#run;
    if (!run || run.guard.stopped) return;
    if (event.kind === "remote_call" && event.phase === "start") run.calls.set(event.id, event.peerOrigin);
    // The runtime writes `origin`, so a company's network can't pass its text off as ours.
    const isOurs = event.origin === location.host;
    if (isOurs && event.kind === "tool" && event.phase === "start" && event.tool === CHALLENGER) {
      run.handover = String(event.args?.request ?? "");
    }
    if (event.kind !== "agent_result" || !event.text.trim()) return;
    const pinned = run.replies.find((reply) => reply.host === run.calls.get(event.parent));
    if (!pinned) return;
    pinned.reply = event.text.trim();
    run.needs.replied(pinned.host, pinned.reply);
    this.#tell(run);
  }

  #tell({ replies, needs }) {
    this.#onProgress({ replies: structuredClone(replies), needs: needs.list, leftOut: [...needs.leftOut] });
  }

  /**
   * What our challenger can do while this challenge runs. Each answer names the next step, and none of
   * them settles anything: needs.js decides what the findings are worth.
   * @returns {import("./challenge-desk.js").Desk}
   */
  #deskFor(run) {
    const { supplier, behind, needs, replies, guard } = run;
    const refused = (next_step) => ({ next_step });
    const numbered = () => needs.list.map(({ text }, index) => ({ need: index + 1, text }));
    const replyOf = (host) => replies.find((entry) => entry.host === host)?.reply ?? null;
    const REPORT = "Call website_report_findings now, with one finding for each need.";
    return {
      splitNote: ({ needs: parts }) => {
        if (guard.stopped) return refused("The challenge was stopped. Stop.");
        if (replies.length > 0) return refused("The supplier has already been asked. Go on with its reply.");
        needs.split(parts);
        this.#tell(run);
        return {
          needs: numbered(),
          question_for_supplier: needs.question,
          next_step: "Call supplier now. Its request is question_for_supplier, word for word.",
        };
      },
      followUp: ({ company, needs: dependent }) => {
        if (replyOf(supplier.host) === null) return refused("The supplier hasn't replied. Call supplier first.");
        if (run.followed) return refused(REPORT);
        const named = findCompany(behind, company);
        if (!named) {
          const names = behind.map(({ name }) => name).join(", ");
          return refused(names ? `Choose one of these: ${names}.` : `No company is behind this one. ${REPORT}`);
        }
        if (!needs.passOn(named.host, dependent, jobOf(named)))
          return refused(`The supplier's reply leaves nothing to this company, so it isn't asked. ${REPORT}`);
        this.#tell(run);
        // Only the supplier knows how it takes customers on. A second card for that would waste an approval.
        if (needs.stillToAsk.length === 0) return refused(`Nothing is left to ask this company. ${REPORT}`);
        if (!named.canBeAsked) return refused(`This company can't be asked. ${REPORT}`);
        run.followed = named;
        this.#fillSlot("company_behind", named);
        return {
          ask_for: needs.stillToAsk,
          next_step:
            "Call company_behind now, with one question that has every item of ask_for, with its amounts, days and times. Don't name the supplier.",
        };
      },
      reportFindings: ({ findings }) => {
        needs.report(findings);
        this.#tell(run);
        const missed = needs.list.findIndex(
          ({ text, status, quote }) => status === "depends" && quote !== "" && !needs.isAboutTheFailure(text),
        );
        const canBeAsked = behind.filter((company) => company.canBeAsked && needs.handsOver(jobOf(company)));
        // Once only, so a model that sees nothing to ask can still finish.
        if (missed !== -1 && !run.followed && !run.wasSentBack && canBeAsked.length > 0 && !guard.stopped) {
          run.wasSentBack = true;
          const jobs = canBeAsked.map(({ name, for: job }) => (job ? `${name} (${job})` : name)).join(", ");
          return refused(
            `Need ${missed + 1} still depends on something: "${needs.list[missed].quote}" If one of these companies does that job, call website_follow_up now: ${jobs}. If none does, call website_report_findings again with the same findings.`,
          );
        }
        guard.conclude();
        return {
          confirmed_by_the_page: Object.fromEntries(needs.list.map(({ status }, index) => [index + 1, status])),
          next_step: "Now answer only: Done.",
        };
      },
    };
  }

  /** The runtime reads a slot when the partner is called, so the second one can wait for the first reply. */
  #fillSlot(slot, { host, network }) {
    this.#engine.top.network.setLink(slot, `${originOf(host)}/${network}`);
  }

  /** The runtime would use a link saved in the browser, such as one from an older version of this page. */
  #emptySlots() {
    const { base, network } = this.#engine.top;
    for (const slot of SLOTS) {
      network.setLink(slot, null);
      this.#engine._forgetLink(base, network.name, slot);
    }
  }
}

/** What a company is and does, in the words that a supplier would use for it. */
const jobOf = (/** @type {any} */ { name, service, for: job }) => [name, service, job].filter(Boolean).join(" ");

/** What the chat remembers of a challenge, so that the visitor can ask about it. */
function closingWords({ supplier, behind, needs, replies }, note) {
  const names = new Map([supplier, ...behind].map(({ host, name }) => [host, name]));
  return conclusion({ note, supplier: supplier.host, needs: needs.list, replies }, (host) => names.get(host) ?? host);
}

/** Why the page won't even show a card, or "" when it will. */
function refusal({ supplier, followed, replies }, host, question) {
  if (host === supplier.host) return "";
  if (host !== followed?.host) return "it isn't a company in this drill";
  // Asked at the same time, the second question couldn't follow from the first reply.
  if (!replies.some((entry) => entry.host === supplier.host && entry.reply)) return "the supplier hasn't replied yet";
  if (namesSupplier(question, supplier)) return "the question names your supplier";
  return "";
}

/** By name, and forgiving, because a model may shorten "Umberfell Telecom Ltd". */
function findCompany(behind, name) {
  const plain = (text) =>
    String(text)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const wanted = plain(name);
  const alike = behind.filter((company) => [plain(company.name), plain(company.host)].includes(wanted));
  if (alike.length > 0) return alike[0];
  const partly = wanted ? behind.filter((company) => plain(company.name).includes(wanted)) : [];
  return partly.length === 1 ? partly[0] : null;
}

/** We don't tell a company who relies on it (QR-33). */
function namesSupplier(question, { host, name }) {
  const words = (text) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const label = host.split(".")[0];
  return [host, label, name].some((term) => words(question).includes(words(term)));
}
