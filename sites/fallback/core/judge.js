// @ts-check
// Works out the verdict of a drill. The rules are section 8 of docs/requirements.md, and the
// order of the steps is section 4.4 of docs/architecture.md.
//
// A wrong "holds" is the worst mistake this file can make (BR-1). When in doubt, it says
// "not known". What-ifs (BR-9) and plans (BR-12) are optional features and aren't here yet.

import { answerProblem, isDate, isWholeNumber, statedDowntime } from "./answer.js";
import { companyId } from "./host.js";
import { createWitnessCheck } from "./witness.js";

/** Why a drill can't start, or null when it can (BR-10). */
export function setupProblem({ question, main, backup }) {
  if (!companyId(question.failure)) return "choose what fails";
  if (!isWholeNumber(question.lasts_minutes, 1)) return "choose how long the failure lasts";
  if (!isWholeNumber(question.accept_minutes, 0)) return "choose the longest downtime you can accept";
  if (!isDate(question.today)) return "today's date is missing";
  if (companyId(main) !== main || companyId(backup) !== backup) return "choose two suppliers";
  return main === backup ? "choose two different suppliers" : null;
}

/**
 * @param {{ question: import("./answer.js").Question, main: string, backup: string, answers: Record<string, import("./answer.js").Answer>, knownNames?: Record<string, string> }} input
 *   `answers` maps a company ID to its answer, or to `{ missing: reason }`. `missing: "not asked"`
 *   means the user chose not to ask it. A user's own reading is an answer with `from: "user"`.
 *   `knownNames` is the page's own list of companies, so that a false one can't borrow a name (BR-2).
 */
export function judge(input) {
  const problem = setupProblem(input);
  if (problem) throw new TypeError(`The drill can't be judged: ${problem}`);

  const drill = readDrill(input);
  const outcome = decide(drill);
  const deciding = decidingSuppliers(outcome, drill);
  return {
    verdict: outcome.verdict,
    reasons: { main: outcome.main, backup: outcome.backup },
    condition: outcome.verdict === "not_known" ? findCondition(input, drill) : null,
    based_on: findBasis(outcome, deciding, drill),
    one_sided: findOneSided(outcome, deciding, drill),
    unchecked: findUnchecked(deciding, drill),
    if_up: findSilent(deciding, drill),
    shared: findShared(drill),
    ask_next: findGaps(outcome, drill),
    warnings: findWarnings(outcome, deciding, drill),
    readings_used: findReadings(deciding, drill),
  };
}

// --- The verdict -----------------------------------------------------------------------------

/** Looks up the verdict in the six-row table. The first matching row wins. */
function decide(drill) {
  const main = assessSupplier(drill.main, drill);
  const backup = assessSupplier(drill.backup, drill);
  return { verdict: lookUpVerdict(main, backup), main, backup };
}

function lookUpVerdict(main, backup) {
  if (main.status === "fine") return "not_needed";
  if (backup.status === "fine") return "holds";
  if (backup.status === "down") return main.status === "down" ? "fails_too" : "dont_count";
  return backup.reason === "contradicted" ? "dont_count" : "not_known";
}

/** Whether a supplier is fine, down or unclear, and why. */
function assessSupplier(id, drill) {
  const supplier = drill.companies.get(id);
  if (!supplier) return { status: "unclear", reason: "not asked" };
  if (supplier.problem) return { status: "unclear", reason: supplier.problem };
  // The format requires a supplier to list what it needs, even one that says it stops.
  if (!supplier.groups) return { status: "unclear", reason: "names no company it needs" };
  if (supplier.downtime > drill.accept) return { status: "down", reason: "says it is down" };

  const deniedGroups = supplier.groups.filter((group) => everyoneIsDown(group, drill));
  if (deniedGroups.length > 0) return disagreement("contradicted", deniedGroups, drill);

  const fates = supplier.groups.map((group) => ({ group, ...groupFate(group, drill, drill.upAt) }));
  const groupsLaterThan = (minutes) => fates.filter((fate) => fate.downtime > minutes).map((fate) => fate.group);

  const tooLate = groupsLaterThan(drill.accept);
  if (tooLate.length > 0) return disagreement("doesn't add up", tooLate, drill);
  // What it left out may be what fails, so only bad news can come from such a list (BR-20).
  if (supplier.leavesOut) return { status: "unclear", reason: "leaves out companies it needs" };
  if (fates.some((fate) => fate.isOpen)) {
    return { status: "unclear", reason: "a needed company is not confirmed" };
  }
  const laterThanItSays = groupsLaterThan(supplier.downtime);
  if (laterThanItSays.length > 0) {
    return disagreement("says it is up before something it needs", laterThanItSays, drill);
  }
  return { status: "fine", reason: "confirmed" };
}

/** An unclear supplier, with the companies whose word goes against it (FR-24). */
function disagreement(reason, groups, drill) {
  const isDown = ({ id }) => drill.upAt.get(id) > 0;
  const companies = new Map(groups.flatMap((group) => group.companies.filter(isDown)).map((c) => [c.id, c]));
  const disagrees = [...companies.keys()].sort().map((id) => ({
    company: id,
    back_after_minutes: Number.isFinite(drill.upAt.get(id)) ? drill.upAt.get(id) : null,
  }));
  return { status: "unclear", reason, disagrees };
}

/**
 * Silence, a slow switch or a borrowed name is not a contradiction. Bad news from the supplier's own
 * site is one, because the supplier has no reason to invent it.
 */
function everyoneIsDown(group, drill) {
  return group.companies.every(({ id, doubt }) => !hasBorrowedName(doubt) && drill.upAt.get(id) > drill.accept);
}

const hasBorrowedName = (doubt) => doubt !== null && "other" in doubt;

// --- Which companies are confirmed -----------------------------------------------------------

/**
 * When each confirmed company is up, in minutes. Everyone starts unconfirmed and is added only
 * once nothing it needs contradicts it. So companies that only vouch for each other never get in
 * (BR-7), and the order of answers can't matter (FR-21).
 */
function confirmCompanies(drill) {
  const contradicted = new Set();
  for (;;) {
    const upAt = confirmExcept(contradicted, drill);
    const found = [...drill.companies.values()].filter((company) => isUpTooEarly(company, drill, upAt));
    if (found.length === 0) return upAt;
    for (const company of found) contradicted.add(company.id);
  }
}

function confirmExcept(contradicted, drill) {
  const upAt = new Map([[drill.failed, drill.lasts]]); // BR-8: down until the failure ends.
  const waiting = new Set(
    [...drill.companies.values()].filter((c) => !c.problem && c.id !== drill.failed && !contradicted.has(c.id)),
  );
  for (let progress = true; progress; ) {
    progress = false;
    for (const company of waiting) {
      if (!isBackedByItsNeeds(company, drill, upAt)) continue;
      upAt.set(company.id, company.downtime);
      waiting.delete(company);
      progress = true;
    }
  }
  return upAt;
}

/**
 * A company that says it will be down is believed. One that says it will be up needs backing.
 *
 * The two suppliers get no excuse for silence, even when another company needs them. With one, a
 * backup could confirm its telecom, and the telecom could then confirm the backup (BR-7).
 */
function isBackedByItsNeeds(company, drill, upAt) {
  if (company.downtime > drill.accept || !company.groups) return true;
  const excuseSilence = company.id !== drill.main && company.id !== drill.backup;
  return company.groups.every((group) => {
    const fate = groupFate(group, drill, upAt, { excuseSilence });
    return !fate.isOpen && fate.downtime <= drill.accept;
  });
}

/** Whether a confirmed company says it is back before something it needs is (BR-5, BR-6). */
function isUpTooEarly(company, drill, upAt) {
  const isConfirmed = upAt.has(company.id) && company.id !== drill.failed;
  if (!isConfirmed || !company.groups || company.downtime > drill.accept) return false;
  return company.groups.some((group) => {
    const isFullyKnown = group.companies.every(({ id }) => upAt.has(id) || wasUnticked(id, drill));
    return isFullyKnown && groupFate(group, drill, upAt, { excuseSilence: true }).downtime > company.downtime;
  });
}

/**
 * How long a group is out, in the worst case, and whether that rests on someone unconfirmed.
 *
 * We don't know which company the supplier was using. So for each one, the supplier waits for it
 * or switches to another, whichever is quicker, and the worst of those counts.
 *
 * `excuseSilence` is for companies behind a supplier. Fallback asks one step deep, so a gap
 * further back isn't held against them, unless the user chose not to ask (BR-6, BR-14).
 */
function groupFate(group, drill, upAt, { excuseSilence = false } = {}) {
  const isUnknown = ({ id, doubt }) => doubt !== null || !upAt.has(id);
  const isExcused = ({ id, doubt }) => excuseSilence && !doubt && !upAt.has(id) && isSilent(id, drill);

  const downtimes = group.companies.map((company) => (isUnknown(company) ? Infinity : upAt.get(company.id)));
  const downtime = Math.max(
    ...downtimes.map((wait, inUse) => {
      const switches = downtimes.filter((_, other) => other !== inUse).map((up) => up + group.switchMinutes);
      return Math.min(wait, ...switches);
    }),
  );
  if (downtime <= drill.accept) return { downtime, isOpen: false };
  if (group.companies.some(isExcused)) return { downtime: 0, isOpen: false };
  if (group.companies.some(isUnknown)) return { downtime: 0, isOpen: true };
  return { downtime, isOpen: false };
}

/** Gave no usable answer, and not because the user left it out. */
function isSilent(id, drill) {
  const company = drill.companies.get(id);
  return !company || (company.problem !== null && !company.wasUnticked);
}

function wasUnticked(id, drill) {
  return drill.companies.get(id)?.wasUnticked ?? false;
}

// --- What a "not known" depends on -------------------------------------------------------------

/**
 * The result there would be if the silent companies stay up, and which of them it depends on
 * (FR-29, BR-15). Null when even that would leave the result open.
 */
function findCondition(input, drill) {
  const silent = silentNeededCompanies(drill);
  const verdictIfUp = (ids) => {
    const stayingUp = Object.fromEntries(ids.map((id) => [id, workingAnswer(input.question)]));
    return decide(readDrill({ ...input, answers: { ...input.answers, ...stayingUp } })).verdict;
  };

  const verdict = verdictIfUp(silent);
  if (verdict !== "holds" && verdict !== "not_needed") return null;

  let companies = silent;
  for (const id of silent) {
    const others = companies.filter((other) => other !== id);
    if (verdictIfUp(others) === verdict) companies = others;
  }
  return { verdict, companies };
}

/** Sorted, so the same drill always names the same companies. */
function silentNeededCompanies(drill) {
  const listed = [...drill.companies.values()].flatMap(neededCompanies);
  const doubted = new Set(listed.filter((company) => company.doubt).map(({ id }) => id));
  const isCandidate = (id) =>
    id !== drill.failed && id !== drill.main && id !== drill.backup && !doubted.has(id) && !isUsable(id, drill);
  return [...new Set(listed.map(({ id }) => id))].filter(isCandidate).sort();
}

function workingAnswer({ drill, failure, lasts_minutes, today }) {
  return {
    format: "fallback-answer/1",
    question: { drill, failure, lasts_minutes },
    answer: "works",
    reviewed_on: today,
  };
}

// --- What the page says beside the verdict -----------------------------------------------------

/** The suppliers whose status settled the verdict. */
function decidingSuppliers({ verdict, main }, drill) {
  if (verdict === "not_needed") return [drill.main];
  if (verdict === "holds" || verdict === "dont_count") return [drill.backup];
  return main.status === "down" && verdict === "not_known" ? [drill.backup] : [drill.main, drill.backup];
}

/** The companies whose word the verdict rests on (FR-27). None for a "not known". */
function findBasis({ verdict, backup }, deciding, drill) {
  if (verdict === "not_known") return [];
  if (verdict === "dont_count") return [...deciding, ...(backup.disagrees ?? []).map(({ company }) => company)];
  if (verdict === "fails_too") return deciding;
  return unique([...deciding, ...witnesses(deciding, drill)]);
}

/** The needed companies whose word counts. */
function witnesses(suppliers, drill) {
  const needed = suppliers.flatMap((id) => neededCompanies(drill.companies.get(id)));
  return unique(needed.filter(({ id, doubt }) => !doubt && drill.upAt.has(id)).map(({ id }) => id));
}

/** The companies behind good news that only the supplier names, so that link is a claim (BR-18). */
function findOneSided({ verdict }, deciding, drill) {
  if (verdict !== "holds" && verdict !== "not_needed") return [];
  const saysSoToo = (id) => deciding.every((supplier) => drill.companies.get(id)?.serves.includes(supplier));
  return witnesses(deciding, drill).filter((id) => id !== drill.failed && !saysSoToo(id));
}

/** Companies a needed company lists that gave no usable answer, such as "T also needs Cloud X". */
function findUnchecked(deciding, drill) {
  const confirmed = witnesses(deciding, drill).filter((id) => id !== drill.failed);
  return confirmed.flatMap((company) =>
    unique(neededCompanies(drill.companies.get(company)).map(({ id }) => id))
      .filter((id) => id !== drill.failed && !isUsable(id, drill))
      .map((needs) => ({ company, needs })),
  );
}

/**
 * The ones among them that good news hangs on, because nothing else in their group is known to be up (BR-21).
 * A supplier's own silent company never gets this far: it makes the supplier unclear.
 */
function findSilent(deciding, drill) {
  const groups = witnesses(deciding, drill)
    .filter((id) => id !== drill.failed)
    .flatMap((id) => drill.companies.get(id).groups ?? []);
  const isUp = ({ id, doubt }) => !doubt && drill.upAt.get(id) <= drill.accept;
  const open = groups.filter((group) => !group.companies.some(isUp)).flatMap((group) => group.companies);
  return unique(open.map(({ id }) => id).filter((id) => id !== drill.failed && !isUsable(id, drill)));
}

/** Companies both suppliers need (FR-24). */
function findShared(drill) {
  const [byMain, byBackup] = [drill.main, drill.backup].map((id) =>
    unique(neededCompanies(drill.companies.get(id)).map((company) => company.id)),
  );
  return byMain.filter((id) => byBackup.includes(id));
}

/** What is still missing, and who to ask (BR-3). */
function findGaps({ main, backup }, drill) {
  return [
    [drill.main, main],
    [drill.backup, backup],
  ].flatMap(([id, assessment]) => {
    if (assessment.status !== "unclear") return [];
    if (assessment.reason !== "a needed company is not confirmed") {
      return [{ company: id, reason: assessment.reason }];
    }
    return neededCompanies(drill.companies.get(id))
      .filter((company) => company.doubt || !drill.upAt.has(company.id))
      .map((company) => ({ company: company.id, needed_by: id, reason: gapReason(company, drill) }));
  });
}

function gapReason({ id, doubt }, drill) {
  if (doubt) return doubt.reason;
  const company = drill.companies.get(id);
  if (!company) return "not asked";
  return company.problem ?? "something it needs is not confirmed";
}

function findWarnings({ verdict, main, backup }, deciding, drill) {
  const warnings = [];
  const isGoodNews = verdict === "holds" || verdict === "not_needed";
  if (verdict === "not_needed" && backup.status !== "fine") {
    warnings.push({ code: `backup is ${backup.status}`, company: drill.backup }); // BR-4
  }
  if (verdict === "holds" && main.status === "unclear") {
    warnings.push({ code: "main supplier not confirmed", company: drill.main });
  }
  for (const id of isGoodNews ? deciding : []) {
    if (!drill.companies.get(id).hosting) warnings.push({ code: "doesn't say where it runs", company: id }); // BR-16
  }
  for (const id of isGoodNews ? witnesses(deciding, drill) : []) {
    if (drill.companies.get(id)?.leavesOut) warnings.push({ code: "leaves out companies it needs", company: id }); // BR-20
  }
  warnings.push(...findDoubted(drill));
  for (const company of drill.companies.values()) {
    if (company.wasUnticked) warnings.push({ code: "you chose not to ask", company: company.id }); // BR-14
  }
  return warnings;
}

/** Said whatever the verdict is, so that no screen shows one name with two answers (QR-37). */
function findDoubted(drill) {
  const found = new Map();
  for (const supplier of [drill.main, drill.backup]) {
    for (const { id, name, doubt } of neededCompanies(drill.companies.get(supplier))) {
      if (!doubt) continue;
      if (hasBorrowedName(doubt)) {
        const sites = [id, doubt.other].sort();
        found.set(sites.join(), { code: "two sites use one name", company: id, name, sites });
      } else if (doubt.reason === "its name mixes two alphabets") {
        found.set(id, { code: "name mixes two alphabets", company: id, supplier });
      } else {
        found.set(id, { code: "on the supplier's own site", company: id, supplier });
      }
    }
  }
  return [...found.values()];
}

/** The user's own readings the verdict can rest on, however far back they are (BR-13). */
function findReadings(deciding, drill) {
  const seen = new Set();
  const toVisit = [...deciding];
  while (toVisit.length > 0) {
    const id = toVisit.pop();
    if (seen.has(id) || !isUsable(id, drill)) continue;
    seen.add(id);
    toVisit.push(...neededCompanies(drill.companies.get(id)).map((company) => company.id));
  }
  return [...seen].filter((id) => drill.companies.get(id).isReading).sort();
}

// --- Reading the input ---------------------------------------------------------------------------

/** Checks every answer once and resolves its host names, so no rule above handles raw input. */
function readDrill(input) {
  const { question, main, backup, answers } = input;
  const failed = companyId(question.failure);
  const doubtAbout = createWitnessCheck(input);
  const companies = new Map(
    Object.entries(answers).map(([id, answer]) => {
      const problem = answerProblem(answer, question, id);
      return [
        id,
        {
          id,
          problem,
          wasUnticked: answer?.missing === "not asked",
          downtime: problem ? null : statedDowntime(answer),
          groups: problem || !answer.needs ? null : answer.needs.map((group) => readGroup(group, id, doubtAbout)),
          serves: problem || !Array.isArray(answer.serves) ? [] : answer.serves.map(companyId),
          hosting: problem ? null : answer.hosting,
          leavesOut: !problem && answer.needs_left_out === true,
          isReading: answer?.from === "user",
        },
      ];
    }),
  );
  const drill = {
    main,
    backup,
    failed,
    lasts: question.lasts_minutes,
    accept: question.accept_minutes,
    companies,
  };
  return { ...drill, upAt: confirmCompanies(drill) };
}

/** `doubt` says why a company can't back up the one that lists it, or is null. */
function readGroup(group, lister, doubtAbout) {
  return {
    switchMinutes: group.switch_minutes ?? 0,
    companies: group.any_of.map(({ host, name }) => {
      const id = companyId(host);
      return { id, name, doubt: doubtAbout(lister, { id, name }) };
    }),
  };
}

function neededCompanies(company) {
  return company?.groups?.flatMap((group) => group.companies) ?? [];
}

function isUsable(id, drill) {
  return drill.companies.get(id)?.problem === null;
}

function unique(items) {
  return [...new Set(items)];
}
