// @ts-check

import { isSavedIn, load, save } from "./saved.js";

export class Keeping {
  #inTab;
  #onComputer;

  /**
   * @param {() => Storage} inTab
   * @param {() => Storage} onComputer
   */
  constructor(inTab, onComputer) {
    this.#inTab = reachable(inTab);
    this.#onComputer = reachable(onComputer);
  }

  isOn = false;
  #isBack = false;

  /** @param {any} work */
  keep(work) {
    if (!this.#isBack) return;
    if (this.#inTab) save(this.#inTab, work);
    if (this.isOn && this.#onComputer && !isSavedIn(this.#onComputer)) this.isOn = false;
    if (this.isOn) this.#keepOnComputer(work);
  }

  #keepOnComputer(work) {
    if (this.#onComputer && work.finished) save(this.#onComputer, work);
  }

  /**
   * @param {boolean} isOn
   * @param {any} work
   */
  choose(isOn, work) {
    this.isOn = isOn && this.#onComputer !== null;
    if (this.isOn) this.#keepOnComputer(work);
    else this.#forgetOnComputer();
  }

  /** @param {Parameters<typeof load>[1]} recheck */
  async bringBack(recheck) {
    try {
      const kept = this.#onComputer && (await load(this.#onComputer, recheck));
      this.isOn = kept !== null;
      if (!kept) this.#forgetOnComputer();
      return (this.#inTab && (await load(this.#inTab, recheck))) ?? kept;
    } finally {
      this.#isBack = true;
    }
  }

  forget() {
    this.isOn = false;
    if (this.#inTab) save(this.#inTab, { ...NOTHING });
    this.#forgetOnComputer();
  }

  #forgetOnComputer() {
    if (this.#onComputer) save(this.#onComputer, { ...NOTHING });
  }
}

const NOTHING = { finished: null, earlier: null, known: {}, note: "", alsoAsk: true, entries: [] };

function reachable(storage) {
  try {
    return storage() ?? null;
  } catch {
    return null;
  }
}
