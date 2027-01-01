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
  #shown = "";

  /**
   * @param {HTMLSelectElement} select
   * @param {object} options
   * @param {string} options.choice
   * @param {string} options.use
   * @param {string} options.hint
   * @param {boolean} [options.hasName]
   * @param {(company: { host: string, name: string }) => void} options.onChoose
   * @param {() => void} options.moveOn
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
    this.#name?.addEventListener("change", () => this.#fillAddress());
    const accept = () => {
      if (this.commit()) moveOn();
    };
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

  get isOpen() {
    return this.#select.value === ANOTHER;
  }

  open() {
    if (!this.isOpen) this.#select.value = ANOTHER;
    this.toggle();
  }

  focus() {
    (this.#name ?? this.#address).focus();
  }

  offer(companies) {
    const chosen = this.#select.value;
    for (const option of [...this.#select.options]) {
      const isOffered = companies.some(({ host }) => host === option.value);
      if (option.value !== ANOTHER && (!option.dataset.own || isOffered)) option.remove();
    }
    this.#select.prepend(...companies.map(({ host, name }) => el("option", { value: host }, name)));
    this.#select.value = chosen;
  }

  toggle() {
    this.#box.hidden = !this.isOpen;
    this.#complain("");
  }

  show(host, name) {
    if (this.isOpen && host === this.#shown) return;
    this.#shown = host;
    if (host === "") return this.open();
    if (![...this.#select.options].some((option) => option.value === host)) {
      this.#select.lastElementChild.before(el("option", { value: host, "data-own": "true" }, name));
    }
    this.#select.value = host;
    this.toggle();
  }

  commit() {
    if (!this.isOpen) return true;
    const name = this.#name?.value.trim();
    if (name === "") return this.#complain("Type its name, as you know it.", this.#name);
    this.#fillAddress();
    const { host, problem } = readAddress(this.#address.value);
    if (host) this.#address.value = host;
    if (problem && !(host && this.#name)) return this.#complain(addressProblem(problem), this.#address);
    this.#address.value = "";
    if (this.#name) this.#name.value = "";
    this.#shown = "";
    this.#choose({ host, name: name ?? host });
    return true;
  }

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
