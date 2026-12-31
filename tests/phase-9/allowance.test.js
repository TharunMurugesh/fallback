// Step B of phase 9: a challenge that starts can finish, and nobody can use up everyone's day.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CostReader, mostItCanCost } from "../../proxy/cost.js";
import { CHALLENGE, Counter } from "../../proxy/counter.js";
import { connect } from "../../proxy/providers.js";
import { handle, MAX_OUTPUT_TOKENS, MAX_REQUEST_BYTES, STOPPED_HEADER, TICKET_HEADER } from "../../proxy/proxy.js";
import { UNITS_PER_VISITOR as LIMIT, MODELS, memorySql } from "../../scripts/local-proxy.js";
import { TICKET_HEADER as ON_THE_PAGE } from "../../sites/fallback/guard.js";

const SITE = "https://fallback.example";
const DAY = 10_000; // The plan's units for everyone.

/** `cost` gives the units of one call, from its bytes. Null when the model doesn't say. */
function setUp({ cost = () => 7, now = () => Date.UTC(2026, 11, 28, 9) } = {}) {
  let used = 0;
  const ai = {
    async run(_, input) {
      const units = cost(new TextEncoder().encode(JSON.stringify(input.messages)).length);
      used += units ?? 0;
      const last = units === null ? "" : `data: {"choices":[],"usage":{"neurons":${units}}}\n\n`;
      return new Response(`data: {"choices":[{"delta":{"content":"Hi"}}]}\n\n${last}data: [DONE]\n\n`).body;
    },
  };
  const services = {
    providers: connect({ AI: ai }),
    counter: new Counter(memorySql(), now),
    origins: [SITE],
    unitsPerVisitor: LIMIT,
  };
  const send = (method, path, { address = "203.0.113.7", ticket = "", text = "Hello" } = {}) =>
    handle(
      new Request(`https://proxy.example/v1/${path}`, {
        method,
        headers: { Origin: SITE, "CF-Connecting-IP": address, ...(ticket && { [TICKET_HEADER]: ticket }) },
        ...(path.startsWith("chat") && {
          body: JSON.stringify({ model: MODELS.default, messages: [{ role: "user", content: text }] }),
        }),
      }),
      { ...services, model: MODELS.default },
    );
  /** Whether the model answered. It reads the whole reply, as the page does. */
  const call = async (options) => {
    const response = await send("POST", "chat/completions", options);
    await response.text();
    return response.headers.get(STOPPED_HEADER) === null && response.ok;
  };
  const open = async (address) => (await (await send("POST", "challenge", { address })).json()).ticket;
  const close = (ticket) => send("DELETE", "challenge", { ticket });
  return { call, open, close, used: () => used };
}

describe("T9.11 a challenge that has started can finish", () => {
  test("its calls come from another address, whose own allowance is gone", async () => {
    const { call, open } = setUp({ cost: () => 12 });
    while (await call({ address: "2001:db8::1" }));
    const ticket = await open("203.0.113.7");
    for (let number = 1; number <= 10; number++) {
      assert.ok(await call({ address: "2001:db8::1", ticket, text: "x".repeat(5000) }), `call ${number} was refused`);
    }
  });

  test("two challenges have a ticket each, and one can't use the other's units", async () => {
    const { call, open } = setUp();
    const [first, second] = [await open(), await open()];
    assert.notEqual(first, second);
    for (let number = 1; number <= CHALLENGE.calls; number++) assert.ok(await call({ ticket: first }));
    assert.equal(await call({ ticket: first }), false, "a ticket is good for 16 calls");
    assert.ok(await call({ ticket: second }));
  });

  test("when a visitor's day is set aside, the next one waits until one ends, and gets what was left over", async () => {
    const { call, open, close } = setUp();
    const first = await open();
    for (let held = 2 * CHALLENGE.units; held <= LIMIT; held += CHALLENGE.units) assert.ok(await open());
    assert.equal(await open(), null);
    await call({ ticket: first });
    await close(first);
    assert.notEqual(await open(), null);
  });

  test("one that is never closed ends after 10 minutes, and its late calls count like any others", async () => {
    let time = Date.UTC(2026, 11, 28, 9);
    const { call, open } = setUp({ now: () => time });
    const [first] = [await open(), await open()];
    time += CHALLENGE.minutes * 60_000;
    assert.ok(await call({ ticket: first }), "the visitor was still reading a card");
    assert.notEqual(await open(), null);
  });

  test("a visitor gets at least ten challenges a day, at what a live one costs", async () => {
    const { call, open, close } = setUp({ cost: () => 12 }); // 120 units in 10 calls.
    let challenges = 0;
    for (let ticket = await open(); ticket; ticket = await open()) {
      for (let number = 0; number < 10; number++) assert.ok(await call({ ticket, text: "x".repeat(4000) }));
      await close(ticket);
      challenges += 1;
    }
    assert.ok(challenges >= 10, `only ${challenges}`);
  });

  test("the page and the proxy call the ticket by the same name", () => assert.equal(ON_THE_PAGE, TICKET_HEADER));
});

describe("T9.12 one visitor gets at most 15% of a day's units", () => {
  const most = (bytes) => mostItCanCost([MODELS.default, MODELS.standIn], bytes, MAX_OUTPUT_TOKENS);
  const largest = "7".repeat(MAX_REQUEST_BYTES - 200); // Each digit is a token of its own.

  test("with the largest calls, one after another or all at once, with tickets or without", async () => {
    for (const withTickets of [false, true]) {
      for (const atOnce of [1, 20]) {
        const { call, open, used } = setUp({ cost: most });
        for (let round = 0; round < 20; round++) {
          const ticket = withTickets ? ((await open()) ?? "") : "";
          await Promise.all(Array.from({ length: atOnce }, () => call({ ticket, text: largest })));
        }
        assert.ok(used() > 0 && used() <= 0.15 * DAY, `${used()} units, tickets ${withTickets}, ${atOnce} at once`);
      }
    }
  });
  test("when the model doesn't say what a call cost, the most it could cost is counted", async () => {
    const { call } = setUp({ cost: () => null });
    let calls = 0;
    while (await call({ text: largest })) calls += 1;
    assert.equal(calls, Math.floor(LIMIT / most(MAX_REQUEST_BYTES)));
  });
  test("the largest call fits in a challenge", () => assert.ok(most(MAX_REQUEST_BYTES) < CHALLENGE.units));
});

test("T9.12 the cost is read from the reply, however it is cut into pieces", () => {
  const read = (text, size) => {
    const reader = new CostReader(MODELS.default);
    const bytes = new TextEncoder().encode(text);
    for (let at = 0; at < bytes.length; at += size) reader.read(bytes.subarray(at, at + size));
    return reader.units;
  };
  const piece = (units) => `data: {"choices":[{"delta":{"content":"é"}}],"usage":{"neurons":${units}}}\n\n`;
  const reply = `${piece(0.1).repeat(300)}${piece(6.42)}data: [DONE]\n\n`;
  for (const size of [1, 7, 100_000]) assert.equal(read(reply, size), 6.42);
  assert.equal(read('{"usage":{"prompt_tokens":1000,"completion_tokens":100}}', 9), 11.8183);
  assert.equal(read("data: [DONE]", 5), null);
});
