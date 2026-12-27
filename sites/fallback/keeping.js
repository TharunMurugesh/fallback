// @ts-check
// Keeps the visitor's suppliers and last results on their own computer, if they choose to (FR-73). It is
// off until then, because the list of a firm's suppliers is nobody else's business, on a shared computer
// least of all. saved.js checks what comes back, and every verdict is worked out again.

import { load, save } from "./saved.js";

export class Keeping {
  #inTab;
  #onComputer;

  /** @param {() => Storage} inTab @param {() => Storage} onComputer Asking for either fails when it is blocked. */
  constructor(inTab, onComputer) {
    this.#inTab = reachable(inTab);
    this.#onComputer = reachable(onComputer);
  }

  /** Whether this computer has anything of ours. There is no other setting, so the two can't disagree. */
  isOn = false;

  /** @param {any} work What the page has now. */
  keep(work) {
    if (this.#inTab) save(this.#inTab, work);
    if (this.isOn && this.#onComputer && work.finished) save(this.#onComputer, work);
  }

  /** @param {boolean} isOn @param {any} work */
  choose(isOn, work) {
    this.isOn = isOn && this.#onComputer !== null;
    if (this.isOn) this.keep(work);
    else this.#forgetOnComputer();
  }

  /** What this tab had, or else what this computer has. @param {Parameters<typeof load>[1]} recheck */
  async bringBack(recheck) {
    const kept = this.#onComputer && (await load(this.#onComputer, recheck));
    this.isOn = kept !== null;
    if (!kept) this.#forgetOnComputer(); // From an older version of this page, or spoiled. Nobody can use it.
    return (this.#inTab && (await load(this.#inTab, recheck))) ?? kept;
  }

  /** Removes everything, here and on the computer. */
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
    return null; // Blocked by the browser. The page then works, and keeps nothing.
  }
}
