// The ready-made drill that a new visitor sees (FR-01). The build puts its sentence into the page, so
// that the largest text on the screen doesn't wait for every script (QR-10).

/** The lengths that the page offers (FR-02). */
export const LENGTHS = { lasts_minutes: [30, 240, 1440], accept_minutes: [15, 60, 240] };

/** @param {{ CLOUD_X: { host: string, name: string }, COMPANIES: { host: string, name: string }[] }} companies */
export function firstDrill({ CLOUD_X, COMPANIES: [main, backup] }) {
  return {
    failure: CLOUD_X.host,
    failure_name: CLOUD_X.name,
    lasts_minutes: 240,
    accept_minutes: 60,
    main: main.host,
    backup: backup.host,
  };
}
