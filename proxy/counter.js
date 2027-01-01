// @ts-check
// Counts what each visitor uses in a day, in units of the plan. Keeps no chat text and no readable address.
//
// It also decides which provider answers a challenge or a chat message. Each stays with the one it started with.
//
// Whatever could be used is taken first, and what wasn't is given back. So two calls at once can't both
// spend the same units, and a challenge that has started can't run out (FR-67, QR-38).

import { PROVIDERS } from "./providers.js";

/**
 * What one challenge can use. A real one with two companies takes 11 calls and about 120 units. The last
 * calls are the largest, and each needs up to 110 free, because the most it can cost is held first.
 */
export const CHALLENGE = { units: 240, calls: 16, minutes: 10 };

/**
 * One large IPv6 network (a /48) gets as much as this many visitors. It can have 65,536 smaller ones, each of which
 * counts as a visitor, so without this a single owner could use up everybody's day. A company or a phone network can
 * be behind one, so it isn't as little as one visitor gets.
 */
const VISITORS_IN_A_NETWORK = 3;

/** A chat message has no units set aside. Most take two or three calls. */
const CALLS_IN_A_MESSAGE = 4;

/**
 * How long nobody is sent to a provider after it said that its allowance is gone. Then a request may try again.
 * Cloudflare's documents say that units return at 00:00 UTC, but on 28 December 2026 they hadn't by 04:30 UTC.
 * Waiting for a fixed time could leave it off for a day after they are back.
 */
export const TRY_AGAIN_AFTER = 15 * 60_000;
/** The same after a failure. Without this, each message would first wait for a provider that is down. */
export const REST_AFTER_FAILURE = 60_000;
const DAY = 24 * 3_600_000;
const MINUTE = 60_000;

/**
 * @typedef {{ exec: (query: string, ...values: any[]) => { toArray: () => any[] } }} Sql
 */
/**
 * What was taken for one call, and who answers it. `isNew` says that nothing of the same message was answered yet,
 * so another provider may still take it over.
 * @typedef {{ visitor: string, ticket: string | null, units: number, id: string, provider: string, isNew: boolean }} Charge
 */
/**
 * Why there is nothing to give:
 *   visitor   this visitor's own day is used up
 *   everyone  no provider has room
 *   failing   every provider is failing, though none is used up
 *   ticket    this challenge has used all that was set aside for it
 * @typedef {"visitor" | "everyone" | "failing" | "ticket"} Refusal
 */

export class Counter {
  /**
   * @param {Sql} sql The Durable Object's own SQLite store.
   * @param {() => number} [now]
   */
  constructor(sql, now = Date.now) {
    this.sql = sql;
    this.now = now;
    sql.exec("CREATE TABLE IF NOT EXISTS day (date TEXT, salt TEXT)");
    sql.exec("DROP TABLE IF EXISTS calls"); // From before 28 December, when it counted calls.
    sql.exec("CREATE TABLE IF NOT EXISTS spent (visitor TEXT PRIMARY KEY, units REAL)");
    sql.exec(
      "CREATE TABLE IF NOT EXISTS tickets (id TEXT PRIMARY KEY, visitor TEXT, units REAL, calls INTEGER, ends INTEGER)",
    );
    // Which provider a challenge or a message belongs to, from its first call to its last.
    sql.exec("CREATE TABLE IF NOT EXISTS bound (id TEXT PRIMARY KEY, provider TEXT, began INTEGER)");
    sql.exec("CREATE TABLE IF NOT EXISTS pools (pool TEXT PRIMARY KEY, day INTEGER, units REAL, requests INTEGER)");
    // Who is left alone for a while: a provider that failed, or a pool that is used up.
    sql.exec("CREATE TABLE IF NOT EXISTS rests (name TEXT PRIMARY KEY, ends INTEGER)");
  }

  /**
   * Sets a whole challenge aside, whatever address its calls will come from.
   * @param {string} address
   * @param {number} limit Units for each visitor and day.
   * @param {{ offered: string[], skip?: string[] }} providers Those that can be used, and those that already failed
   *   this challenge.
   * @returns {Promise<{ ticket: string, provider: string } | { why: Refusal }>}
   */
  async open(address, limit, { offered, skip = [] }) {
    const visitor = await this.#visitor(address);
    // Nothing below waits, so two requests at once can't both take the last units.
    if (this.#left(visitor, limit) < CHALLENGE.units) return { why: "visitor" };
    const found = this.#choose(offered, skip, CHALLENGE);
    if ("why" in found) return found;
    const id = crypto.randomUUID();
    this.#bind(id, found.provider);
    this.#spend(visitor, CHALLENGE.units, found.provider);
    const ends = this.now() + CHALLENGE.minutes * MINUTE;
    this.sql.exec("INSERT INTO tickets VALUES (?, ?, ?, ?, ?)", id, visitor, CHALLENGE.units, CHALLENGE.calls, ends);
    return { ticket: id, provider: found.provider };
  }

  /** Gives back what a challenge didn't use. @param {string} ticket */
  close(ticket) {
    this.#today();
    this.#end(this.#rows("SELECT * FROM tickets WHERE id = ?", ticket));
  }

  /**
   * Takes the most that one call can cost, from its challenge if it has one, or else from the visitor's day.
   * @param {object} call
   * @param {string} call.address
   * @param {string | null} call.ticket The challenge it belongs to. Any other name stands for one chat message.
   * @param {string} call.words What a message without a name starts with. All its calls start with the same.
   * @param {boolean} call.isFirst Whether a message without a name starts here.
   * @param {number} call.units
   * @param {number} limit Units for each visitor and day.
   * @param {{ offered: string[], skip?: string[] }} providers
   * @returns {Promise<Charge | { why: Refusal }>}
   */
  async take({ address, ticket, words, isFirst, units }, limit, { offered, skip = [] }) {
    const caller = await this.#visitor(address);
    const id = ticket ?? (await this.#scramble(`${caller} ${words}`));
    this.#endOldTickets();
    const [open] = this.#rows("SELECT * FROM tickets WHERE id = ?", id);
    const [bound] = this.#rows("SELECT provider FROM bound WHERE id = ?", id);
    if (open) {
      if (this.#isResting(usedUp(poolOf(bound.provider)))) return { why: "everyone" };
      if (open.calls < 1 || open.units < units) return { why: "ticket" };
      this.sql.exec("UPDATE tickets SET units = units - ?, calls = calls - 1 WHERE id = ?", units, id);
      this.#countCall(bound.provider);
      return { visitor: open.visitor, ticket: id, units, id, provider: bound.provider, isNew: false };
    }
    // A ticket can end while its visitor reads a card. Its calls then count like any others, at the same provider.
    if (this.#left(caller, limit) < units) return { why: "visitor" };
    const isNew = !bound || (ticket === null && isFirst);
    const found = isNew ? this.#choose(offered, skip, { units, calls: CALLS_IN_A_MESSAGE }) : bound;
    if ("why" in found) return found;
    if (isNew) this.#bind(id, found.provider);
    this.#spend(caller, units, found.provider);
    this.#countCall(found.provider);
    return { visitor: caller, ticket: null, units, id, provider: found.provider, isNew };
  }

  /** Puts a charge right, once the model has said what the call cost. @param {Charge} charge */
  settle({ visitor, ticket, units, provider }, used) {
    this.#today();
    const isOpen = ticket && this.#rows("SELECT id FROM tickets WHERE id = ?", ticket).length > 0;
    if (isOpen) this.sql.exec("UPDATE tickets SET units = units + ? WHERE id = ?", units - used, ticket);
    else this.#spend(visitor, used - units, provider);
  }

  /** Undoes a call that wasn't answered. A message that starts with it can then go to another provider. @param {Charge} charge */
  giveBack(charge) {
    this.settle(charge, 0);
    if (charge.isNew) this.sql.exec("DELETE FROM bound WHERE id = ?", charge.id);
  }

  /**
   * Leaves a provider alone for a while, so no challenge starts that can't finish.
   * @param {string} provider
   * @param {boolean} isUsedUp Then everything that draws on the same allowance rests too.
   */
  rest(provider, isUsedUp) {
    const [name, time] = isUsedUp ? [usedUp(poolOf(provider)), TRY_AGAIN_AFTER] : [provider, REST_AFTER_FAILURE];
    this.sql.exec("INSERT OR REPLACE INTO rests VALUES (?, ?)", name, this.now() + time);
  }

  /** The first provider with room for all of it. @returns {{ provider: string } | { why: Refusal }} */
  #choose(offered, skip, { units, calls }) {
    this.#endOldTickets();
    this.sql.exec("DELETE FROM bound WHERE began <= ?", this.now() - 60 * MINUTE);
    let isFull = false;
    for (const { id, pool, startsAMinute, unitsADay, requestsADay } of PROVIDERS) {
      if (!offered.includes(id) || skip.includes(id) || this.#isResting(id)) continue;
      const used = this.#pool(pool);
      const [{ open }] = this.#rows(
        "SELECT COUNT(*) AS open FROM bound JOIN tickets ON tickets.id = bound.id WHERE provider = ?",
        id,
      );
      const [{ started }] = this.#rows(
        "SELECT COUNT(*) AS started FROM bound WHERE provider = ? AND (began > ? OR id IN (SELECT id FROM tickets))",
        id,
        this.now() - MINUTE,
      );
      const hasRoom =
        !this.#isResting(usedUp(pool)) &&
        started < startsAMinute &&
        used.units + units <= unitsADay &&
        used.requests + open * CHALLENGE.calls + calls <= requestsADay;
      if (hasRoom) return { provider: id };
      isFull = true;
    }
    return { why: isFull ? "everyone" : "failing" };
  }

  #bind(id, provider) {
    this.sql.exec("INSERT OR REPLACE INTO bound VALUES (?, ?, ?)", id, provider, this.now());
  }

  #isResting(name) {
    return this.#rows("SELECT name FROM rests WHERE name = ? AND ends > ?", name, this.now()).length > 0;
  }

  /** What a pool has given in its own day, which can start at another hour than ours. */
  #pool(name) {
    const { dayStarts } = /** @type {import("./providers.js").Provider} */ (
      PROVIDERS.find(({ pool }) => pool === name)
    );
    const day = Math.floor((this.now() - dayStarts) / DAY);
    const [saved] = this.#rows("SELECT * FROM pools WHERE pool = ?", name);
    if (saved?.day === day) return saved;
    this.sql.exec("INSERT OR REPLACE INTO pools VALUES (?, ?, 0, 0)", name, day);
    return { pool: name, day, units: 0, requests: 0 };
  }

  #countCall(provider) {
    const { pool } = this.#pool(poolOf(provider));
    this.sql.exec("UPDATE pools SET requests = requests + 1 WHERE pool = ?", pool);
  }

  #rows(query, ...values) {
    return this.sql.exec(query, ...values).toArray();
  }

  /** Who a call counts for: the visitor, and for IPv6 also the large network around it, with a space between them. */
  async #visitor(address) {
    const own = await this.#scramble(network(address));
    return address.includes(":") ? `${own} ${await this.#scramble(`${network(address, 3)}, all of it`)}` : own;
  }

  #left(visitor, limit) {
    this.#endOldTickets();
    const left = visitor.split(" ").map((name, at) => {
      const [row] = this.#rows("SELECT units FROM spent WHERE visitor = ?", name);
      return limit * (at === 0 ? 1 : VISITORS_IN_A_NETWORK) - (row?.units ?? 0);
    });
    return Math.min(...left);
  }

  #spend(visitor, units, provider) {
    for (const name of visitor.split(" ")) {
      this.sql.exec(
        "INSERT INTO spent (visitor, units) VALUES (?, ?) ON CONFLICT (visitor) DO UPDATE SET units = units + excluded.units",
        name,
        units,
      );
    }
    this.#spendFrom(provider, units);
  }

  /** What is given back can be from the day before, so a pool never goes below nothing. */
  #spendFrom(provider, units) {
    const { pool } = this.#pool(poolOf(provider));
    this.sql.exec("UPDATE pools SET units = MAX(0, units + ?) WHERE pool = ?", units, pool);
  }

  #endOldTickets() {
    this.#today();
    this.#end(this.#rows("SELECT * FROM tickets WHERE ends <= ?", this.now()));
  }

  #end(tickets) {
    for (const { id, visitor, units } of tickets) {
      // A ticket from before 30 December has no provider written down. There was only this one.
      const [{ provider } = { provider: "gemma" }] = this.#rows("SELECT provider FROM bound WHERE id = ?", id);
      this.#spend(visitor, -units, provider);
      this.sql.exec("DELETE FROM tickets WHERE id = ?", id);
    }
  }

  /** Today's row. A new day (UTC, as on the plan) clears every count and changes the salt. */
  #today() {
    const date = new Date(this.now()).toISOString().slice(0, 10);
    const saved = this.sql.exec("SELECT date, salt FROM day").toArray()[0];
    if (saved?.date === date) return saved;
    const today = { date, salt: crypto.randomUUID() };
    // The visitors' counts start again. A provider's day can go on, so it gets back what its challenges held.
    this.#end(this.#rows("SELECT * FROM tickets"));
    this.sql.exec("DELETE FROM spent");
    this.sql.exec("DELETE FROM day");
    this.sql.exec("INSERT INTO day (date, salt) VALUES (?, ?)", today.date, today.salt);
    return today;
  }

  /** There are few enough IPv4 addresses to try them all, so a plain hash would hide nothing. */
  async #scramble(text) {
    const bytes = new TextEncoder().encode(`${this.#today().salt} ${text}`);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
}

/** The name under which a pool rests. A provider can have the same name as its pool. */
const usedUp = (pool) => `${pool}, used up`;
const poolOf = (provider) => PROVIDERS.find(({ id }) => id === provider)?.pool ?? provider;

/** One home or phone gets a whole /64 of IPv6 addresses, so those count as one visitor. Three groups are a /48. */
function network(address, size = 4) {
  if (!address.includes(":")) return address;
  const [start, end] = address.split("::");
  const groups = start ? start.split(":") : [];
  if (end !== undefined) {
    const after = end ? end.split(":") : [];
    while (groups.length + after.length < 8) groups.push("0");
    groups.push(...after);
  }
  return groups
    .slice(0, size)
    .map((group) => group.padStart(4, "0").toLowerCase())
    .join(":");
}
