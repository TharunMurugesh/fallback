// What a challenge leaves behind, with no page: its doubts, how they read in the verdict's words, and
// what survives a full reload of the page.

import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { CLOUD_X, FACTS, FIRST_BACKUP, MAIN, SECOND_BACKUP } from "../../cases/sample-world.js";
import { answerDrill } from "../../kit/answer-drill.js";
import { suppliersToChallenge } from "../../sites/fallback/challenge-facts.js";
import { Challenges, doubtsAbout } from "../../sites/fallback/challenges.js";
import { Drill } from "../../sites/fallback/drill.js";
import { load, save } from "../../sites/fallback/saved.js";
import { explain, whyItStopped } from "../../sites/fallback/words.js";

const NAMES = { [CLOUD_X.host]: CLOUD_X.name, [MAIN]: "Main", [FIRST_BACKUP]: "First", [SECOND_BACKUP]: "Second" };
const REPLY = {
  host: SECOND_BACKUP,
  question: "Can you send 60,000 an hour?",
  asked_at: "2026-12-25T10:00:00.000Z",
  reply: "Only 10,000.",
};
const NOTHING = {
  handover: "",
  replies: [],
  notAsked: [],
  needs: [],
  leftOut: [],
  stopped: null,
  error: null,
  model: "",
  modelCalls: 0,
};
let challenges;
let changes;
let lastId;

beforeEach(() => {
  changes = 0;
  lastId = 0;
  challenges = new Challenges({ onChange: () => changes++ });
});

/** Runs a drill to its end, with every company telling the truth. */
async function runDrill(backup) {
  let lastDrill = 0;
  const drill = new Drill({
    ask: async (host, question) => answerDrill(FACTS[host], question),
    setup: { failure: CLOUD_X.host, lasts_minutes: 240, accept_minutes: 60, main: MAIN, backup },
    names: NAMES,
    today: () => "2026-12-25",
    newId: () => `d${++lastDrill}`,
  });
  drill.start();
  while (drill.state.phase !== "done") await drill.approve(drill.state.card.map(({ host }) => host));
  return drill.state.finished;
}

function finish(part = {}) {
  const id = `c${++lastId}`;
  challenges.begin({ id, number: 1, supplier: SECOND_BACKUP });
  const entry = { id, number: 1, supplier: SECOND_BACKUP, note: "", date: "2026-12-25", ...NOTHING, ...part };
  challenges.finish(entry);
  return id;
}
const entries = () => challenges.state.entries;
const words = (finished) => explain(finished, doubtsAbout(entries(), finished.number));

test("a challenge that was cleared can't bring its note or its replies back", () => {
  const about = { number: 1, supplier: SECOND_BACKUP };
  const ended = (id) =>
    challenges.finish({ id, ...about, note: "private", date: "2026-12-25", ...NOTHING, replies: [REPLY] });
  challenges.begin({ id: "old", ...about });
  challenges.clear();
  assert.equal(ended("old"), false);
  assert.deepEqual([entries(), challenges.state.running, challenges.state.problem], [[], null, null]);
  // Nor can it end the one that came after it.
  challenges.begin({ id: "new", ...about });
  assert.equal(ended("old"), false);
  assert.equal(challenges.state.running.id, "new");
  assert.equal(ended("new"), true);
  assert.deepEqual(
    entries().map(({ id }) => id),
    ["new"],
  );
});

describe("T5.2 an open doubt stands under the headline, and only a click can close it", () => {
  test("open, settled, open again", async () => {
    const finished = await runDrill(SECOND_BACKUP);
    assert.equal(words(finished).headline, "Stays up if Cloud X fails, on Second's word");
    const id = finish({ replies: [REPLY] });
    assert.equal(words(finished).headline, "Stays up if Cloud X fails, on Second's word");
    assert.equal(words(finished).forYou, "Your needs aren't checked yet. 1 open doubt.");
    assert.ok(words(finished).askNext.some((line) => /writing/.test(line) && line.includes(REPLY.question)));

    challenges.close(id, "settled");
    assert.equal(words(finished).headline, "Stays up if Cloud X fails, on Second's word");
    assert.equal(words(finished).forYou, "You settled what our agents found.");
    challenges.reopen(id);
    assert.equal(words(finished).headline, "Stays up if Cloud X fails, on Second's word");
    assert.equal(words(finished).forYou, "Your needs aren't checked yet. 1 open doubt.");
  });

  test("ruled out: the label is No, with the reason, and what the drill found stays", async () => {
    const finished = await runDrill(SECOND_BACKUP);
    const id = finish({ replies: [REPLY] });
    challenges.close(id, "ruled out");
    assert.equal(words(finished).headline, "Stays up if Cloud X fails, on Second's word");
    assert.equal(words(finished).label, "No");
    assert.deepEqual(words(finished).causes, [
      { label: "No", text: `You ruled out Second over this: "${REPLY.question}"` },
    ]);
    assert.equal(words(finished).mark, "ruled_out");
    assert.equal(words(finished).verdict, "holds");
    assert.equal(words(finished).isRuledOut, true);
  });

  test("ruling out a backup that fails never says that it stays up", async () => {
    const finished = await runDrill(FIRST_BACKUP);
    const id = finish({ supplier: FIRST_BACKUP, replies: [{ ...REPLY, host: FIRST_BACKUP }] });
    challenges.close(id, "ruled out");
    assert.doesNotMatch(words(finished).headline, /stays up/);
    assert.ok(words(finished).causes.some(({ text }) => /ruled out First/.test(text)));
  });

  test("two challenges of one verdict are two doubts", async () => {
    const finished = await runDrill(SECOND_BACKUP);
    finish({ replies: [REPLY] });
    finish({ replies: [REPLY] });
    assert.equal(words(finished).headline, "Stays up if Cloud X fails, on Second's word");
    assert.equal(words(finished).forYou, "Your needs aren't checked yet. 2 open doubts.");
  });

  test("without a reply there is no doubt, but the question is still worth asking", async () => {
    const finished = await runDrill(SECOND_BACKUP);
    finish({ notAsked: [{ host: SECOND_BACKUP, question: "How much?", by: "visitor", why: "you chose not to" }] });
    assert.equal(words(finished).headline, "Stays up if Cloud X fails, on Second's word");
    assert.ok(words(finished).askNext.some((line) => line.includes("How much?")));
  });

  test("a doubt stays with the verdict it is about", async () => {
    const finished = await runDrill(SECOND_BACKUP);
    finish({ number: 7, replies: [REPLY] });
    assert.equal(words(finished).headline, "Stays up if Cloud X fails, on Second's word");
  });

  test("no other word closes a doubt", () => {
    const id = finish({ replies: [REPLY] });
    for (const status of ["open", "closed", "", undefined]) assert.throws(() => challenges.close(id, status));
    assert.equal(entries()[0].status, "open");
  });
});

describe("what is kept", () => {
  test("a challenge that asked nobody leaves its reason and no doubt", () => {
    finish({ stopped: "visitor" });
    assert.deepEqual(entries(), []);
    assert.equal(challenges.state.problem.stopped, "visitor");
    finish({ replies: [REPLY] });
    assert.equal(challenges.state.problem, null, "the next challenge clears it");
  });
  test("the newest six", () => {
    for (let i = 0; i < 8; i++) finish({ replies: [REPLY] });
    assert.deepEqual(
      entries().map(({ id }) => id),
      ["c8", "c7", "c6", "c5", "c4", "c3"],
    );
  });
  test("a note is cut to its limit and doesn't redraw the page", () => {
    challenges.setNote("x".repeat(500));
    assert.equal(challenges.state.note.length, 200);
    assert.equal(changes, 0);
  });
});

describe("T5.6 what a reload brings back is checked like any other input", () => {
  const storage = () => {
    const items = new Map();
    return {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => items.set(key, value),
      removeItem: (key) => items.delete(key),
    };
  };
  const trust = async (answer) => answer;
  /** Saves a good drill, lets the test spoil the stored text, and loads it again. */
  async function reload(spoil = () => {}, recheck = trust) {
    const [first, second] = [await runDrill(FIRST_BACKUP), await runDrill(SECOND_BACKUP)];
    finish({ replies: [REPLY] });
    const box = storage();
    save(box, {
      finished: { ...second, number: 2 },
      earlier: first,
      note: "60,000 an hour",
      known: {},
      alsoAsk: true,
      entries: entries(),
    });
    const stored = JSON.parse(box.getItem("fallback-drill"));
    const changed = spoil(stored) ?? stored;
    box.setItem("fallback-drill", typeof changed === "string" ? changed : JSON.stringify(changed));
    return load(box, recheck);
  }

  test("everything comes back, without a stored verdict", async () => {
    const back = await reload((stored) => assert.equal(JSON.stringify(stored).includes('"verdict"'), false));
    assert.equal(back.note, "60,000 an hour");
    assert.deepEqual(back.entries, entries());
    assert.equal(back.finished.number, 2);
    assert.equal(back.earlier.number, 1);
    assert.equal(back.finished.result, undefined);
  });

  test("the drill works out both verdicts again", async () => {
    const { finished, earlier } = await reload();
    const drill = new Drill({
      ask: async () => assert.fail("a reload must ask nobody"),
      setup: { failure: CLOUD_X.host, lasts_minutes: 240, accept_minutes: 60, main: MAIN, backup: FIRST_BACKUP },
      names: NAMES,
      today: () => "2026-12-25",
      newId: () => "d9",
    });
    drill.restore({ finished, earlier });
    assert.equal(drill.state.phase, "done");
    assert.equal(drill.state.finished.result.verdict, "holds");
    assert.equal(drill.state.earlier.result.verdict, "dont_count");
    assert.equal(drill.state.setup.backup, SECOND_BACKUP);
  });

  test("every company's answer is checked against the format again", async () => {
    const rechecked = [];
    const back = await reload(undefined, async (_answer, question, host) => {
      rechecked.push(host);
      assert.ok(question.drill);
      return { missing: "invalid" };
    });
    assert.ok(rechecked.length >= 6);
    assert.ok(Object.values(back.finished.answers).every(({ missing }) => missing === "invalid"));
  });

  const spoiled = {
    "text that isn't JSON": () => "{",
    null: () => "null",
    "another version": (all) => {
      all.version = 99;
    },
    "a made-up status": (all) => {
      all.entries[0].status = "approved";
    },
    "a note that is too long": (all) => {
      all.note = "x".repeat(201);
    },
    "a reply that isn't text": (all) => {
      all.entries[0].replies[0].reply = { html: "<img>" };
    },
    "a company that isn't a host": (all) => {
      all.entries[0].supplier = "javascript:alert(1)";
    },
    "a drill with no question": (all) => {
      delete all.finished.question;
    },
    "the same company twice": (all) => {
      all.finished.backup = all.finished.main;
    },
    "too many doubts": (all) => {
      all.entries = Array(21).fill(all.entries[0]);
    },
  };
  for (const [name, spoil] of Object.entries(spoiled)) {
    test(`${name}: the page starts afresh`, async () => assert.equal(await reload(spoil), null));
  }

  test("nothing finished, nothing kept", () => {
    const box = storage();
    box.setItem("fallback-drill", "old");
    save(box, { finished: null, earlier: null, note: "", entries: [] });
    assert.equal(box.getItem("fallback-drill"), null);
  });
  test("storage that is blocked or full doesn't break the page", async () => {
    const refuse = () => {
      throw new Error("QuotaExceededError");
    };
    const blocked = { getItem: refuse, setItem: refuse, removeItem: refuse };
    save(blocked, { finished: await runDrill(FIRST_BACKUP), earlier: null, note: "", entries: [] });
    assert.equal(await load(blocked, trust), null);
  });
});

test("whom a challenge can ask: the one the verdict turns on comes first", async () => {
  const holds = await runDrill(SECOND_BACKUP);
  assert.deepEqual(suppliersToChallenge({ ...holds, networks: {} }), [], "nobody has an assistant");
  const networks = { [MAIN]: { name: "main" }, [SECOND_BACKUP]: { name: "second" } };
  assert.deepEqual(suppliersToChallenge({ ...holds, networks }), [SECOND_BACKUP, MAIN]);
  const notNeeded = { ...holds, networks, result: { ...holds.result, verdict: "not_needed" } };
  assert.deepEqual(suppliersToChallenge(notNeeded), [MAIN, SECOND_BACKUP]);
});

test("T5.4 every reason to stop has a sentence, and a way on when there is one", () => {
  const help = (stopped, error = null) => {
    const { text, help: way } = whyItStopped({ stopped, error });
    assert.ok(text.length > 20 && !/undefined|null|\[object/.test(text), `${stopped}: ${text}`);
    return way;
  };
  const { text } = whyItStopped({ stopped: "allowance", error: null });
  assert.equal(text, "The free AI is used up for everyone right now.", "nobody knows when it is back");
  for (const stopped of ["visitor", "allowance", "model", "unreachable"]) {
    assert.equal(help(stopped), "free model", stopped);
  }
  for (const status of [401, 403, 429]) assert.equal(help("error", { status, message: "x" }), "own key", status);
  assert.equal(help("error", { message: "Something odd" }), "free model");
  for (const stopped of ["user", "calls", "time"]) assert.equal(help(stopped), "", stopped);
  assert.deepEqual(whyItStopped({ stopped: null, error: null }), { text: "", help: "" });
});
