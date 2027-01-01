// Lets the visitor use a company that isn't on our list: an extra choice in a drop-down, with a box
// for its web address. Nobody is contacted here. The drill asks a company only after its card (FR-52).

import { knownAddress } from "./big-providers.js";
import { readAddress } from "./core/host.js";
import { el } from "./dom.js";
import { addressProblem } from "./words.js";

const ANOTHER = "another";
const MAX_ADDRESS = 300;
const MAX_NAME = 60;

export class OwnCompany {
  #select;
  #box;
  #address;
  #name = null;
  #error;
  #choose;
  /** What the drill was set to when the list last showed it. */
  #shown = "";

  /**
   * @param {HTMLSelectElement} select Already filled with the companies we know.
   * @param {object} options
   * @param {string} options.choice The extra choice, such as "Another supplier".
   * @param {string} options.use What the button says.
   * @param {string} options.hint
   * @param {boolean} [options.hasName] Whether to ask for a name too. A company that is asked is only
   *   ever shown by its address, because anyone could type a trusted name beside a strange address.
   * @param {(company: { host: string, name: string }) => void} options.onChoose
   * @param {() => void} options.moveOn Puts the focus on what comes next, because this box has gone.
   */
  constructor(select, { choice, use, hint, hasName = false, onChoose, moveOn }) {
    this.#select = select;
    this.#choose = onChoose;
    const id = `${select.name}-address`;
    this.#error = el("p", { class: "tm-error", id: `${id}-error`, role: "alert" });
    this.#address = el("input", {
      class: "tm-input",
      id,
      inputmode: "url",
      autocomplete: "off",
      autocapitalize: "none",
      spellcheck: "false",
      maxlength: MAX_ADDRESS,
      placeholder: hasName ? "cloud.example" : "supplier.example",
      "aria-describedby": `${id}-error ${id}-hint`,
    });
    if (hasName) {
      this.#name = el("input", {
        class: "tm-input",
        id: `${select.name}-name`,
        autocomplete: "off",
        maxlength: MAX_NAME,
        "aria-describedby": `${id}-error`,
      });
    }
    // Typing a well-known name is enough. The address is filled in where the visitor can see and change it.
    this.#name?.addEventListener("change", () => this.#fillAddress());
    const accept = () => {
      if (this.commit()) moveOn();
    };
    // Enter would send the form, and so start the drill before the other address is typed (FR-90).
    const onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing || event.target.tagName !== "INPUT") return;
      event.preventDefault();
      accept();
    };
    this.#box = el("div", { class: "own", hidden: "hidden", onkeydown }, [
      ...(this.#name ? [el("label", { class: "tm-field" }, ["Its name", this.#name])] : []),
      el("label", { class: "tm-field" }, ["Its web address", this.#address]),
      this.#error,
      el("p", { class: "tm-body", id: `${id}-hint` }, hint),
      el("button", { class: "tm-button tm-button-quiet", type: "button", onclick: accept }, use),
    ]);
    select.append(el("option", { value: ANOTHER }, `${choice}…`));
    select.closest("label").after(this.#box);
  }

  /** Whether something is being typed that the drill doesn't know about yet. */
  get isOpen() {
    return this.#select.value === ANOTHER;
  }

  /** Asks for an address, as if the visitor had picked the extra choice. */
  open() {
    if (!this.isOpen) this.#select.value = ANOTHER;
    this.toggle();
  }

  focus() {
    (this.#name ?? this.#address).focus();
  }

  /** Replaces the companies that we offer. Those that the visitor added stay. */
  offer(companies) {
    const chosen = this.#select.value;
    for (const option of [...this.#select.options]) {
      const isOffered = companies.some(({ host }) => host === option.value);
      if (option.value !== ANOTHER && (!option.dataset.own || isOffered)) option.remove();
    }
    this.#select.prepend(...companies.map(({ host, name }) => el("option", { value: host }, name)));
    this.#select.value = chosen; // Or nothing, when it has gone. Then `show` picks the drill's own.
  }

  /** The choice in the list has changed. */
  toggle() {
    this.#box.hidden = !this.isOpen;
    this.#complain("");
  }

  /** Shows what the drill is set to. An open box stays, unless the drill has moved on without it. */
  show(host, name) {
    if (this.isOpen && host === this.#shown) return;
    this.#shown = host;
    if (host === "") return this.open(); // Nothing fits, so the visitor has to type one.
    if (![...this.#select.options].some((option) => option.value === host)) {
      this.#select.lastElementChild.before(el("option", { value: host, "data-own": "true" }, name));
    }
    this.#select.value = host;
    this.toggle();
  }

  /** Takes what was typed. False when it can't be used, and then the box says why. */
  commit() {
    if (!this.isOpen) return true;
    const name = this.#name?.value.trim();
    if (name === "") return this.#complain("Type its name, as you know it.", this.#name);
    this.#fillAddress();
    const { host, problem } = readAddress(this.#address.value);
    if (host) this.#address.value = host; // What it will be asked at, so the visitor sees it first.
    // The company that fails is never contacted, so its folder makes no difference.
    if (problem && !(host && this.#name)) return this.#complain(addressProblem(problem), this.#address);
    this.#address.value = "";
    if (this.#name) this.#name.value = "";
    this.#shown = ""; // So that `show` closes the box, even when it is the company from before.
    this.#choose({ host, name: name ?? host });
    return true;
  }

  /** Forgets every company the visitor added. */
  clear() {
    for (const option of this.#select.querySelectorAll("[data-own]")) option.remove();
    this.#address.value = "";
    if (this.#name) this.#name.value = "";
    this.#shown = "";
  }

  #fillAddress() {
    if (this.#name && this.#address.value.trim() === "") this.#address.value = knownAddress(this.#name.value);
  }

  #complain(text, field = null) {
    this.#error.textContent = text;
    for (const input of [this.#name, this.#address]) input?.setAttribute("aria-invalid", String(input === field));
    field?.focus();
    return false;
  }
}
