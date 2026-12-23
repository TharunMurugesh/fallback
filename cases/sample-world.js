// The made-up companies of the demo, as facts for the kit. Cloud X is only a name that can fail.
// Phase 1 moves these facts to sites/<name>/facts.json, with the real host names.

export const CLOUD_X = { host: "cloud-x.example", name: "Cloud X" };
export const TELECOM_T = { host: "telecom-t.example", name: "Telecom T" };
export const TELECOM_U = { host: "telecom-u.example", name: "Telecom U" };
export const MAIN = "main-supplier.example";
export const FIRST_BACKUP = "backup-one.example";
export const SECOND_BACKUP = "backup-two.example";

const WORKS = { answer: "works" };
const STOPS = { answer: "stops" };
const RECOVERS = { answer: "recovers", restart_minutes: 10 };

const common = { plan: "Enterprise", basis: { type: "statement" }, reviewed_on: "2026-11-01" };
const needs = (purpose, company) => ({ for: purpose, any_of: [company] });

export const FACTS = {
  [MAIN]: {
    ...common,
    service: "Login codes by text",
    hosting: "listed",
    needs: [needs("hosting", CLOUD_X), needs("texts at home", TELECOM_T), needs("texts abroad", TELECOM_U)],
    answers: { [CLOUD_X.host]: RECOVERS, [TELECOM_T.host]: RECOVERS, [TELECOM_U.host]: RECOVERS },
  },
  [FIRST_BACKUP]: {
    ...common,
    service: "Login codes by text",
    hosting: "own",
    needs: [needs("text delivery", TELECOM_T)],
    answers: { [CLOUD_X.host]: WORKS, [TELECOM_T.host]: RECOVERS, [TELECOM_U.host]: WORKS },
  },
  [SECOND_BACKUP]: {
    ...common,
    service: "Login codes by text",
    hosting: "own",
    needs: [needs("text delivery", TELECOM_U)],
    answers: { [CLOUD_X.host]: WORKS, [TELECOM_T.host]: WORKS, [TELECOM_U.host]: RECOVERS },
  },
  [TELECOM_T.host]: {
    ...common,
    service: "Business texts",
    hosting: "listed",
    needs: [needs("hosting", CLOUD_X)],
    answers: { [CLOUD_X.host]: RECOVERS, [TELECOM_T.host]: STOPS, [TELECOM_U.host]: WORKS },
  },
  [TELECOM_U.host]: {
    ...common,
    service: "Business texts",
    hosting: "own",
    answers: { [CLOUD_X.host]: WORKS, [TELECOM_T.host]: WORKS, [TELECOM_U.host]: STOPS },
  },
};
