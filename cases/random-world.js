// Invents companies that need each other, and knows what really happens to each when one fails.
// The simulator compares the verdicts with that truth.

const FAILING_CLOUD = "x.world.example"; // Has no site, so it never answers.
const NEEDED = ["a", "b", "c", "d", "e"].map((name) => `${name}.world.example`);
const MAIN = "main.world.example";
const BACKUP = "backup.world.example";
const TODAY = "2026-12-23";

/** A repeatable random source (mulberry32). The same seed always gives the same worlds. */
export function createRandom(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const below = (limit) => Math.floor(next() * limit);
  return { chance: (share) => next() < share, below, pick: (list) => list[below(list.length)] };
}

/**
 * @param {ReturnType<typeof createRandom>} random
 * @param {{ lasts: number[], accepts: number[] }} times
 */
export function createWorld(random, { lasts, accepts }) {
  // Each company needs only earlier ones, so a true world never goes in circles.
  const companies = {};
  NEEDED.forEach((host, position) => {
    const hasList = random.chance(0.7);
    const earlier = [FAILING_CLOUD, ...NEEDED.slice(0, position)];
    companies[host] = { needs: hasList ? randomNeeds(random, earlier) : null, restart: random.pick([0, 5, 30]) };
  });
  const forMain = [FAILING_CLOUD, ...NEEDED];
  companies[MAIN] = { needs: randomNeeds(random, forMain), restart: random.pick([0, 5, 30]) };
  companies[BACKUP] = { needs: randomNeeds(random, [...forMain, MAIN]), restart: random.pick([0, 5, 30]) };

  const question = {
    drill: "random",
    failure: random.pick([FAILING_CLOUD, NEEDED.at(-1)]),
    failure_name: "The failed company",
    lasts_minutes: random.pick(lasts),
    accept_minutes: random.pick(accepts),
    today: TODAY,
  };
  return { companies, setup: { question, main: MAIN, backup: BACKUP } };
}

export function randomNeeds(random, hosts) {
  return Array.from({ length: 1 + random.below(3) }, () => {
    const chosen = new Set(Array.from({ length: 1 + random.below(2) }, () => random.pick(hosts)));
    return {
      for: "something",
      any_of: [...chosen].map((host) => ({ host, name: host.split(".")[0] })),
      switch_minutes: random.pick([0, 5, 20, 90]),
    };
  });
}

/**
 * What really happens: minutes until the company is up again.
 * Written apart from judge.js on purpose. Sharing its code would hide the same mistake twice.
 */
export function trueDowntime(host, world) {
  const { failure, lasts_minutes } = world.setup.question;
  if (host === failure) return lasts_minutes;
  const company = world.companies[host];
  if (!company?.needs) return 0;

  let latest = 0;
  for (const { any_of, switch_minutes } of company.needs) {
    const outages = any_of.map((option) => trueDowntime(option.host, world));
    outages.forEach((outage, inUse) => {
      if (outage === 0) return; // The one in use never failed, so there is nothing to switch.
      const others = outages.filter((_, option) => option !== inUse);
      latest = Math.max(latest, Math.min(outage, ...others.map((other) => other + switch_minutes)));
    });
  }
  return latest > 0 ? latest + company.restart : 0;
}

/** Some companies with a longer list don't know that they need one company on it. */
export function forgetCompanies(world, random, share) {
  for (const company of Object.values(world.companies)) {
    const groups = company.needs ?? [];
    if (groups.length > 1 && random.chance(share))
      company.knownNeeds = groups.toSpliced(random.below(groups.length), 1);
  }
}

export function hasSite(host) {
  return host !== FAILING_CLOUD;
}

/** What a company works out from the list it knows. Without a gap in that list, it is the truth. */
function honestDowntime(host, world) {
  const company = world.companies[host];
  if (!company.knownNeeds) return trueDowntime(host, world);
  const asItKnows = { ...world.companies, [host]: { ...company, needs: company.knownNeeds } };
  return trueDowntime(host, { ...world, companies: asItKnows });
}

/** An honest company's answer. A late one sometimes just says "stops". */
export function truthfulAnswer(host, world, random) {
  return answerFor(host, honestDowntime(host, world), world, random);
}

/**
 * The answer of a company that knows only its own list. It sees that the failed company is on it, and takes
 * for granted that everyone else on it stays up. This is how most firms know their suppliers.
 */
export function shortSightedAnswer(host, world, random) {
  const { needs, knownNeeds = needs, restart } = world.companies[host];
  const companies = Object.fromEntries(
    Object.keys(world.companies).map((other) => [other, { needs: null, restart: 0 }]),
  );
  companies[host] = { needs: knownNeeds, restart };
  return answerFor(host, trueDowntime(host, { ...world, companies }), world, random);
}

/** The answer of a company that honestly believes it does better than it will. */
export function hopefulAnswer(host, world, random) {
  const truth = honestDowntime(host, world);
  const isUnaffected = truth === 0 || host === world.setup.question.failure;
  const belief = isUnaffected || random.chance(0.5) ? 0 : Math.max(1, Math.floor(truth / 3));
  return answerFor(host, isUnaffected ? truth : belief, world, random);
}

function answerFor(host, downtime, world, random) {
  const { drill, failure, lasts_minutes, accept_minutes } = world.setup.question;
  const { needs, knownNeeds = needs } = world.companies[host];
  const saysStops = host === failure || (downtime > accept_minutes && random.chance(0.4));
  const says =
    downtime === 0
      ? { answer: "works" }
      : saysStops
        ? { answer: "stops" }
        : { answer: "recovers", back_after_minutes: downtime };
  return {
    format: "fallback-answer/1",
    question: { drill, failure, lasts_minutes },
    ...says,
    reviewed_on: "2026-11-01",
    ...(knownNeeds && { needs: knownNeeds }),
  };
}
