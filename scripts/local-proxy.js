// Runs the free model proxy on this computer, with the same rules but a scripted model.

import { DatabaseSync } from "node:sqlite";
import { Readable } from "node:stream";
import { Counter } from "../proxy/counter.js";
import { connect } from "../proxy/providers.js";
import { handle } from "../proxy/proxy.js";

/** Node's SQLite, with the small interface of a Durable Object's store. */
export function memorySql() {
  const database = new DatabaseSync(":memory:");
  return {
    exec(query, ...values) {
      const rows = database.prepare(query).all(...values);
      return { toArray: () => rows };
    },
  };
}

/**
 * @param {{ ai: any, origins: () => string[], unitsPerVisitor?: number, keys?: Record<string, string>, timeToStart?: number, fetch?: typeof globalThis.fetch }} options
 *   Without `keys`, only Cloudflare's models are there. `fetch` reaches the other companies.
 * @returns {import("node:http").RequestListener}
 */
export function localProxy({ ai, origins, unitsPerVisitor = UNITS_PER_VISITOR, keys = {}, timeToStart, fetch }) {
  const counter = new Counter(memorySql());
  const providers = connect({ AI: ai, ...keys }, fetch);
  return async (request, response) => {
    const chunks = await Array.fromAsync(request);
    const answer = await handle(
      new Request(`http://${request.headers.host}${request.url}`, {
        method: request.method,
        headers: request.headers,
        ...(chunks.length > 0 && { body: Buffer.concat(chunks) }),
      }),
      { providers, counter, origins: origins(), model: MODELS.default, unitsPerVisitor, timeToStart },
    );
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    if (answer.body) Readable.fromWeb(answer.body).pipe(response);
    else response.end();
  };
}

/** For each day, at all providers together. That is about 12 challenges, or 15% of what Cloudflare gives (QR-38). */
export const UNITS_PER_VISITOR = 1500;
export const MODELS = { default: "@cf/google/gemma-4-26b-a4b-it", standIn: "@cf/zai-org/glm-4.7-flash" };
