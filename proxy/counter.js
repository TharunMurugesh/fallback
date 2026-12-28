// @ts-check
// Counts what each visitor uses in a day, in units of the plan. Keeps no chat text and no readable address.
//
// Whatever could be used is taken first, and what wasn't is given back. So two calls at once can't both
// spend the same units, and a challenge that has started can't run out (FR-67, QR-38).

/**
 * What one challenge can use. A real one with two companies takes 11 calls and about 120 units. The last
 * calls are the largest, and each needs up to 110 free, because the most it can cost is held first.
 */
export const CHALLENGE = { units: 240, calls: 16, minutes: 10 };

/**
 * How long nobody is sent to Cloudflare after it said that the units are gone. Then one request may try again. Its
 * documents say that they return at 00:00 UTC, but on 28 December 2026 they hadn't by 04:30 UTC. Waiting for a
 * fixed time could leave the free model off for a day after they are back.
 */
export const TRY_AGAIN_AFTER = 15 * 60_000;

/**
 * @typedef {{ exec: (query: string, ...values: any[]) => { toArray: () => any[] } }} Sql
 */
/** What was taken for one call. @typedef {{ visitor: string, ticket: string | null, units: number }} Charge */

export class Counter {
  /**
   * @param {Sql} sql The Durable Object's own SQLite store.
   * @param {() => number} [now]
   */
  constructor(sql, now = Date.now) {
    this.sql = sql;
    this.now = now;
    sql.exec("CREATE TABLE IF NOT EXISTS day (date TEXT, salt TEXT, used_up INTEGER)");
    sql.exec("DROP TABLE IF EXISTS calls"); // From before 28 December, when it counted calls.
    sql.exec("CREATE TABLE IF NOT EXISTS spent (visitor TEXT PRIMARY KEY, units REAL)");
    sql.exec(
      "CREATE TABLE IF NOT EXISTS tickets (id TEXT PRIMARY KEY, visitor TEXT, units REAL, calls INTEGER, ends INTEGER)",
    );
  }

  /**
   * Sets a whole challenge aside, whatever address its calls will come from.
   * @param {string} address
   * @param {number} limit Units for each visitor and day.
   * @returns {Promise<string | null>} A ticket for its calls, or null when too little is left.
   */
  async open(address, limit) {
    const visitor = await this.#scramble(address);
    // Nothing below waits, so two requests at once can't both take the last units.
    if (this.#left(visitor, limit) < CHALLENGE.units) return null;
    this.#spend(visitor, CHALLENGE.units);
    const id = crypto.randomUUID();
    const ends = this.now() + CHALLENGE.minutes * 60_000;
    this.sql.exec("INSERT INTO tickets VALUES (?, ?, ?, ?, ?)", id, visitor, CHALLENGE.units, CHALLENGE.calls, ends);
    return id;
  }

  /** Gives back what a challenge didn't use. @param {string} ticket */
  close(ticket) {
    this.#today();
    this.#end(this.sql.exec("SELECT * FROM tickets WHERE id = ?", ticket).toArray());
  }

  /**
   * Takes the most that one call can cost, from its challenge if it has one, or else from the visitor's day.
   * @param {{ address: string, ticket: string | null, units: number }} call
   * @param {number} limit Units for each visitor and day.
   * @returns {Promise<Charge | null>} Null when the call may not go ahead.
   */
  async take({ address, ticket, units }, limit) {
    const caller = await this.#scramble(address);
    this.#endOldTickets();
    const [open] = ticket ? this.sql.exec("SELECT * FROM tickets WHERE id = ?", ticket).toArray() : [];
    if (open) {
      if (this.#isUsedUp() || open.calls < 1 || open.units < units) return null;
      this.sql.exec("UPDATE tickets SET units = units - ?, calls = calls - 1 WHERE id = ?", units, open.id);
      return { visitor: open.visitor, ticket: open.id, units };
    }
    // A ticket can end while its visitor reads a card. Its calls then count like any others.
    if (this.#left(caller, limit) < units) return null;
    this.#spend(caller, units);
    return { visitor: caller, ticket: null, units };
  }

  /** Puts a charge right, once the model has said what the call cost. @param {Charge} charge */
  settle({ visitor, ticket, units }, used) {
    this.#today();
    const isOpen = ticket && this.sql.exec("SELECT id FROM tickets WHERE id = ?", ticket).toArray().length > 0;
    if (isOpen) this.sql.exec("UPDATE tickets SET units = units + ? WHERE id = ?", units - used, ticket);
    else this.#spend(visitor, used - units);
  }

  /** Remembers that the plan's own daily units ran out, so no challenge starts that can't finish. */
  markUsedUp() {
    this.#today();
    this.sql.exec("UPDATE day SET used_up = ?", this.now());
  }

  /** The column holds when that was. 0 is never, and the 1 that older versions wrote is long ago. */
  #isUsedUp() {
    return this.now() - this.#today().used_up < TRY_AGAIN_AFTER;
  }

  #left(visitor, limit) {
    if (this.#isUsedUp()) return 0;
    this.#endOldTickets();
    const row = this.sql.exec("SELECT units FROM spent WHERE visitor = ?", visitor).toArray()[0];
    return limit - (row?.units ?? 0);
  }

  #spend(visitor, units) {
    this.sql.exec(
      "INSERT INTO spent (visitor, units) VALUES (?, ?) ON CONFLICT (visitor) DO UPDATE SET units = units + excluded.units",
      visitor,
      units,
    );
  }

  #endOldTickets() {
    this.#end(this.sql.exec("SELECT * FROM tickets WHERE ends <= ?", this.now()).toArray());
  }

  #end(tickets) {
    for (const { id, visitor, units } of tickets) {
      this.#spend(visitor, -units);
      this.sql.exec("DELETE FROM tickets WHERE id = ?", id);
    }
  }

  /** Today's row. A new day (UTC, as on the plan) clears every count and changes the salt. */
  #today() {
    const date = new Date(this.now()).toISOString().slice(0, 10);
    const saved = this.sql.exec("SELECT date, salt, used_up FROM day").toArray()[0];
    if (saved?.date === date) return saved;
    const today = { date, salt: crypto.randomUUID(), used_up: 0 };
    this.sql.exec("DELETE FROM spent");
    this.sql.exec("DELETE FROM tickets");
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
