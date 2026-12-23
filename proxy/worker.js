// Connects the proxy to Cloudflare. The rules are in proxy.js and counter.js.

import { DurableObject } from "cloudflare:workers";
import { Counter } from "./counter.js";
import { handle } from "./proxy.js";

export class VisitorCounter extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.counter = new Counter(state.storage.sql);
  }
  take(address, limit) {
    return this.counter.take(address, limit);
  }
  left(address, limit) {
    return this.counter.left(address, limit);
  }
  markUsedUp() {
    this.counter.markUsedUp();
  }
}

export default {
  fetch(request, env) {
    return handle(request, {
      ai: env.AI,
      counter: env.VISITORS.getByName("all"),
      origins: env.ALLOWED_ORIGINS.split(","),
      model: env.MODEL,
      standIn: env.STAND_IN,
      callsPerVisitor: Number(env.CALLS_PER_VISITOR),
    });
  },
};
