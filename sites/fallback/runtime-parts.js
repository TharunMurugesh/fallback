// @ts-check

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

/**
 * @param {any} engine
 * @returns {string[]}
 */
export function missingParts(engine) {
  return Object.entries(NEEDED)
    .filter(([, isThere]) => !isThere(engine))
    .map(([name]) => name);
}
