// @ts-check
// Where our challenger's actions meet the challenge that is running. The runtime loads the actions, and the
// page runs the challenge. Both import this one file, so they share it, as with result-store.js.

/**
 * @typedef {object} Desk What a running challenge lets our challenger do.
 * @property {(request: { needs: string[] }) => object} splitNote
 * @property {(request: { company: string, needs: number[] }) => object} followUp
 * @property {(request: { findings: object[] }) => object} reportFindings
 */

const CLOSED = { next_step: 'No challenge is running. Answer only: Press "Challenge this verdict" on the page.' };
let desk = /** @type {Desk | null} */ (null);

/** @param {Desk | null} opened Null when the challenge has ended. */
export function setDesk(opened) {
  desk = opened;
}

/** @param {{ needs: string[] }} request */
export const splitNote = (request) => desk?.splitNote(request) ?? CLOSED;
/** @param {{ company: string, needs: number[] }} request */
export const followUp = (request) => desk?.followUp(request) ?? CLOSED;
/** @param {{ findings: object[] }} request */
export const reportFindings = (request) => desk?.reportFindings(request) ?? CLOSED;
