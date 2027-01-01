// @ts-check

const NOTHING = {
  state: "no drill yet",
  challenger_next_step: "There is no drill yet. Answer only: Run the drill on the page first.",
};
let current = /** @type {object} */ (NOTHING);

/** @param {object | null} result */
export function setResult(result) {
  current = result ?? NOTHING;
}

export function readResult() {
  return structuredClone(current);
}
