// @ts-check
// The free model proxy: lets our own sites use Cloudflare's free models, within limits.
// Section 6 of docs/specification.md. It never sees a visitor's key, and keeps no chat text.

export const MAX_REQUEST_BYTES = 32 * 1024;
export const MAX_OUTPUT_TOKENS = 1500;
export const CALLS_IN_A_CHALLENGE = 16;

/** On a reply that isn't from a model. The page's guard stops a challenge when it sees this. */
export const STOPPED_HEADER = "X-Fallback-Stopped";
export const MODEL_HEADER = "X-Fallback-Model";

const USED_UP =
  "Today's free allowance on this site is used up. It returns at 00:00 UTC. " +
  "To keep going, add your own key in the AI model settings.";

/**
 * @typedef {object} Services
 * @property {{ run: (model: string, input: object) => Promise<any> }} ai
 * @property {{ take: (address: string, limit: number) => Promise<boolean>, left: (address: string, limit: number) => Promise<number>, markUsedUp: () => any }} counter
 * @property {string[]} origins The sites that may use the proxy.
 * @property {string} model The one model a request may name.
 * @property {string} standIn Used once when the first model fails.
 * @property {number} callsPerVisitor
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
  const route = `${request.method} ${new URL(request.url).pathname}`;

  if (request.method === "OPTIONS") {
    const allowed = { "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type" };
    return new Response(null, { status: 204, headers: { ...cors, ...allowed, "Access-Control-Max-Age": "86400" } });
  }
  if (route === "GET /v1/allowance") {
    const left = await services.counter.left(address, services.callsPerVisitor);
    const body = { calls_left: left, enough_for_a_challenge: left >= CALLS_IN_A_CHALLENGE };
    return Response.json(body, { headers: { ...cors, "Cache-Control": "no-store" } });
  }
  if (route === "GET /v1/models") {
    return Response.json({ object: "list", data: [{ id: services.model, object: "model" }] }, { headers: cors });
  }
  if (route !== "POST /v1/chat/completions") return text(404, "Not found.", cors);

  const input = await readInput(request, services.model);
  if ("problem" in input) return text(input.status, input.problem, cors);
  if (!(await services.counter.take(address, services.callsPerVisitor))) return usedUp(cors);
  return answer(input, services, cors);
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
  if (body.tools !== undefined && !Array.isArray(body.tools)) return { status: 400, problem: "tools must be a list." };
  return { messages: body.messages, ...(body.tools?.length && { tools: body.tools, tool_choice: "auto" }) };
}

async function answer(input, { ai, counter, model, standIn }, cors) {
  const options = {
    ...input,
    stream: true,
    max_completion_tokens: MAX_OUTPUT_TOKENS,
    // Reasoning first would use about twice the units.
    chat_template_kwargs: { enable_thinking: false },
  };
  for (const name of [model, standIn]) {
    try {
      const stream = await started(await ai.run(name, options));
      const headers = { ...cors, "Content-Type": "text/event-stream", "Cache-Control": "no-store" };
      return new Response(stream, { headers: { ...headers, [MODEL_HEADER]: name } });
    } catch (error) {
      if (isOutOfUnits(error)) {
        await counter.markUsedUp();
        return usedUp(cors); // The second model draws on the same units.
      }
      console.error(`${name} failed: ${String(error).slice(0, 300)}`);
    }
  }
  return text(502, "The free model isn't answering right now. Try again, or use your own key.", {
    ...cors,
    [STOPPED_HEADER]: "model",
  });
}

/** Waits for the first piece, so a model that fails at once can still be replaced. */
async function started(stream) {
  const reader = stream.getReader();
  const first = await reader.read();
  if (first.done) throw new Error("The model sent nothing");
  return new ReadableStream({
    start(controller) {
      controller.enqueue(first.value);
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel: (reason) => reader.cancel(reason),
  });
}

/** Cloudflare's error 3036: the plan's daily units are gone. */
function isOutOfUnits(error) {
  return /\b3036\b|daily free allocation/i.test(String(error?.message ?? error));
}

/** A normal chat reply, as the organisers advise: their checker takes a 429 for a broken router. */
function usedUp(cors) {
  const chunk = { model: "none", choices: [{ index: 0, delta: { content: USED_UP }, finish_reason: "stop" }] };
  return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
    headers: { ...cors, "Content-Type": "text/event-stream", [STOPPED_HEADER]: "allowance" },
  });
}

function text(status, message, headers) {
  return new Response(message, { status, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
}
