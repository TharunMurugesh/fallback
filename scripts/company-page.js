// The words on a company's own page, from its facts. People read these. A drill reads facts.json.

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

/**
 * What goes into the double braces of kit/index.html, as HTML.
 * @param {{ brand: string, facts: Record<string, any>, names: Record<string, string>, isMadeUp: boolean }} company
 *   `names` are what other companies are called, by host. The ones it needs already have a name in its facts.
 */
export function pageWords({ brand, facts, names, isMadeUp }) {
  const needs = (facts.needs ?? []).map(({ any_of }) => any_of.map(({ name }) => name).join(" or "));
  const known = { ...names, ...Object.fromEntries((facts.needs ?? []).flatMap(namesIn)) };
  const answers = Object.entries(facts.answers)
    .map(([host, answer]) => [known[host] ?? host, SAYS[answer.answer](answer)])
    .filter(([name]) => name !== brand); // Whether it works while it is down itself isn't worth a line.

  return {
    brand: asHtml(brand),
    service: asHtml(facts.service),
    made_up: isMadeUp
      ? '<p class="made-up">This company is made up. It belongs to the demo of Fallback, which finds out whether a backup supplier would fail too.</p>'
      : "",
    terms: termsSection(facts.agent_facts ?? []),
    // Without this, nobody would know that asking gets them more than reading.
    more: facts.on_request?.length > 0 ? "<p>Not all our terms are on this page. Ask us about yours.</p>" : "",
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

/** Nothing when the company has none, instead of a heading above an empty list. */
function termsSection(facts) {
  if (facts.length === 0) return "";
  const items = facts.map((fact) => `          <li>${asHtml(fact)}</li>`);
  return [
    '<section class="terms">',
    "        <h2>What customers should know</h2>",
    "        <ul>",
    ...items,
    "        </ul>",
    "      </section>",
  ].join("\n");
}

const namesIn = ({ any_of }) => any_of.map(({ host, name }) => [host, name]);

const day = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });

const asHtml = (text) => String(text).replace(/[&<>"']/g, (character) => `&#${character.codePointAt(0)};`);
