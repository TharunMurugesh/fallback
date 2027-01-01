import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { COMPANIES, fillHosts, liveHosts, localHosts, NAMES } from "../../scripts/hosts.js";
import { checkLiveFacts, NOTE_TO_RECORD, runChallenge } from "../../scripts/live.js";
import { checkedRecording, recordingFrom } from "../../scripts/recording.js";
import { challenge, headline, openPage, runDrill } from "../support/page.js";
import { editJson, launchBrowser, startSites } from "../support/sites.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
let browser;
let sites;
let hosts;
let kept;

before(async () => {
  [sites, browser] = await Promise.all([startSites({ unitsPerVisitor: 100_000 }), launchBrowser()]);
  hosts = localHosts(sites.port);
  ({ kept } = await runChallenge(browser, { url: sites.url("fallback"), hosts, note: NOTE_TO_RECORD }));
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

describe("what may be the recording", () => {
  test("a whole challenge, with a checksum of both companies' facts", () => {
    const recording = recordingFrom(kept, hosts, ROOT);
    assert.deepEqual(Object.keys(recording.facts), ["backup-two", "telecom-u"]);
    assert.deepEqual(recording.challenge, kept.entries[0]);
    assert.equal(recording.drill.result, undefined, "the page works out the verdict itself");
  });

  const halves = {
    "nobody was asked": (all) => {
      all.entries = [];
    },
    "another drill": (all) => {
      all.entries[0].number++;
    },
    "it was stopped": (all) => {
      all.entries[0].stopped = "time";
    },
    "two companies": (all) => all.entries[0].replies.pop(),
    "didn't reply": (all) => {
      all.entries[0].replies[1].reply = null;
    },
    "didn't finish reading": (all) => {
      all.entries[0].needs[0].status = "not worked out";
    },
    "misquoted a company": (all) => {
      Object.assign(all.entries[0].needs[0], { status: "depends", quote: "", isMisquoted: true });
    },
  };
  for (const [why, spoil] of Object.entries(halves)) {
    test(`not when ${why}`, () => {
      const copy = structuredClone(kept);
      spoil(copy);
      assert.throws(() => recordingFrom(copy, hosts, ROOT), new RegExp(`can't be the recording: .*${why}`));
    });
  }
});

describe("the build", () => {
  function copyOfRepo(t) {
    const root = mkdtempSync(join(tmpdir(), "recording-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    for (const site of COMPANIES) cpSync(join(ROOT, "sites", site), join(root, "sites", site), { recursive: true });
    const path = join(root, "challenge.json");
    writeFileSync(path, JSON.stringify(recordingFrom(kept, hosts, root)));
    return { root, path, facts: (site) => join(root, "sites", site, "facts.json") };
  }

  test("publishes it, without the checksums", (t) => {
    const { root, path } = copyOfRepo(t);
    assert.deepEqual(Object.keys(checkedRecording(path, root)), ["drill", "challenge"]);
  });
  for (const site of ["backup-two", "telecom-u"]) {
    test(`stops when ${site}'s facts have changed since`, (t) => {
      const { root, path, facts } = copyOfRepo(t);
      editJson(facts(site), (all) => ({ ...all, agent_facts: ["We can now send a million codes an hour."] }));
      assert.throws(() => checkedRecording(path, root), new RegExp(`${site}'s facts have changed.*npm run record`));
    });
  }
  test("goes on when a fact was only added, because every recorded answer is still true", (t) => {
    const { root, path, facts } = copyOfRepo(t);
    editJson(facts("backup-two"), (all) => ({ ...all, agent_facts: [...all.agent_facts, "We also speak Tamil."] }));
    assert.ok(checkedRecording(path, root));
    editJson(facts("backup-two"), (all) => ({ ...all, agent_facts: all.agent_facts.toReversed() }));
    assert.throws(() => checkedRecording(path, root), /facts have changed/);
  });
  test("goes on when a fact given on request was added, and stops when a published one changed too", (t) => {
    const { root, path, facts } = copyOfRepo(t);
    editJson(facts("telecom-u"), (all) => ({ ...all, on_request: ["We speak Tamil."] }));
    assert.ok(checkedRecording(path, root));
    editJson(facts("telecom-u"), (all) => ({ ...all, agent_facts: all.agent_facts.slice(1) }));
    assert.throws(() => checkedRecording(path, root), /facts have changed/);
  });
  test("the live facts are compared with what a company publishes, not with what it gives on request", async (t) => {
    const hosts = liveHosts();
    const ours = JSON.parse(fillHosts(readFileSync(join(ROOT, "sites/backup-two/facts.json"), "utf8"), hosts));
    assert.ok(ours.on_request.length > 0);
    const { on_request, ...published } = ours;
    const answer = t.mock.method(globalThis, "fetch", async () => Response.json(published));
    await checkLiveFacts(hosts, ["backup-two"]);
    answer.mock.mockImplementation(async () => Response.json({ ...published, agent_facts: [] }));
    await assert.rejects(checkLiveFacts(hosts, ["backup-two"]), /Deploy first/);
  });
  test("goes on when only another company changed", (t) => {
    const { root, path, facts } = copyOfRepo(t);
    editJson(facts("telecom-t"), (all) => ({ ...all, agent_facts: ["Something new."] }));
    assert.ok(checkedRecording(path, root));
  });
  test("goes on without one", () => assert.equal(checkedRecording(join(ROOT, "nothing.json"), ROOT), null));
  const ours = join(ROOT, "recordings/challenge.json");
  const todo = existsSync(ours) ? false : "None yet. Record one on the live site: npm run record";
  test("the one in this repo is still true", { todo }, () => assert.ok(checkedRecording(ours, ROOT)));
});

describe("on the page", () => {
  async function openWith(t, recording, options = {}) {
    const page = await openPage(browser, sites.url("fallback"), options, (blank) =>
      blank.route("**/recording.json", (route) => route.fulfill({ json: recording })),
    );
    t.after(() => page.context().close());
    await page.locator("#run:enabled").waitFor();
    return page;
  }
  const recording = () => {
    const { drill, challenge: recorded } = recordingFrom(kept, hosts, ROOT);
    return { drill, challenge: recorded };
  };
  const visible = (page) => page.locator("#recording .step:visible");

  test("it plays with no key and no model call, one step at a time, and is labelled", async (t) => {
    const page = await openWith(t, recording());
    await runDrill(page);
    const from = sites.requests.length;
    await page.click("#play-recording");
    const dialog = page.locator("#recording");
    const note = dialog.locator("#recording-note");
    assert.match(await note.textContent(), /^\* Recorded on /);
    assert.ok((await note.textContent()).includes(kept.entries[0].date));
    assert.ok(
      await note.evaluate((element) => {
        const [part, whole] = [element, element.closest("dialog")].map((one) => one.getBoundingClientRect());
        return part.height > 0 && part.top >= whole.top && part.bottom <= whole.bottom;
      }),
      "the note is off the screen",
    );
    assert.match(await dialog.textContent(), /This is about that drill, not the one on your page/);
    assert.ok(
      (await dialog.locator(".facts").textContent()).includes("Stays up if Cloud X fails, on Quillping's word"),
      "its own drill's verdict",
    );

    assert.equal(await visible(page).count(), 1);
    await page.click("#next-step");
    assert.equal(await visible(page).count(), 2);
    await page.click("#all-steps");
    const said = await visible(page).allTextContents();
    for (const { question, reply } of kept.entries[0].replies) {
      assert.ok(said.some((step) => step.endsWith(question)));
      assert.ok(said.some((step) => step.endsWith(reply)));
    }
    assert.ok(said.some((step) => step.startsWith(`${NAMES["telecom-u"]}'s assistant`)));

    await page.click("#close-recording");
    await dialog.waitFor({ state: "detached" });
    assert.equal(await headline(page), "Don't count on it if Cloud X fails", "the visitor's own verdict");
    assert.equal(await page.locator(".doubt").count(), 0);
    assert.deepEqual(sites.requests.slice(from), []);
  });

  test("on a phone, its note and its buttons are in view at every step", async (t) => {
    const page = await openWith(t, recording(), { viewport: { width: 360, height: 740 } });
    await runDrill(page);
    await page.click("#play-recording");
    const next = page.locator("#next-step");
    while (await next.isVisible()) {
      for (const part of ["#recording-note", "#next-step", "#close-recording"]) {
        const box = await page.locator(part).boundingBox();
        assert.ok(box.y >= 0 && box.y + box.height <= 740, `${part} is at ${box.y}`);
      }
      const step = await visible(page).last().boundingBox();
      const buttons = await next.boundingBox();
      assert.ok(step.y < buttons.y, "the newest step is under the buttons");
      await next.click();
    }
  });

  test("it is offered when the free model has nothing left", async (t) => {
    const page = await openWith(t, recording());
    await page.route("**/v1/challenge", (route) =>
      route.fulfill({ json: { ticket: null }, headers: { "access-control-allow-origin": "*" } }),
    );
    await runDrill(page);
    await page.locator("#start-challenge:enabled").click();
    await page.locator("#challenge-problem").getByRole("button", { name: "play a recorded challenge" }).click();
    await page.locator("#recording").waitFor();
  });

  test("a site without one doesn't offer it", async (t) => {
    const page = await openWith(t, null);
    await runDrill(page);
    await page.locator("#start-challenge:enabled").waitFor();
    assert.equal(await page.locator("#play-recording").isVisible(), false);
    await challenge(page, [true]);
  });
});
