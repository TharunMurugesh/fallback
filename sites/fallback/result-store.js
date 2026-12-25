// @ts-check
// What the assistant may know about the drill on the page. The page writes it, and the agents' only
// tool reads it. Both import this one file, so they share it.

const NOTHING = {
  state: "no drill yet",
  challenger_next_step: "There is no drill yet. Answer only: Run the drill on the page first.",
};
let current = /** @type {object} */ (NOTHING);

/** @param {object | null} result Short facts only. The page has already cut any company's text. */
export function setResult(result) {
  current = result ?? NOTHING;
}

export function readResult() {
  return structuredClone(current);
}
