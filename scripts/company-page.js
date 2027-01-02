import { inWords, list } from "../sites/fallback/words.js";

const SAYS = {
  works: () => "We keep working.",
  stops: () => "We stop, and can't say for how long.",
  recovers: ({ restart_minutes, back_after_minutes }) =>
    back_after_minutes === undefined
      ? `We stop, and are back ${inWords(restart_minutes)} after the outage ends.`
      : `We stop, and are back ${inWords(back_after_minutes)} after the outage starts.`,
  unknown: () => "We don't know.",
  declined: () => "We'd rather not say.",
};

/** @param {{ brand: string, facts: Record<string, any>, names: Record<string, string>, isMadeUp: boolean }} company */
export function pageWords({ brand, facts, names, isMadeUp }) {
  const needs = (facts.needs ?? []).map(({ any_of }) => any_of.map(({ name }) => name).join(" or "));
  const known = { ...names, ...Object.fromEntries((facts.needs ?? []).flatMap(namesIn)) };
  const answers = Object.entries(facts.answers)
    .map(([host, answer]) => [known[host] ?? host, SAYS[answer.answer](answer)])
    .filter(([name]) => name !== brand);

  return {
    brand: asHtml(brand),
    service: asHtml(facts.service),
    note_mark: isMadeUp ? '<a class="note-mark" href="#made-up" aria-label="Note about this company">*</a>' : "",
    made_up: isMadeUp
      ? `<p class="tm-body made-up" id="made-up" role="note"><span aria-hidden="true">*</span> ${asHtml(brand)} is a made-up company in the demo of Fallback, which finds out whether a backup supplier would fail too. It is made up so that we never speak for a real one. The site works: its answers and its assistant are live, so you can test them.</p>`
      : "",
    terms: termsSection(facts.agent_facts ?? []),
    more:
      facts.on_request?.length > 0
        ? '<p class="tm-body">Not all our terms are on this page. Ask us about yours.</p>'
        : "",
    answers: answers
      .map(([name, says]) => `<div><dt>${asHtml(name)}</dt><dd>${asHtml(says)}</dd></div>`)
      .join("\n          "),
    needs:
      needs.length > 0
        ? `We can't run without ${asHtml(list(needs))}.${facts.needs_left_out ? " This list isn't complete: we need others too." : ""}`
        : "",
    source: `${facts.basis.type === "test" ? `We tested this on ${day(facts.basis.tested_on)}.` : "This is our statement. We haven't tested it."} Last checked on ${day(facts.reviewed_on)}.`,
  };
}

function termsSection(facts) {
  if (facts.length === 0) return "";
  const items = facts.map((fact) => `          <li>${asHtml(fact)}</li>`);
  return [
    '<section class="terms tm-panel tm-glass">',
    '        <h2 class="tm-title">What customers should know</h2>',
    '        <ul class="tm-body">',
    ...items,
    "        </ul>",
    "      </section>",
  ].join("\n");
}

const namesIn = ({ any_of }) => any_of.map(({ host, name }) => [host, name]);

const day = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });

const asHtml = (text) => String(text).replace(/[&<>"']/g, (character) => `&#${character.codePointAt(0)};`);
