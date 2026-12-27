// @ts-check
// Which of a site's assistants a challenge asks. A site can have several, and one of them can be about
// something else, so the page picks the one marked for drills and says which it was.

const FORMAT = "fallback-answer/1";

/** @typedef {{ name: string, of: number, isMarked: boolean }} Network `of` is how many the site has. */

/**
 * @param {unknown} networks What the site's manifest lists. Never trusted.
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

/** What the card says when there was something to choose, or "". @param {Network | undefined} network */
export function networkText(network) {
  if (!network || network.of === 1) return "";
  const why = network.isMarked ? "the one it marks for drills" : "the first on its list";
  return `This site has ${network.of} assistants. We ask "${network.name}", ${why}.`;
}
