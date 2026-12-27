// Runs the free model proxy on this computer, with the same rules but a scripted model.

import { DatabaseSync } from "node:sqlite";
import { Readable } from "node:stream";
import { Counter } from "../proxy/counter.js";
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
 * @param {{ ai: object, origins: () => string[], unitsPerVisitor?: number }} options
 * @returns {import("node:http").RequestListener}
 */
export function localProxy({ ai, origins, unitsPerVisitor = 500 }) {
  const counter = new Counter(memorySql());
  return async (request, response) => {
    const chunks = await Array.fromAsync(request);
    const answer = await handle(
      new Request(`http://${request.headers.host}${request.url}`, {
        method: request.method,
        headers: request.headers,
        ...(chunks.length > 0 && { body: Buffer.concat(chunks) }),
      }),
      { ai, counter, origins: origins(), model: MODELS.default, standIn: MODELS.standIn, unitsPerVisitor },
    );
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    if (answer.body) Readable.fromWeb(answer.body).pipe(response);
    else response.end();
  };
}

export const MODELS = { default: "@cf/google/gemma-4-26b-a4b-it", standIn: "@cf/zai-org/glm-4.7-flash" };
