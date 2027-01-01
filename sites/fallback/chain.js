// The one link that a visitor must not miss, as a small picture: the company that fails, the one that goes down with
// it, and both suppliers that need that one (FR-104).

import { knownAnswers } from "./core/reading.js";
import { companiesOn } from "./core/witness.js";
import { el } from "./dom.js";
import { answerInShort, duration } from "./words.js";

/**
 * Who is in the picture, or null when there is nothing to show. It is drawn only from what the companies
 * themselves said, and only when the backup says it keeps working and the company behind both says otherwise.
 * @param {any} finished
 * @returns {{ failed: string, between: string, main: string, backup: string } | null}
 */
export function chainIn(finished) {
  const { question, main, backup, result } = finished;
  const answers = knownAnswers(finished);
  const { failure: failed } = question;
  if (result.verdict !== "dont_count") return null;
  // With a second company to switch to, a supplier doesn't go down with the first.
  const needsIt = (host, company) =>
    (answers[host]?.needs ?? []).some((group) => {
      const listed = companiesOn({ needs: [group] });
      return listed.length === 1 && listed[0].id === company;
    });
  const isTheirWord = (host) => answers[host] && answers[host].from !== "user";
  const between = (result.reasons.backup.disagrees ?? []) // Nobody disagrees with a backup that says it goes down.
    .map(({ company }) => company)
    .find((company) => company !== failed && [main, backup].every((host) => needsIt(host, company)));
  if (!between || !needsIt(between, failed) || ![main, backup, between].every(isTheirWord)) return null;
  return { failed, between, main, backup };
}

/** @param {any} finished @returns {HTMLElement[]} Empty when there is nothing to show. */
export function drawChain(finished) {
  const chain = chainIn(finished);
  if (!chain) return [];
  const { question, names } = finished;
  const answers = knownAnswers(finished);
  const name = (host) => (host === question.failure ? question.failure_name : (names[host] ?? host));
  const [failed, between, main, backup] = [chain.failed, chain.between, chain.main, chain.backup].map(name);
  const { back_after_minutes: minutes } = answers[chain.between];
  const down = minutes === undefined ? "stops" : `down for ${duration(minutes)}`;
  const box = (title, text, state, role = "") =>
    el("div", { class: "chain-box", "data-state": state }, [
      ...(role ? [el("span", { class: "tm-label" }, role)] : []),
      el("strong", {}, [el("bdi", {}, title)]),
      el("span", { class: "chain-says" }, text),
    ]);
  const mainSays = answerInShort(answers[chain.main], question, chain.main).text;
  const label = `${failed} fails. ${between} needs it, and ${minutes === undefined ? "stops" : `will be ${down}`}. ${main} and ${backup} both need ${between}.`;
  return [
    el("div", { class: "chain", role: "img", "aria-label": label }, [
      box(failed, "✕ fails", "bad"),
      el("div", { class: "chain-line" }),
      box(between, `✕ ${down}`, "bad"),
      el("div", { class: "chain-line" }),
      el("div", { class: "chain-fork" }),
      el("div", { class: "chain-pair" }, [
        box(main, mainSays, "", "Main supplier"),
        box(backup, "Says it keeps working", "", "Backup"),
      ]),
    ]),
  ];
}
