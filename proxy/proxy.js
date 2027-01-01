// @ts-check
// The free model proxy: lets our own sites use free models at three companies, within limits.
// Section 6 of docs/specification.md. It never sees a visitor's key, and keeps no chat text.

import { CostReader, mostItCanCost } from "./cost.js";
import { PROVIDERS, ProviderError } from "./providers.js";

// Our agents' largest request was 6 KB and their longest reply 300 tokens. The rest is room to grow.
export const MAX_REQUEST_BYTES = 16 * 1024;
export const MAX_OUTPUT_TOKENS = 500;
/**
 * Names the challenge that a call belongs to. Its units were set aside before it started. Any other name stands for
 * one message, such as a list to read, which then stays with one provider.
 */
export const TICKET_HEADER = "X-Fallback-Ticket";

/** On a reply that isn't from a model. The page's guard stops a challenge when it sees this. */
export const STOPPED_HEADER = "X-Fallback-Stopped";
export const MODEL_HEADER = "X-Fallback-Model";

/** Who can speak in a chat. The runtime sends no others. */
const ROLES = ["system", "user", "assistant", "tool"];

/** How long one call may wait for a busy provider in all. A whole challenge has 90 seconds. */
const LONGEST_WAIT = 30_000;
/** How long a provider may take to start its reply. */
const TIME_TO_START = 25_000;
/** A short failure is often over at once, and a new start would ask the visitor for every approval again. */
const TRIES_AFTER_FAILURE = 2;

const OWN_KEY = "To keep going now, add your own key in the AI model settings.";

/**
 * @typedef {object} Services
 * @property {Map<string, import("./providers.js").Ask>} providers From connect(), by ID.
 * @property {{ open: Function, close: Function, take: Function, settle: Function, giveBack: Function, rest: Function }} counter A Counter, here or in its Durable Object.
 * @property {string[]} origins The sites that may use the proxy.
 * @property {string} model The one model a request may name. Whoever answers, the page always asks for this one.
 * @property {number} unitsPerVisitor For each day, at all providers together.
 * @property {number} [timeToStart] How long a provider may take to begin. Only a trial on a slow model sets it.
 * @property {(ms: number) => Promise<unknown>} [wait]
 */

/**
 * @param {Request} request
 * @param {Services} services
 * @returns {Promise<Response>}
 */
export async function handle(request, services) {
  // For the uptime check, which isn't one of our sites. It reaches no model and nobody's count.
  if (/^(GET|HEAD)$/.test(request.method) && new URL(request.url).pathname === "/health") {
    return text(200, "The model proxy is up.", { "Cache-Control": "no-store" });
  }
  const origin = request.headers.get("Origin") ?? "";
  if (!services.origins.includes(origin)) return text(403, "This proxy only serves Fallback's own sites.", {});
  const cors = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Expose-Headers": `${STOPPED_HEADER}, ${MODEL_HEADER}`,
    Vary: "Origin",
  };
  const address = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const ticket = nameIn(request.headers.get(TICKET_HEADER));
  const { pathname, searchParams } = new URL(request.url);
  const route = `${request.method} ${pathname}`;
  const offered = [...services.providers.keys()];

  if (request.method === "OPTIONS") {
    const allowed = {
      "Access-Control-Allow-Methods": "GET, POST, DELETE",
      "Access-Control-Allow-Headers": `Content-Type, ${TICKET_HEADER}`,
    };
    return new Response(null, { status: 204, headers: { ...cors, ...allowed, "Access-Control-Max-Age": "86400" } });
  }
  if (route === "POST /v1/challenge") {
    const skip = (searchParams.get("skip") ?? "").split(",");
    const opened = await services.counter.open(address, services.unitsPerVisitor, { offered, skip });
    const company = PROVIDERS.find(({ id }) => id === opened.provider)?.company;
    const body = { ticket: null, ...opened, ...(company && { company }) };
    return Response.json(body, { headers: { ...cors, "Cache-Control": "no-store" } });
  }
  if (route === "DELETE /v1/challenge") {
    if (ticket) await services.counter.close(ticket);
    return new Response(null, { status: 204, headers: cors });
  }
  if (route === "GET /v1/models") {
    return Response.json({ object: "list", data: [{ id: services.model, object: "model" }] }, { headers: cors });
  }
  if (route !== "POST /v1/chat/completions") return text(404, "Not found.", cors);

  const input = await readInput(request, services.model);
  if ("problem" in input) return text(input.status, input.problem, cors);
  const timezone = /** @type {any} */ (request).cf?.timezone;
  return converse(input, { address, ticket }, services, offered, cors, timezone);
}

/**
 * Answers one call. When the call is the first of a chat message and its provider fails, the next one gets it. A
 * later call can't move, because the message would then be written by two models. The page starts a challenge again.
 */
async function converse(input, { address, ticket }, services, offered, cors, timezone) {
  const { counter, providers, unitsPerVisitor, wait = pause, timeToStart = TIME_TO_START } = services;
  const models = PROVIDERS.filter(({ id }) => providers.has(id)).map(({ model }) => model);
  const units = mostItCanCost(models, new TextEncoder().encode(JSON.stringify(input)).length, MAX_OUTPUT_TOKENS);
  const lastWords = input.messages.findLastIndex((message) => message?.role === "user");
  const call = {
    ...{ address, ticket, units },
    words: JSON.stringify(input.messages.slice(0, lastWords + 1)),
    isFirst: lastWords === input.messages.length - 1,
  };
  const question = { ...input, stream: true, max_completion_tokens: MAX_OUTPUT_TOKENS };
  const skip = [];
  for (;;) {
    const charge = await counter.take(call, unitsPerVisitor, { offered, skip });
    if ("why" in charge) return refused(charge.why, cors, timezone);
    const provider = PROVIDERS.find(({ id }) => id === charge.provider);
    const ask = providers.get(charge.provider);
    if (!provider || !ask) throw new Error(`${charge.provider} isn't connected`); // Its key was removed a moment ago.
    try {
      // When the reply doesn't say what it cost, or nobody waits for its end, the most it could cost stands.
      const cost = new CostReader(provider.model);
      const settle = () => (cost.units === null ? undefined : counter.settle(charge, cost.units));
      const stream = await patiently(() => started(ask, question, cost, settle, timeToStart), wait);
      const headers = { ...cors, "Content-Type": "text/event-stream", "Cache-Control": "no-store" };
      return new Response(stream, { headers: { ...headers, [MODEL_HEADER]: provider.model } });
    } catch (error) {
      const isUsedUp = error instanceof ProviderError && error.why === "used up";
      console.error(`${provider.model} at ${provider.company} failed: ${String(error).slice(0, 300)}`);
      await counter.giveBack(charge);
      await counter.rest(charge.provider, isUsedUp);
      if (!charge.isNew) return refused(isUsedUp ? "gone" : "failed", cors, timezone);
      skip.push(charge.provider);
    }
  }
}

/** Waits for a busy provider, and asks once more after a failure. */
async function patiently(ask, wait) {
  let waited = 0;
  for (let failures = 0; ; ) {
    try {
      return await ask();
    } catch (/** @type {any} */ error) {
      const why = error instanceof ProviderError ? error.why : "failed";
      if (why === "used up") throw error;
      if (why === "busy") {
        const time = Math.max(1000, /** @type {ProviderError} */ (error).wait);
        waited += time;
        if (waited > LONGEST_WAIT) throw error;
        await wait(time);
      } else if (++failures >= TRIES_AFTER_FAILURE || error.name === "TimeoutError") throw error;
    }
  }
}

/** Takes only the fields a chat needs, so nobody can set the output cap or other costly options. */
async function readInput(request, model) {
  const tooLarge = { status: 413, problem: `A request can have ${MAX_REQUEST_BYTES} bytes at most.` };
  if (Number(request.headers.get("Content-Length")) > MAX_REQUEST_BYTES) return tooLarge;
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_REQUEST_BYTES) return tooLarge;

  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return { status: 400, problem: "The request isn't JSON." };
  }
  if (body?.model !== model) return { status: 400, problem: `This proxy only offers ${model}.` };
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return { status: 400, problem: "The request has no messages." };
  }
  if (!body.messages.every(isText)) {
    return { status: 400, problem: `Messages can have only text, from these roles: ${ROLES.join(", ")}.` };
  }
  if (body.tools !== undefined && !Array.isArray(body.tools)) return { status: 400, problem: "tools must be a list." };
  return {
    messages: body.messages,
    ...(body.tools?.length && { tools: body.tools, tool_choice: "auto" }),
  };
}

/** A picture or a sound could cost more than its size says, and a link in one would be fetched by the provider. */
function isText(message) {
  if (!ROLES.includes(message?.role)) return false;
  const { content } = message;
  if (Array.isArray(content)) return content.every((part) => part?.type === "text" && typeof part.text === "string");
  return typeof content === "string" || (content ?? null) === null; // An agent that only calls a tool says nothing.
}

/** Waits for the first piece, so a provider that fails at once can still be replaced. */
async function started(ask, input, cost, settle, timeToStart) {
  const abort = new AbortController();
  const late = new DOMException("The provider didn't start in time", "TimeoutError");
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      abort.abort(late);
      reject(late);
    }, timeToStart);
  });
  const begin = async () => {
    const reader = (await ask(input, abort.signal)).getReader();
    // A provider can go on writing a reply that nobody waits for any more, and we would pay for it.
    const stop = () => reader.cancel(late).catch(() => {});
    if (abort.signal.aborted) stop();
    else abort.signal.addEventListener("abort", stop, { once: true });
    return { reader, first: await reader.read() };
  };
  const { reader, first } = await Promise.race([begin(), timeout]).finally(() => clearTimeout(timer));
  if (first.done) throw new Error("The model sent nothing");
  // Some providers start a normal reply, and then put the failure in it.
  const start = new TextDecoder().decode(first.value);
  if (/^data: \{"error"/.test(start)) throw new Error("The reply was an error");
  cost.read(first.value);
  return new ReadableStream({
    start(controller) {
      controller.enqueue(first.value);
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (!done) {
        cost.read(value);
        return controller.enqueue(value);
      }
      await settle();
      controller.close();
    },
    cancel: (reason) => reader.cancel(reason),
  });
}

const REFUSALS = {
  visitor: "visitor",
  everyone: "allowance",
  gone: "allowance",
  failing: "model",
  failed: "model",
  ticket: "calls",
};

/**
 * Says why there is no answer. When the free AI is used up, that is a normal chat reply, as the organisers advise:
 * their checker takes a 429 for a broken router.
 */
function refused(why, cors, timezone) {
  const headers = { ...cors, [STOPPED_HEADER]: REFUSALS[why] };
  if (why === "failing")
    return text(502, `The free AI isn't answering right now. Try again later. ${OWN_KEY}`, headers);
  if (why === "failed" || why === "gone") {
    const message = "The free AI stopped in the middle of its answer. Please send your message again.";
    return text(502, message, headers);
  }
  const content =
    why === "everyone"
      ? `The free AI is used up for everyone right now. Drills still work. ${OWN_KEY}`
      : `You've used today's free AI. You get more at ${startOfDay(timezone)}. Drills still work. ${OWN_KEY}`;
  const chunk = { model: "none", choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] };
  return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
    headers: { ...headers, "Content-Type": "text/event-stream" },
  });
}

/** When a visitor's own count starts again, on the clock of the place they seem to be in, which it names. */
function startOfDay(timeZone = "UTC") {
  const midnight = new Date();
  midnight.setUTCHours(24, 0, 0, 0);
  return midnight.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone, timeZoneName: "short" });
}

const nameIn = (header) => (header && /^[\w-]{1,64}$/.test(header) ? header : null);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function text(status, message, headers) {
  return new Response(message, { status, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
}
