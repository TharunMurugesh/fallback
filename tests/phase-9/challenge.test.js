// Step C of phase 9 on the page: every need is asked about and ends with a true status, the second question
// goes to the right company, and the finding is where the visitor looks first.

import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { NAMES } from "../../scripts/hosts.js";
import { scriptedModel } from "../../scripts/scripted-model.js";
import { challenge, fileAt, headline, labelOn, newest, openPage, runSecondBackup } from "../support/page.js";
import { editJson, fromTheKit, launchBrowser, startSites } from "../support/sites.js";

const NOTE = "We send 25,000 codes an hour, mostly on Saturday night";
const NEEDS = ["We send 25,000 codes an hour", "mostly on Saturday night"];

let browser;
let sites;
let page;
let changeReply; // Lets one test make the scripted model misbehave.
const model = scriptedModel({ change: (...args) => changeReply(...args) });

/** A company that the backup also needs, listed before its telecom. */
const checksFacts = (host) => ({
  service: "Fraud checks",
  plan: "All",
  hosting: "own",
  basis: { type: "statement" },
  reviewed_on: "2026-11-01",
  answers: { [host("cloud-x")]: { answer: "works" }, "cloud-x.example": { answer: "works" } },
  agent_facts: ["We check 5,000 codes an hour for any customer."],
});

before(async () => {
  [sites, browser] = await Promise.all([
    startSites({ ai: model, unitsPerVisitor: 100_000, copies: { checks: fromTheKit("Quick Checks", checksFacts) } }),
    launchBrowser(),
  ]);
});
after(async () => {
  await browser?.close();
  await sites?.close();
});
beforeEach(async (t) => {
  changeReply = (reply) => reply;
  page = await openPage(browser, sites.url("fallback"));
  t.after?.(() => page.context().close());
});

const offers = (input, tool) => (input.tools ?? []).some((entry) => entry.function.name === tool);
const isChallenger = (input) => offers(input, "supplier");
const hasResult = (input, tool) => input.messages.some((message) => message.role === "tool" && message.name === tool);
const statuses = (entry) => entry.needs.map(({ status }) => status);

async function runWithNote(note = NOTE, on = sites) {
  await runSecondBackup(page, on);
  await page.fill("#note", note);
}

/** The challenger calls `tool` its own way, once. */
function insteadOf(tool, args) {
  changeReply = (normal, input) => {
    const [call] = normal.tools ?? [];
    return isChallenger(input) && call?.[0] === tool ? { tools: [[tool, args(call[1])]] } : normal;
  };
}

describe("T9.13 the needs are shown before anyone is asked", () => {
  test("also the one that the model leaves out", async () => {
    insteadOf("website_split_note", () => ({ needs: [NEEDS[0]] }));
    await runWithNote();
    const from = sites.requests.length;
    await page.click("#start-challenge");
    await page.locator("#challenge-card").waitFor();
    assert.deepEqual(await page.locator(".running .need .tm-lead").allTextContents(), NEEDS);
    assert.deepEqual(await page.locator(".running .need .tm-tag").allTextContents(), ["Not asked", "Not asked"]);
    const question = await page.textContent("#ask-question");
    for (const need of NEEDS) assert.ok(question.includes(need), need);
    const asked = new Set(sites.requests.slice(from).map(({ host }) => host.split(".")[0]));
    assert.deepEqual([...asked], ["proxy"]);
  });

  test("one that the model takes out of the question is 'not asked', whatever it reports", async () => {
    insteadOf("supplier", () => ({ request: "Can you do this? We send 25,000 codes an hour" }));
    await runWithNote();
    const { outcome } = await challenge(page, [true, true]);
    assert.equal(statuses(outcome)[1], "not asked");
    assert.match(await page.textContent("#causes"), /Unknown "mostly on Saturday night": Nobody was asked about this/);
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
  });
});

describe("T9.14 the second question goes to the company that the reply depends on", () => {
  /** The backup needs Quick Checks first and its telecom last. */
  const listed = (change) => ({
    "backup-two": (folder, host) =>
      editJson(join(folder, "facts.json"), (facts) => {
        const checks = { for: "fraud checks", any_of: [{ host: host("checks"), name: "Quick Checks" }] };
        return change({ ...facts, needs: [checks, ...facts.needs] }, host);
      }),
  });

  test("also when it is the last on the list", async () => {
    const own = await startSites({
      ...{ ai: model, unitsPerVisitor: 100_000 },
      copies: { checks: fromTheKit("Quick Checks", checksFacts) },
      changes: listed((facts) => facts),
    });
    try {
      await page.goto(own.url("fallback"));
      await runWithNote(NOTE, own);
      const { cards, outcome } = await challenge(page, [true, true]);
      assert.equal(cards[1].host, own.host("telecom-u"));
      assert.ok(outcome.needs.every(({ by }) => by === own.host("telecom-u")));
    } finally {
      await own.close();
    }
  });

  test("a challenger that reports a condition without asking about it is sent back, once", async () => {
    const quote = "We can add more within the hour, if our telecom has room.";
    const findings = [1, 2].map((need) => ({ need, status: "depends", quote }));
    const sentBack = [];
    let isStubborn = false;
    changeReply = (normal, input) => {
      if (!isChallenger(input) || !hasResult(input, "supplier")) return normal;
      const last = input.messages.at(-1);
      if (last.name === "website_report_findings" && /still depends on something/.test(last.content)) {
        sentBack.push(last.content);
        return isStubborn ? { tools: [["website_report_findings", { findings }]] } : normal;
      }
      if (isStubborn && hasResult(input, "website_report_findings")) return { text: "It depends." };
      const isDone = hasResult(input, "website_report_findings") || hasResult(input, "website_follow_up");
      return isDone ? normal : { tools: [["website_report_findings", { findings }]] };
    };
    await runWithNote();
    const { cards } = await challenge(page, [true, true]);
    assert.equal(cards[1].host, sites.host("telecom-u"));
    assert.equal(sentBack.length, 1);
    assert.ok(sentBack[0].includes(`${NAMES["telecom-u"]} (`), "it says which company does which job");

    isStubborn = true;
    const { outcome } = await challenge(page, [true]);
    assert.equal(sentBack.length, 2);
    assert.equal(outcome.replies.length, 1);
    assert.equal(outcome.needs[0].status, "depends");
  });

  test("when that one can't be asked, the page names it and asks nobody else", async () => {
    const silent = (facts, host) => {
      facts.needs[1].any_of = [{ host: host("silent"), name: "Silent Telecom" }];
      return facts;
    };
    const own = await startSites({
      ...{ ai: model, unitsPerVisitor: 100_000 },
      copies: { checks: fromTheKit("Quick Checks", checksFacts) },
      handlers: { silent: (_, response) => response.writeHead(404).end() },
      changes: listed(silent),
    });
    try {
      await page.goto(own.url("fallback"));
      await runWithNote(NOTE, own);
      const { outcome } = await challenge(page, [true]);
      assert.deepEqual(statuses(outcome), ["depends", "depends"]);
      assert.match(await page.locator(".doubt .need-list").textContent(), /Only Silent Telecom can settle this/);
      assert.ok((await page.locator("#verdict").textContent()).includes("Ask Silent Telecom yourself"));
    } finally {
      await own.close();
    }
  });
});

test("T9.76 when a company replied and our agents misquoted it, the page says so and points at the reply", async () => {
  changeReply = (normal, input) => {
    const [call] = normal.tools ?? [];
    if (!isChallenger(input) || call?.[0] !== "website_report_findings" || !hasResult(input, "website_follow_up"))
      return normal;
    const findings = call[1].findings.map((one) =>
      one.need === 1 ? { ...one, status: "yes", quote: "Always." } : one,
    );
    return { tools: [[call[0], { findings }]] };
  };
  await runWithNote();
  const { outcome } = await challenge(page, [true, true]);
  const { status, by, quote, isMisquoted } = outcome.needs[0];
  assert.deepEqual([status, by, quote, isMisquoted], ["depends", sites.host("telecom-u"), "", true]);
  const telecom = NAMES["telecom-u"];
  const said = `${telecom} replied, but our agents didn't quote it correctly. Read its reply.`;
  const check = async () => {
    const need = await page.locator(".doubt .need").first().textContent();
    assert.ok(need.includes(said), need);
    const cause = await page.locator("#causes li", { hasText: NEEDS[0] }).textContent();
    assert.ok(cause.startsWith("Unknown") && cause.includes(said), cause);
    const verdict = await page.locator("#verdict").textContent();
    assert.ok(verdict.includes(`Read what ${telecom} said about "${NEEDS[0]}"`), verdict);
    assert.ok(!verdict.includes(`Only ${telecom} can settle this`), verdict);
  };
  await check();
  await page.reload();
  await page.locator("#verdict").waitFor();
  await check();
});

test("T9.67 when nobody says that two amounts are separate, the page shows both and whom to ask", async () => {
  changeReply = (normal, input) =>
    input.tools ? normal : { text: normal.text.replace(/The 10,000 [^.]*set aside[^.]*\./, "") };
  await runWithNote();
  const { cards, outcome } = await challenge(page, [true, true]);
  assert.match(cards[0].question, /already set aside for you/);
  assert.doesNotMatch(outcome.replies[0].reply, /set aside/);
  assert.deepEqual([outcome.needs[0].status, outcome.needs[0].by], ["depends", sites.host("backup-two")]);
  const reason = /their 10,000 is separate from the 20,000.*Ask whether it is already set aside/;
  assert.match(await page.locator(".doubt .need").first().textContent(), reason);
  assert.match(
    await page.locator("#causes li", { hasText: "separate" }).textContent(),
    new RegExp(`^Unknown .*${NAMES["backup-two"]}`),
  );
});

test("T9.16 the label and what isn't covered stand under the headline on a small phone, and the tick is gone", async () => {
  await page.setViewportSize({ width: 360, height: 740 });
  await runWithNote();
  const mark = () => page.locator("#verdict .shape use").getAttribute("href");
  assert.equal(await mark(), "#shape-holds");
  await challenge(page, [true, true]);
  assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
  assert.equal(await labelOn(page), "No");
  assert.equal(await mark(), "#shape-dont_count");

  // 10,000 set aside and 20,000 more is enough, so the model's "no" on the amount doesn't stand (T9.86).
  const causes = await page.locator("#causes li").allTextContents();
  assert.match(causes[0], new RegExp(`${NAMES["telecom-u"]} says no. ".*closed at night`));
  assert.match(causes[1], /^Unknown "We send 25,000 codes an hour": .*20,000 texts an hour/);
  await page.locator("#verdict").evaluate((element) => element.scrollIntoView({ block: "start", behavior: "instant" }));
  const [need, panel] = await Promise.all(
    ["#causes li:last-child", "#panel"].map((part) =>
      page.locator(part).evaluate((element) => element.getBoundingClientRect().bottom),
    ),
  );
  assert.ok(need <= Math.min(panel, 740), `the last need ends at ${need}, and the screen at ${panel}`);

  await page.locator(".doubt").getByRole("button", { name: "It's settled" }).click();
  assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
  assert.equal(await labelOn(page), null);
  assert.equal(await mark(), "#shape-holds", "the user has settled it, so the tick is back");
});

describe("T9.17 stopped after any step, every need has a true status", () => {
  const TELECOM = "telecom-u";
  // The step that never ends, and what is true by then.
  const steps = {
    "the backup is thinking": { hangs: (input) => !input.tools, statuses: ["no reply", "no reply"], cards: 1 },
    "the backup has replied": {
      hangs: (input) => isChallenger(input) && hasResult(input, "supplier"),
      ...{ statuses: ["not worked out", "not worked out"], cards: 1 },
    },
    "the company behind is named": {
      hangs: (input) => isChallenger(input) && hasResult(input, "website_follow_up"),
      ...{ statuses: ["depends", "depends"], cards: 1, by: TELECOM },
    },
    "the company behind has replied": {
      hangs: (input) => isChallenger(input) && hasResult(input, "company_behind"),
      ...{ statuses: ["not worked out", "not worked out"], cards: 2, by: TELECOM },
    },
  };
  test("once the findings are in, a model that goes silent can't stop it from ending", async () => {
    changeReply = (normal, input) =>
      isChallenger(input) && hasResult(input, "website_report_findings") ? new Promise(() => {}) : normal;
    await runWithNote();
    await challenge(page, [true, true]);
    const entry = await newest(page);
    assert.deepEqual([statuses(entry), entry.stopped], [["depends", "no"], null]);
  });
  for (const [when, { hangs, statuses: expected, cards, by }] of Object.entries(steps)) {
    test(when, async () => {
      const isHanging = new Promise((resolve) => {
        changeReply = (normal, input) => {
          if (!hangs(input)) return normal;
          resolve(undefined);
          return new Promise(() => {});
        };
      });
      await runWithNote();
      await page.click("#start-challenge");
      for (let card = 0; card < cards; card++) {
        await page.click("#ask-yes");
        if (card + 1 < cards) await page.locator("#ask-title", { hasText: NAMES[TELECOM] }).waitFor();
      }
      await isHanging;
      await page.click("#stop-challenge");
      await page.locator("#challenge-form").waitFor();
      const entry = await newest(page);
      assert.deepEqual(statuses(entry), expected);
      if (by) assert.ok(entry.needs.every((need) => need.by === sites.host(by)));
      assert.equal(await page.locator(".doubt .need").count(), 2);
    });
  }
});

describe("T9.36 a fact that a company gives only when asked", () => {
  const FACT = "a new one waits about two hours";

  test("isn't on its page or in its facts, and its page says that there is more to ask", async () => {
    const [facts, words] = await Promise.all(
      ["facts.json", ""].map(async (file) => fileAt(page, `${sites.url("backup-two")}/${file}`)),
    );
    for (const text of [facts, words]) assert.ok(!text.includes(FACT) && !text.includes("on_request"));
    assert.ok(words.includes("Not all our terms are on this page."));
    const others = await fileAt(page, `${sites.url("backup-one")}/`);
    assert.ok(!others.includes("Not all our terms"), "only a company that has such facts says so");
  });

  test("reaches a challenge, settles the need under the headline, and asks nobody else", async () => {
    await runSecondBackup(page, sites);
    await page.getByRole("button", { name: "We must be switched on within an hour" }).click();
    const { cards, outcome } = await challenge(page, [true]);
    assert.equal(cards.length, 1, "the telecom can't shorten the backup's own wait");
    assert.ok(outcome.replies[0].reply.includes(FACT));
    assert.deepEqual(statuses(outcome), ["no"]);
    assert.equal(await headline(page), "Stays up if Cloud X fails, on Quillping's word");
    assert.ok((await page.textContent("#verdict")).includes(FACT));
  });
});

describe("T9.74 'Clear everything' ends the challenge that is running", () => {
  /** A drill and a challenge work as on a new page, and nothing of the old one is left. */
  async function assertFreshStart() {
    await page.locator("#run:enabled").waitFor();
    await runSecondBackup(page, sites);
    assert.equal(await page.inputValue("#note"), "");
    assert.equal(await page.locator(".doubt").count(), 0);
    await page.fill("#note", "We send 5,000 codes an hour");
    await challenge(page, [true]);
    const { entries } = await page.evaluate(() => JSON.parse(sessionStorage.getItem("fallback-drill")));
    assert.deepEqual(
      entries.map(({ note }) => note),
      ["We send 5,000 codes an hour"],
    );
  }
  async function clear() {
    if (!(await page.locator("#start-again").isVisible())) await page.click("#change");
    await page.click("#start-again");
  }

  test("while a question waits for the visitor", async () => {
    await runWithNote();
    await page.click("#start-challenge");
    await page.locator("#challenge-card").waitFor();
    await clear();
    assert.equal(await page.locator("#challenge-card").count(), 0);
    await assertFreshStart();
  });
  test("while a company is still answering", async () => {
    let isAsked = () => {};
    const asked = new Promise((resolve) => {
      isAsked = () => resolve(undefined);
    });
    changeReply = (normal, input) => {
      if (input.tools) return normal;
      isAsked();
      return new Promise((resolve) => setTimeout(() => resolve(normal), 1500));
    };
    await runWithNote();
    await page.click("#start-challenge");
    await page.click("#ask-yes");
    await asked;
    await clear();
    changeReply = (reply) => reply;
    await assertFreshStart();
  });
});

test("T9.79 what was found isn't said a third time, and the full replies are one click away", async () => {
  await runWithNote();
  await challenge(page, [true, true]);
  const end = await page.locator(".doubt .comes-to .words").textContent();
  assert.match(end, /^Of \d needs, /);
  for (const need of NEEDS) assert.ok(!end.includes(need), end);
  const replies = page.locator(".doubt .full-replies");
  assert.equal(await replies.locator(".reply").first().isVisible(), false);
  await replies.locator("summary").click();
  assert.equal(await replies.locator(".reply").first().isVisible(), true);
  await page.click(".doubt .closing button");
  assert.equal(await replies.locator(".reply").first().isVisible(), true, "it closed by itself");
});

test("T9.18 each reply says that an AI model wrote it, with its facts, and the card says who pays", async () => {
  await runWithNote();
  await page.click("#start-challenge");
  assert.match(await page.textContent("#who-pays"), /this site's free AI allowance/);
  await page.click("#stop-challenge");
  await page.locator("#start-challenge:enabled").waitFor();
  await challenge(page, [true, true]);
  await page.click(".doubt .full-replies summary");
  const replies = page.locator(".doubt .reply");
  assert.equal(await replies.count(), 2);
  for (const [index, site] of ["backup-two", "telecom-u"].entries()) {
    assert.match(
      await replies.nth(index).textContent(),
      /Written by an AI model, not by a person there.*published facts/,
    );
    const link = await replies.nth(index).getByRole("link").getAttribute("href");
    assert.equal(link, `${sites.url(site)}/facts.json`);
    const { agent_facts } = JSON.parse(await fileAt(page, link));
    assert.ok(agent_facts.length > 0);
  }
});
