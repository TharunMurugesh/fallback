// Connects the proxy to Cloudflare. The rules are in proxy.js and counter.js.

import { DurableObject } from "cloudflare:workers";
import { Counter } from "./counter.js";
import { connect } from "./providers.js";
import { handle } from "./proxy.js";

export class VisitorCounter extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.counter = new Counter(state.storage.sql);
  }
  open(address, limit, providers) {
    return this.counter.open(address, limit, providers);
  }
  close(ticket) {
    this.counter.close(ticket);
  }
  take(call, limit, providers) {
    return this.counter.take(call, limit, providers);
  }
  settle(charge, used) {
    this.counter.settle(charge, used);
  }
  giveBack(charge) {
    this.counter.giveBack(charge);
  }
  rest(provider, isUsedUp) {
    this.counter.rest(provider, isUsedUp);
  }
}

export default {
  fetch(request, env) {
    return handle(request, {
      providers: connect(env),
      counter: env.VISITORS.getByName("all"),
      origins: env.ALLOWED_ORIGINS.split(","),
      model: env.MODEL,
      unitsPerVisitor: Number(env.UNITS_PER_VISITOR),
    });
  },
};
