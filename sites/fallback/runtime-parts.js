// @ts-check
// What our safety rules need from the challenge's runtime. Some of it is private to the runtime, so a new
// version can drop it without a word, and a challenge would then run with a rule missing. This check runs
// before the assistant starts, and no assistant is better than one without its guard.
// How to update the runtime: section 10 of docs/architecture.md.

/** @type {Record<string, (engine: any) => boolean>} */
const NEEDED = {
  "runTurn()": (engine) => typeof engine.runTurn === "function",
  history: (engine) => Array.isArray(engine.history),
  "trace events": (engine) => typeof engine.trace?.addEventListener === "function",
  onConsent: (engine) => "onConsent" in engine,
  onLinkRequired: (engine) => "onLinkRequired" in engine,
  "_persistLink()": (engine) => typeof engine._persistLink === "function",
  "_forgetLink()": (engine) => typeof engine._forgetLink === "function",
  "top.base": (engine) => typeof engine.top?.base === "string",
  "top.network.name": (engine) => typeof engine.top?.network?.name === "string",
  "top.network.setLink()": (engine) => typeof engine.top?.network?.setLink === "function",
  "top.llm.baseUrl": (engine) => typeof engine.top?.llm?.baseUrl === "string",
  "top.llm.publisherFunded": (engine) => typeof engine.top?.llm?.publisherFunded === "boolean",
};

/** @param {any} engine The runtime's engine, loaded. @returns {string[]} The parts it no longer has. */
export function missingParts(engine) {
  return Object.entries(NEEDED)
    .filter(([, isThere]) => !isThere(engine))
    .map(([name]) => name);
}
