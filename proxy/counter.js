// @ts-check
// Counts model calls for each visitor and day. Keeps no chat text and no readable address.

/**
 * @typedef {{ exec: (query: string, ...values: any[]) => { toArray: () => any[] } }} Sql
 */

export class Counter {
  /**
   * @param {Sql} sql The Durable Object's own SQLite store.
   * @param {() => number} [now]
   */
  constructor(sql, now = Date.now) {
    this.sql = sql;
    this.now = now;
    sql.exec("CREATE TABLE IF NOT EXISTS day (date TEXT, salt TEXT, used_up INTEGER)");
    sql.exec("CREATE TABLE IF NOT EXISTS calls (visitor TEXT PRIMARY KEY, count INTEGER)");
  }

  /**
   * Takes one call from the visitor's allowance, if any is left.
   * @param {string} address
   * @param {number} limit Calls for each visitor and day.
   * @returns {Promise<boolean>} Whether the call may go ahead.
   */
  async take(address, limit) {
    const visitor = await this.#scramble(address);
    // Nothing below waits, so two calls at once can't both take the last one.
    if (this.#left(visitor, limit) === 0) return false;
    this.sql.exec(
      "INSERT INTO calls (visitor, count) VALUES (?, 1) ON CONFLICT (visitor) DO UPDATE SET count = count + 1",
      visitor,
    );
    return true;
  }

  /** How many calls the visitor has left today. 0 for everyone once the plan's units are gone. */
  async left(address, limit) {
    return this.#left(await this.#scramble(address), limit);
  }

  /** Remembers that the plan's own daily units ran out, so no challenge starts that can't finish. */
  markUsedUp() {
    this.#today();
    this.sql.exec("UPDATE day SET used_up = 1");
  }

  #left(visitor, limit) {
    if (this.#today().used_up) return 0;
    const row = this.sql.exec("SELECT count FROM calls WHERE visitor = ?", visitor).toArray()[0];
    return Math.max(0, limit - (row?.count ?? 0));
  }

  /** Today's row. A new day (UTC, as on the plan) clears every count and changes the salt. */
  #today() {
    const date = new Date(this.now()).toISOString().slice(0, 10);
    const saved = this.sql.exec("SELECT date, salt, used_up FROM day").toArray()[0];
    if (saved?.date === date) return saved;
    const today = { date, salt: crypto.randomUUID(), used_up: 0 };
    this.sql.exec("DELETE FROM calls");
    this.sql.exec("DELETE FROM day");
    this.sql.exec("INSERT INTO day (date, salt, used_up) VALUES (?, ?, 0)", today.date, today.salt);
    return today;
  }

  /** There are few enough IPv4 addresses to try them all, so a plain hash would hide nothing. */
  async #scramble(address) {
    const bytes = new TextEncoder().encode(`${this.#today().salt} ${network(address)}`);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
}

/** One home or phone gets a whole /64 of IPv6 addresses, so those count as one visitor. */
function network(address) {
  if (!address.includes(":")) return address;
  const [start, end] = address.split("::");
  const groups = start ? start.split(":") : [];
  if (end !== undefined) {
    const after = end ? end.split(":") : [];
    while (groups.length + after.length < 8) groups.push("0");
    groups.push(...after);
  }
  return groups
    .slice(0, 4)
    .map((group) => group.padStart(4, "0").toLowerCase())
    .join(":");
}
