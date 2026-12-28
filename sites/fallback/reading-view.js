// The form for what the visitor already knows about a company that gave no usable answer (FR-58).
// Nothing in it leaves the page, except a list that the visitor pastes and asks our reader agent to read.
// drill.js keeps the reading, and keeping.js keeps it in the browser.

import { answerProblem, MAX_AGE_DAYS } from "./core/answer.js";
import { companyId, namesAlike, readAddress } from "./core/host.js";
import { answerFrom, knownAnswers, MAX_COMPANIES, onlyLists } from "./core/reading.js";
import { companiesOn } from "./core/witness.js";
import { el } from "./dom.js";
import { acceptedCompanies, listProblem } from "./pasted-list.js";
import { addressProblem, inWords, SOURCES_IN_WORDS } from "./words.js";

const MAX_NAME = 60;
const NOT_SAID = "not said";
const MINUTES = { minutes: 1, hours: 60 };
const MAX_MINUTES = 525_600; // A year.

/**
 * Opens the form over the page.
 * @param {object} finished The drill it is about.
 * @param {string} host
 * @param {object} options
 * @param {(reading: import("./core/reading.js").Reading) => void} options.save
 * @param {() => void} options.remove
 * @param {boolean} options.isOnlyList Whether the visitor came to list companies, and not to say what happens.
 * @param {(text: string, onPart: (part: number, parts: number) => void, signal: AbortSignal) => Promise<{ companies: object[], problem: string }>} options.readList
 */
export function openReadingForm(finished, host, { save, remove, isOnlyList, readList }) {
  const { question, names, readings } = finished;
  const name = names[host] ?? host;
  const earlier = readings[host] ?? null;
  const error = el("p", { class: "tm-error", id: "reading-error", role: "alert" });
  const outcome = outcomeFields(question, name, earlier ?? (isOnlyList ? {} : null));
  const needs = needsFields(finished, host, earlier, readList);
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
        "This stays in your browser. No company is told, and neither are we. Only if you ask the assistant does its AI model see it. If the company answers for itself in a later drill, that answer counts instead.",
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
      if (!reading.answer && reading.needs.length === 0) {
        throw new Mistake("List at least one company that it needs, or say what happens to it.");
      }
      // A list alone is checked like an answer too, so that it can be used in every later drill.
      const problem = answerProblem(
        answerFrom({ ...reading, answer: reading.answer ?? "works" }, question),
        question,
        host,
      );
      if (problem) throw new Mistake("This can't be used as an answer. Check what you entered.");
      end(() => save(reading));
    } catch (mistake) {
      if (!(mistake instanceof Mistake)) throw mistake;
      complain(mistake);
    }
  });
  // Off the page only after the focus is back where it was.
  const leave = () => {
    needs.stop();
    dialog.remove();
  };
  dialog.addEventListener("close", leave, { once: true });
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

/** Works, stops, back after a time, or nothing yet. An `earlier` without an answer is a list alone. */
function outcomeFields({ failure_name, lasts_minutes }, name, earlier) {
  const before = earlier && (earlier.answer ?? NOT_SAID);
  const option = (value, text) => {
    const input = el("input", { type: "radio", name: "outcome", value, checked: before === value });
    return { input, element: el("label", { class: "choice" }, [input, el("span", {}, text)]) };
  };
  const works = option("works", "It keeps working");
  const recovers = option("recovers", "It stops, and is back after a while");
  const stops = option("stops", "It stops, and I don't know for how long");

  const notSaid = option(NOT_SAID, "I don't know yet. I only know which companies it needs");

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
    notSaid.element,
  ]);
  const read = () => {
    const chosen = [works, recovers, stops, notSaid].find(({ input }) => input.checked)?.input.value;
    if (!chosen) throw new Mistake(`Say what happens to ${name}.`, works.input);
    if (chosen === NOT_SAID) return {};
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
function needsFields(finished, host, earlier, readList) {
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
  const pasted = pastedList(finished, host, known, readList);

  const element = el("fieldset", { class: "tm-field" }, [
    el("legend", {}, "Which companies can't it run without?"),
    el(
      "p",
      { class: "tm-body" },
      "Its cloud or telecom, for example. Without at least one, a supplier that keeps working can't be confirmed. If you say what happens to it, we can ask these companies too, once you approve.",
    ),
    ...boxes.map(({ company, input }) =>
      el("label", { class: "choice" }, [
        input,
        el("span", {}, [el("bdi", {}, company.name), el("span", { class: "tm-code host" }, company.host)]),
      ]),
    ),
    list,
    more,
    pasted.element,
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
      const { [typed]: _, ...others } = finished.names;
      const same = Object.entries(others).find(([, other]) => namesAlike(other, name.value));
      if (same) {
        // At two addresses it would count as two companies, and nobody would see that both suppliers need it.
        throw new Mistake(
          `${same[1]} is already in this drill, as ${same[0]}. Use that address, or another name.`,
          address,
        );
      }
      chosen.set(typed, { host: typed, name: name.value.trim() });
    }
    for (const company of pasted.read()) chosen.set(company.host, company);
    if (chosen.size > MAX_COMPANIES) {
      throw new Mistake(`List ${MAX_COMPANIES} companies at most: the ones it can't run a day without.`, more);
    }
    return [...chosen.values()];
  };
  return { element, read, stop: pasted.stop };
}

/** The company that fails, then everyone this drill has heard of, so the same company gets the same address. */
function companiesIn(drill, host) {
  const { question, main, backup, names } = drill;
  const failed = companyId(question.failure);
  const needed = Object.values({ ...knownAnswers(drill), ...onlyLists(drill) }).flatMap(companiesOn);
  const hosts = new Set([failed, ...needed.map(({ id }) => id)]);
  for (const other of [host, main, backup]) hosts.delete(other);
  return [...hosts].map((id) => ({ host: id, name: id === failed ? question.failure_name : (names[id] ?? id) }));
}

/**
 * A public list, pasted. Our reader agent picks the companies out, and code drops any that the text doesn't
 * name. None is ticked, because "uses" isn't "can't run without".
 */
function pastedList(finished, host, known, readList) {
  const input = el("textarea", { class: "tm-input", id: "pasted", spellcheck: "false" });
  const status = el("p", { class: "tm-body", id: "pasted-status", role: "status" });
  const found = el("ul", { class: "found", id: "found" });
  const closed = new AbortController(); // Closing the form also stops the agent that reads for it.
  let rows = [];
  const show = (companies) => {
    rows = companies.map((company) => {
      const tick = el("input", { type: "checkbox" });
      const address = el("input", {
        class: "tm-input",
        inputmode: "url",
        autocomplete: "off",
        autocapitalize: "none",
        spellcheck: "false",
        placeholder: "Its web address",
        "aria-label": `Web address of ${company.name}`,
      });
      address.value = company.host;
      return { company, tick, address };
    });
    found.replaceChildren(
      ...rows.map(({ company, tick, address }) =>
        el("li", { class: "found-company" }, [
          el("label", { class: "choice" }, [
            tick,
            el("span", {}, [
              el("bdi", {}, company.name),
              ...(company.for ? [el("span", { class: "tm-body" }, company.for)] : []),
            ]),
          ]),
          address,
        ]),
      ),
    );
  };
  const button = el(
    "button",
    { class: "tm-button tm-button-quiet", type: "button", id: "read-list" },
    "Find the companies in it",
  );
  button.addEventListener("click", async () => {
    const problem = listProblem(input.value);
    if (problem) {
      status.textContent = problem;
      input.focus();
      return;
    }
    const text = input.value;
    button.disabled = true;
    const tellPart = (part, parts) => {
      status.textContent = `Our reader agent is going through it${parts > 1 ? `, part ${part} of ${parts}` : ""}.`;
    };
    const { companies, problem: stopped } = await readList(text, tellPart, closed.signal);
    button.disabled = false;
    const usable = acceptedCompanies(text, companies, known, host);
    show(usable);
    status.textContent =
      usable.length > 0
        ? `${stopped ? `${stopped} So this may not be all. ` : ""}An AI model found these in your text. Tick only the ones ${finished.names[host] ?? host} can't run a day without, ${MAX_COMPANIES} at most, and check each web address.`
        : stopped || "It found no company in that text. You can add them yourself.";
  });
  const element = el("details", { class: "paste" }, [
    el("summary", { class: "tm-label" }, "Or paste its public list"),
    el(
      "p",
      { class: "tm-body" },
      'Many companies publish who they use, often as "subprocessors". What you paste goes to the AI model. Nothing else does, and no company is contacted. Paste only the part for the service you use, because a long list can use up your free AI allowance for the day.',
    ),
    el("label", { class: "tm-field" }, ["The list", input]),
    button,
    status,
    found,
  ]);
  const read = () =>
    rows
      .filter(({ tick }) => tick.checked)
      .map(({ company, address }) => {
        const { host: typed, problem } = readAddress(address.value);
        if (typed) address.value = typed;
        if (problem) throw new Mistake(addressProblem(problem), address);
        if (typed === host) throw new Mistake("A company can't need itself. Type the address of another one.", address);
        return { host: typed, name: company.name, ...(company.for && { for: company.for }) };
      });
  return { element, read, stop: () => closed.abort() };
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
