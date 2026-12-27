// Connects the proxy to Cloudflare. The rules are in proxy.js and counter.js.

import { DurableObject } from "cloudflare:workers";
import { Counter } from "./counter.js";
import { handle } from "./proxy.js";

export class VisitorCounter extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.counter = new Counter(state.storage.sql);
  }
  open(address, limit) {
    return this.counter.open(address, limit);
  }
  close(ticket) {
    this.counter.close(ticket);
  }
  take(call, limit) {
    return this.counter.take(call, limit);
  }
  settle(charge, used) {
    this.counter.settle(charge, used);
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
      unitsPerVisitor: Number(env.UNITS_PER_VISITOR),
    });
  },
};
