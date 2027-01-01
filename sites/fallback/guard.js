// @ts-check
// Stands in front of fetch while a challenge runs. The runtime trusts a company's agent network
// more than we can: left alone, it could contact any address or make endless model calls.

export const MAX_MODEL_CALLS = 16;
/**
 * Four times what our own proxy takes. A company writes its assistant's instructions, and with the visitor's own
 * key the visitor pays for every word of them.
 */
export const MAX_MODEL_BYTES = 64 * 1024;
export const TIME_LIMIT_MS = 90_000;
const STOPPED_HEADER = "X-Fallback-Stopped"; // Set by proxy/proxy.js.
export const TICKET_HEADER = "X-Fallback-Ticket"; // Read by it.

/** `allowance` is everyone's, and `visitor` is this visitor's own. @typedef {"time" | "calls" | "allowance" | "visitor" | "model" | "user"} StopReason */
/** What our proxy may give as a reason. Any other means that the model failed. */
const FROM_THE_PROXY = ["allowance", "visitor", "calls"];

export class Guard {
  /** @type {StopReason | null} */
  stopped = null;
  modelCalls = 0;
  /** The findings are in, so all that is left for our agents to say is "Done", which nobody sees. */
  #isConcluded = false;
  /** Which model answered, if our proxy says so. */
  model = "";
  #approved = new Set();
  #abort = new AbortController();
  #timeLeft;
  #resumedAt = 0;
  #timer;

  /**
   * @param {{ fetch: typeof globalThis.fetch, ownOrigin: string, modelUrl: string, onStop: (reason: StopReason) => void, timeLimit?: number, ticket?: string | null }} options
   *   `modelUrl` is the chosen provider's base address. `ticket` is what our own proxy set aside for this
   *   challenge, or the name of a turn that must stay with one provider. It is null with the visitor's own key.
   */
  constructor({ fetch, ownOrigin, modelUrl, onStop, timeLimit = TIME_LIMIT_MS, ticket = null }) {
    this.realFetch = fetch;
    this.ownOrigin = ownOrigin;
    this.modelEndpoint = `${modelUrl.replace(/\/$/, "")}/chat/completions`;
    this.onStop = onStop;
    this.ticket = ticket;
    this.#timeLeft = timeLimit;
    this.resume();
  }

  /** Lets the challenge reach one more company. @param {string} origin */
  approve(origin) {
    this.#approved.add(origin);
  }

  /**
   * From now on the page answers our agents' model calls itself, with "Done." Two of a challenge's eleven calls
   * were only that, and they had the longest history to pay for.
   */
  conclude() {
    this.#isConcluded = true;
  }

  /** The time a visitor spends reading a card isn't the agents' time. */
  pause() {
    clearTimeout(this.#timer);
    if (this.#resumedAt) this.#timeLeft -= Date.now() - this.#resumedAt;
    this.#resumedAt = 0;
  }

  resume() {
    if (this.stopped || this.#resumedAt) return;
    this.#resumedAt = Date.now();
    this.#timer = setTimeout(() => this.stop("time"), this.#timeLeft);
  }

  /** Refuses everything from now on, and ends what is still open. @param {StopReason} reason */
  stop(reason) {
    if (this.stopped) return;
    this.stopped = reason;
    clearTimeout(this.#timer);
    this.#abort.abort(new Error(`The challenge was stopped: ${reason}`));
    this.onStop(reason);
  }

  /** Stops the clock when a challenge ends by itself. */
  finish() {
    clearTimeout(this.#timer);
  }

  /** @type {typeof fetch} */
  fetch = async (input, init = {}) => {
    if (this.stopped) throw new Error(`The challenge was stopped: ${this.stopped}`);
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : String(input), `${this.ownOrigin}/`);
    const isModelCall = url.href === this.modelEndpoint;
    const isOwn = url.origin === this.ownOrigin;
    if (!isModelCall && !isOwn && !this.#approved.has(url.origin)) {
      throw new Error(`Blocked: the visitor didn't approve ${url.origin}`);
    }
    if (isModelCall && this.#isConcluded) return saysDone();
    if (isModelCall && this.modelCalls >= MAX_MODEL_CALLS) {
      this.stop("calls");
      throw new Error("Blocked: too many model calls in one challenge");
    }
    // The challenge goes on without that company's reply.
    if (isModelCall && (await bytesOf(init.body ?? request)) > MAX_MODEL_BYTES) {
      throw new Error("Blocked: a request to the visitor's AI model that is too long");
    }
    if (isModelCall) this.modelCalls += 1;

    const theirs = init.signal ?? request?.signal;
    const signal = theirs ? AbortSignal.any([theirs, this.#abort.signal]) : this.#abort.signal;
    // An approved company could otherwise pass the request on to one that wasn't approved.
    const response = await this.realFetch(input, {
      ...init,
      signal,
      ...(!isOwn && { redirect: "error" }),
      ...(isModelCall && this.ticket && { headers: withTicket(init.headers ?? request?.headers, this.ticket) }),
    });
    if (isModelCall) this.#checkModelReply(response);
    return response;
  };

  /** Our proxy's own messages look like chat. They must never be shown as a company's words. */
  #checkModelReply(response) {
    this.model = response.headers.get("X-Fallback-Model") ?? this.model;
    const reason = response.headers.get(STOPPED_HEADER);
    if (reason === null) return;
    this.stop(/** @type {StopReason} */ (FROM_THE_PROXY.includes(reason) ? reason : "model"));
    throw new Error("The free model isn't available");
  }
}

/** How much a request would send. @param {BodyInit | Request | null} body */
async function bytesOf(body) {
  if (body === null) return 0;
  const copy = body instanceof Request ? body.clone() : new Response(body);
  return (await copy.arrayBuffer()).byteLength;
}

/** A model's streamed answer with one word in it, in the format of every provider that the page can use. */
function saysDone() {
  const piece = (delta, finish_reason) =>
    `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
  const text = `${piece({ role: "assistant", content: "Done." }, null)}${piece({}, "stop")}data: [DONE]\n\n`;
  return new Response(text, { headers: { "Content-Type": "text/event-stream" } });
}

function withTicket(headers, ticket) {
  const all = new Headers(headers);
  all.set(TICKET_HEADER, ticket);
  return all;
}
