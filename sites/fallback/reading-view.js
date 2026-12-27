// The form for what the visitor already knows about a company that gave no usable answer (FR-58).
// Nothing in it leaves the page: drill.js keeps the reading, and saved.js keeps it in this tab.

import { answerProblem, MAX_AGE_DAYS } from "./core/answer.js";
import { companyId, readAddress } from "./core/host.js";
import { answerFrom, knownAnswers, MAX_COMPANIES } from "./core/reading.js";
import { companiesOn } from "./core/witness.js";
import { el } from "./dom.js";
import { addressProblem, inWords, SOURCES_IN_WORDS } from "./words.js";

const MAX_NAME = 60;
const MINUTES = { minutes: 1, hours: 60 };
const MAX_MINUTES = 525_600; // A year.

/**
 * Opens the form over the page.
 * @param {object} finished The drill it is about.
 * @param {string} host
 * @param {{ save: (reading: import("./core/reading.js").Reading) => void, remove: () => void }} actions
 */
export function openReadingForm(finished, host, { save, remove }) {
  const { question, names, readings } = finished;
  const name = names[host] ?? host;
  const earlier = readings[host] ?? null;
  const error = el("p", { class: "tm-error", id: "reading-error", role: "alert" });
  const outcome = outcomeFields(question, name, earlier);
  const needs = needsFields(finished, host, earlier);
  const source = el(
    "select",
    { class: "tm-input", id: "reading-source" },
    Object.entries(SOURCES_IN_WORDS).map(([value, text]) => el("option", { value }, text)),
  );
  source.value = earlier?.source ?? "contract";
  const date = el("input", { class: "tm-input", id: "reading-date", type: "date", max: question.today });
  date.value = earlier?.reviewed_on ?? "";

  const form = el("form", { class: "reading-form", novalidate: "novalidate" }, [
    el("header", {}, [
      el("h2", { class: "tm-title", id: "reading-title", tabindex: -1 }, `What do you know about ${name}?`),
      el(
        "p",
        { class: "tm-body" },
        "This stays in this tab. No company is told, and neither are we. Only if you ask the assistant does its AI model see it. If the company answers for itself in a later drill, that answer counts instead.",
      ),
    ]),
    el("div", { class: "reading-fields", tabindex: -1 }, [
      outcome.element,
      needs.element,
      el("div", { class: "pair" }, [
        el("label", { class: "tm-field" }, ["Where did you read or hear it?", source]),
        el("label", { class: "tm-field" }, ["From what date?", date]),
      ]),
    ]),
    error,
    el("div", { class: "actions" }, [
      el("button", { class: "tm-button", type: "submit", id: "save-reading" }, "Use this in the drill"),
      ...(earlier
        ? [
            el(
              "button",
              { class: "tm-button tm-button-quiet", type: "button", id: "remove-reading", onclick: () => end(remove) },
              "Remove it",
            ),
          ]
        : []),
      el("button", { class: "tm-button tm-button-quiet", type: "button", onclick: () => dialog.close() }, "Cancel"),
    ]),
  ]);
  const dialog = el(
    "dialog",
    { class: "tm-dialog tm-glass reading", id: "reading", "aria-labelledby": "reading-title" },
    [form],
  );
  const end = (action) => {
    dialog.close();
    action();
  };
  const complain = ({ text, field }) => {
    for (const input of form.querySelectorAll("[aria-invalid]")) input.removeAttribute("aria-invalid");
    error.textContent = text;
    field?.setAttribute("aria-invalid", "true");
    field?.focus();
  };

  form.addEventListener("input", () => complain({ text: "" }));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      const reading = {
        ...outcome.read(),
        needs: needs.read(),
        source: source.value,
        reviewed_on: readDate(date, question),
      };
      // The same check as for a company's answer. The fields above should leave it nothing to find.
      const problem = answerProblem(answerFrom(reading, question), question, host);
      if (problem) throw new Mistake("This can't be used as an answer. Check what you entered.");
      end(() => save(reading));
    } catch (mistake) {
      if (!(mistake instanceof Mistake)) throw mistake;
      complain(mistake);
    }
  });
  // Off the page only after the focus is back where it was.
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

/** Something the visitor can put right, and the field to do it in. */
class Mistake extends Error {
  constructor(text, field = null) {
    super(text);
    this.text = text;
    this.field = field;
  }
}

/** Works, stops, or back after a time. */
function outcomeFields({ failure_name, lasts_minutes }, name, earlier) {
  const option = (value, text) => {
    const input = el("input", { type: "radio", name: "outcome", value, checked: earlier?.answer === value });
    return { input, element: el("label", { class: "choice" }, [input, el("span", {}, text)]) };
  };
  const works = option("works", "It keeps working");
  const recovers = option("recovers", "It stops, and is back after a while");
  const stops = option("stops", "It stops, and I don't know for how long");

  const inHours = earlier?.back_after_minutes >= 60 && earlier.back_after_minutes % 60 === 0;
  const amount = el("input", { class: "tm-input", id: "reading-time", inputmode: "numeric", autocomplete: "off" });
  amount.value = earlier?.back_after_minutes ? earlier.back_after_minutes / (inHours ? 60 : 1) : "";
  const unit = el("select", { class: "tm-input", id: "reading-unit", "aria-label": "Minutes or hours" }, [
    el("option", {}, "minutes"),
    el("option", {}, "hours"),
  ]);
  unit.value = inHours ? "hours" : "minutes";
  const time = el("div", { class: "pair time" }, [
    el("label", { class: "tm-field" }, [`Back how long after ${failure_name} fails?`, amount]),
    unit,
  ]);
  const showTime = () => {
    time.hidden = !recovers.input.checked;
  };
  showTime();

  const element = el("fieldset", { class: "tm-field", onchange: showTime }, [
    el("legend", {}, `If ${failure_name} fails for ${inWords(lasts_minutes)}, what happens to ${name}?`),
    works.element,
    recovers.element,
    time,
    stops.element,
  ]);
  const read = () => {
    const chosen = [works, recovers, stops].find(({ input }) => input.checked)?.input.value;
    if (!chosen) throw new Mistake(`Say what happens to ${name}.`, works.input);
    if (chosen !== "recovers") return { answer: chosen };
    const minutes = Number(amount.value.trim()) * MINUTES[unit.value];
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES) {
      throw new Mistake("Type how long it takes until it is back, as a number.", amount);
    }
    return { answer: chosen, back_after_minutes: minutes };
  };
  return { element, read };
}

/** The companies it can't run without: a tick for one this drill already knows, or a name and address. */
function needsFields(finished, host, earlier) {
  const known = companiesIn(finished, host);
  const listed = earlier?.needs ?? [];
  const boxes = known.map((company) => ({
    company,
    input: el("input", { type: "checkbox", checked: listed.some((other) => other.host === company.host) }),
  }));
  const rows = [];
  const list = el("ul", { class: "own-companies" });
  const add = (company = { host: "", name: "" }) => {
    const row = {
      name: el("input", { class: "tm-input", maxlength: MAX_NAME, autocomplete: "off" }),
      address: el("input", {
        class: "tm-input",
        inputmode: "url",
        autocomplete: "off",
        autocapitalize: "none",
        spellcheck: "false",
        placeholder: "telecom.example",
      }),
    };
    row.name.value = company.name;
    row.address.value = company.host;
    const element = el("li", { class: "pair" }, [
      el("label", { class: "tm-field" }, ["Its name", row.name]),
      el("label", { class: "tm-field" }, ["Its web address", row.address]),
      el(
        "button",
        {
          class: "in-text",
          type: "button",
          onclick: () => {
            rows.splice(rows.indexOf(row), 1);
            element.remove();
            more.focus();
          },
        },
        "Remove this company",
      ),
    ]);
    rows.push(row);
    list.append(element);
    return row;
  };
  const more = el(
    "button",
    { class: "tm-button tm-button-quiet", type: "button", id: "add-company", onclick: () => add().name.focus() },
    known.length > 0 ? "Add another company" : "Add a company",
  );
  for (const company of listed) if (!known.some((other) => other.host === company.host)) add(company);

  const element = el("fieldset", { class: "tm-field" }, [
    el("legend", {}, "Which companies can't it run without?"),
    el(
      "p",
      { class: "tm-body" },
      "Its cloud or telecom, for example. We ask them too, if you approve. Without at least one, a supplier that keeps working can't be confirmed.",
    ),
    ...boxes.map(({ company, input }) =>
      el("label", { class: "choice" }, [
        input,
        el("span", {}, [el("bdi", {}, company.name), el("span", { class: "tm-code host" }, company.host)]),
      ]),
    ),
    list,
    more,
  ]);

  const read = () => {
    const chosen = new Map(
      boxes.filter(({ input }) => input.checked).map(({ company }) => [company.host, { ...company }]),
    );
    for (const { name, address } of rows) {
      if (name.value.trim() === "" && address.value.trim() === "") continue;
      if (name.value.trim() === "") throw new Mistake("Type the company's name.", name);
      const { host: typed, problem } = readAddress(address.value);
      if (typed) address.value = typed;
      if (problem) throw new Mistake(addressProblem(problem), address);
      if (typed === host) throw new Mistake("A company can't need itself. Type the address of another one.", address);
      chosen.set(typed, { host: typed, name: name.value.trim() });
    }
    if (chosen.size > MAX_COMPANIES) {
      throw new Mistake(`List ${MAX_COMPANIES} companies at most: the ones it can't run a day without.`, more);
    }
    return [...chosen.values()];
  };
  return { element, read };
}

/** The company that fails, then everyone this drill has heard of, so the same company gets the same address. */
function companiesIn(drill, host) {
  const { question, main, backup, names } = drill;
  const failed = companyId(question.failure);
  const needed = Object.values(knownAnswers(drill)).flatMap(companiesOn);
  const hosts = new Set([failed, ...needed.map(({ id }) => id)]);
  for (const other of [host, main, backup]) hosts.delete(other);
  return [...hosts].map((id) => ({ host: id, name: id === failed ? question.failure_name : (names[id] ?? id) }));
}

function readDate(input, { today }) {
  if (!input.value) throw new Mistake("Choose the date of the contract, call or page.", input);
  if (input.value > today) throw new Mistake("That date is still to come.", input);
  const ageInDays = (Date.parse(today) - Date.parse(input.value)) / 86_400_000;
  if (ageInDays > MAX_AGE_DAYS) {
    throw new Mistake(
      "That is over a year ago, so it no longer counts. Check it again, then enter today's date.",
      input,
    );
  }
  return input.value;
}
