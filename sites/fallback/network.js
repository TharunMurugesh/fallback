// @ts-check

const FORMAT = "fallback-answer/1";

/** @typedef {{ name: string, of: number, isMarked: boolean }} Network */

/**
 * @param {unknown} networks
 * @returns {Network | null}
 */
export function chooseNetwork(networks) {
  const usable = (Array.isArray(networks) ? networks : []).filter(
    (network) => typeof network?.name === "string" && /^[\w-]{1,80}$/.test(network.name),
  );
  if (usable.length === 0) return null;
  const marked = usable.find(({ tags }) => Array.isArray(tags) && tags.includes(FORMAT));
  return { name: (marked ?? usable[0]).name, of: usable.length, isMarked: marked !== undefined };
}

/** @param {Network | undefined} network */
export function networkText(network) {
  if (!network || network.of === 1) return "";
  const why = network.isMarked ? "the one it marks for drills" : "the first on its list";
  return `This site has ${network.of} assistants. We ask "${network.name}", ${why}.`;
}
