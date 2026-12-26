# Fallback: implementation plan

Version 1.1, 2026-12-23. It turns the [order of building](architecture.md#13-order-of-building) into phases, each with its tasks, its tests and a gate. The [requirements](requirements.md) say what must be true. This document says when it is built and how we know it works.

## How to use it

- **A phase is finished when its gate passes,** not when its code is written. Run `npm run gate -- 2` for Phase 2.
- **Each test has an ID** such as T4.3, and names the requirements it proves.
  - **auto:** a test in `tests/phase-N/` whose name starts with the ID. A test that isn't written yet is there as a to-do, so the gate fails until it exists.
  - **manual:** a person does it and adds a row to the [test results](test-results.md). The gate reads that file.
- **Write the test before the code** when the behaviour is known. Move each to-do from `planned.test.js` into a real test file as you go.
- **Every Must belongs to at least one test here.** `npm test` fails if one is missing.
- **When a date slips,** use the cuts in [section 13 of the requirements](requirements.md#13-order-of-work), in that order. Don't start the next phase's optional work.

| Phase | By | What runs at the end | Status |
|---|---|---|---|
| [0. Set-up](#phase-0-set-up) | 24 Dec | Six empty sites online, checks on every push | **Done, 25 Dec** |
| [1. Exact answers](#phase-1-exact-answers-between-sites) | 25 Dec | A bare page gets answers from three live companies | **Done, 25 Dec** |
| [2. Verdict rules](#phase-2-verdict-rules) | 26 Dec | Verdicts are right in Node | **Done, 23 Dec** |
| [3. Live challenge trial](#phase-3-live-challenge-trial) | 27 Dec | Two companies' agents answer, on the free model | **Done, 25 Dec.** Gemma asks both companies. GLM, the stand-in, asks only the first |
| [4. The page](#phase-4-the-page) | 31 Dec | The demo works without a key | Built and live, 25 Dec. T4.9 and T4.10 need a person |
| [5. Challenge in the page](#phase-5-challenge-in-the-page) | 2 Jan | The whole demo works | Built and live, 25 Dec. T5.10 needs a person |
| [6. Open to others](#phase-6-open-to-others) | 5 Jan | Outside suppliers and the user's own readings work | Built and live, 25 Dec. The optional features (task 5) are built and tested, 26 Dec. T6.6 needs a person |
| [7. Quality](#phase-7-quality) | 8 Jan | Everything passes on the live sites | T7.1 to T7.4 and T7.6 pass, 25 Dec, and the sites are live. T7.5, T7.7, T7.8 and T7.9 need a person |
| [8. Submission](#phase-8-submission) | 10 Jan | Submitted by 11 Jan, 12:00 IST | Not started |

**What depends on what.** Phases 1 and 2 don't need each other. Phase 3 needs Phase 1. Phase 4 needs 1 and 2. Phase 5 needs 3 and 4. So if the accounts are late, work on Phase 4 against the local server.

## Phase 0: set-up

**Goal:** remove every "waiting for an account" problem before building starts.

**Tasks**
1. Create the free Cloudflare account and an API token limited to what we deploy. Create a free OpenRouter account, with no billing.
2. Choose names for the five companies. Search the web for each one before the first deploy, because hosts are hard to change later. The companies are made up and labelled so, so no trademark register search is needed.
3. Put six empty sites online, each on its own `pages.dev` host.
4. Add the tools from [section 3 of the specification](specification.md#3-technology-stack) with exact versions: TypeScript, Biome, Playwright and Wrangler.
5. Copy the challenge runtime and the schema checker into `vendor/`, with their licences and recorded checksums.
6. Add the Apache-2.0 licence, `NOTICE`, and a GitHub Actions workflow that runs `npm test` on every push.

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T0.1 | auto | Every file in `vendor/` matches its recorded checksum | CR-01 |
| T0.2 | auto | The workflow runs the tests, known answers and file checks on every push | QR-41 |
| T0.3 | manual | Six sites open over `https`, each on its own host | FR-11 |
| T0.4 | manual | A web search finds no company in the same business with any of the five names | CR-07 |

**Gate:** T0.1 to T0.4 pass, and one push shows a green run on GitHub.

## Phase 1: exact answers between sites

**Goal:** prove that one site can get an exact answer from another, with no model. Everything else rests on this.

**Tasks**
1. Move the sample facts from `cases/sample-world.js` to `sites/<name>/facts.json`, with `{{names}}` for hosts.
2. Write the answer format's schema and one example of each kind of answer.
3. Write the local server and the build, which fills in the hosts. Allow `.localhost` hosts in `companyId` for local builds only.
4. Connect `kit/answer-drill.js` to the runtime's bridge.
5. Write `ask.js`: one host, one 20-second limit, one named reason for every failure.

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T1.1 | auto | Each of the five companies answers the same question from its own origin and its own files | FR-10, FR-11 |
| T1.2 | auto | Each kind of answer fits the published schema, and says what it covers, what it is based on, its date and where it runs | FR-14, FR-15, FR-50 |
| T1.3 | auto | A site that hangs becomes "no answer" after 20 seconds. One without the format is told apart from one that is down | FR-16, FR-53 |
| T1.4 | auto | A host that wasn't approved is refused. A redirected manifest, or one that points to another host, is never used | FR-12, QR-32 |
| T1.5 | auto | An answer that is over 8 KB, malformed or for another question is rejected with the reason | QR-31 |
| T1.6 | auto | The build fills in every host, fails if one is left, and accepts `.localhost` only in a local build | FR-11 |
| T1.7 | manual | A bare page gets exact answers from three live hosts, in Chrome and in Firefox | FR-11, QR-24 |

**Gate:** T1.1 to T1.7 pass. **If T1.7 fails,** read each supplier's answers from a public file instead of the bridge.

## Phase 2: verdict rules

**Goal:** the verdict is right before any page shows it. This phase is pure code, so it is the cheapest place to find a wrong rule.

**Done on 23 December**
- `sites/fallback/core/`: company IDs, answer checks, who to ask, and the verdict with its reasons.
- `cases/`: the known-answer set, the sample world, the random worlds and the simulator.
- What-ifs (FR-31) and plans (FR-08) are optional, so they aren't in the code. What-ifs still have a known fault to fix first.

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T2.1 | auto | Each drill in the known-answer set gets its known verdict | QR-01, FR-20 |
| T2.2 | auto | The set has at least 50 cases and covers every row, rule and area that is built | QR-01 |
| T2.3 | auto | A drill with a missing or invalid set-up is refused | FR-20 |
| T2.4 | auto | The sample companies give the table in the architecture, and the ready-made drill names Telecom T and 4 h 10 min | FR-24, FR-27 |
| T2.5 | auto | Suppliers are asked first, then the companies they need: once each, six at most | FR-17 |
| T2.6 | auto | Companies that only vouch for each other never earn a "holds" | QR-01 |
| T2.7 | auto | In 100,000 random drills with true answers, no verdict is wrong, order never matters, and asking less never earns good news | QR-01, FR-21 |
| T2.8 | auto | When the companies named in "holds if" stay up, that result is right | FR-29 |
| T2.9 | auto | Addresses that aren't public hosts are rejected, and like names are recognised | QR-31 |
| T2.10 | auto | The core uses no clock, network, page, model or chance | FR-21 |
| T2.11 | auto | The kit turns facts into answers, and never turns "nothing on file" into "works" | FR-14 |
| T2.12 | auto | The table of useful drills in the requirements still comes out the same | QR-01 |

**Gate:** passed.

## Phase 3: live challenge trial

**Goal:** answer the riskiest question early: can the free model hold a two-company challenge? Build it on a bare page, with no design.

**Tasks**
1. Write the model proxy as a Cloudflare Worker, with its limits, and point the manifests at it.
2. Write the two agents and the company agents' facts.
3. Write the guard around `fetch`, and replace the runtime's three prompts.
4. Run the trial on live sites. Record the model, time, model calls and units for each run.

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T3.1 | auto | The proxy refuses other origins, other models and large requests, and never forwards a visitor's key | FR-67, QR-30 |
| T3.2 | auto | The proxy counts calls for each visitor, says if 16 are left, marks its "used up" reply, and tries the second model once if the first fails | FR-67 |
| T3.3 | auto | The guard blocks a host that wasn't approved, and stops at 16 model calls or 90 seconds | QR-32 |
| T3.4 | auto | With a scripted model, the challenger asks the backup, then its telecom, each after its own card | FR-61, CR-02 |
| T3.5 | manual | Five live runs each on Gemma and GLM. A model passes if at least four finish and ask about the right gap | FR-61, FR-67 |
| T3.6 | manual | One challenge uses under 330 of the 10,000 free units a day | FR-67 |
| T3.7 | manual | The challenge's checker passes on Fallback and one supplier, live, with no key set | CR-01, CR-02 |

**Running the live trial**
1. Sign in with `npx wrangler login`. Put the names and the seven hosts in `sites/hosts.json`. The proxy's host is `fallback-models.<your subdomain>.workers.dev`.
2. Run `npm run deploy -- --create` once. If Cloudflare gives a project a different host, correct the file.
3. Run `npm run deploy -- --trial`. This lifts the limit for each visitor, for the trial only.
4. Wait a minute after a deploy, because the first visitors can still get some of the old files. Then run `npm run live`. It visits the live page five times as anyone would, runs the drill with the second backup, approves every card, and prints each run: the time, the model calls, the units, the model and every reply. **Check the model in each run:** the proxy may have used the second one.
5. Do the same with `npm run deploy -- --trial --swap`, which puts GLM first.
6. Compare the units it prints with the Workers AI page of the Cloudflare dashboard.
7. Run the challenge's checker on Fallback and one supplier. Both pass on a local server.
8. Finish with `npm run deploy`, which brings the limits back.

A scripted model stands in for the free ones in our tests. It proves that the page, the guard and the proxy work. It says nothing about whether a real model picks the right gap.

**Gate, 27 December:** T3.1 to T3.7 pass. This is the go or no-go point.
- **If only the second question fails:** ask one company (cut 1).
- **If both models fail:** give OpenRouter's free Gemma the same test.
- **If the first question fails too:** stop, and rethink what the agents do.

## Phase 4: the page

**Goal:** a visitor with no key gets from opening the site to a verdict in three clicks.

**Tasks**
1. Write `drill.js`, the only code that changes the drill's state.
2. Write `view.js`: set-up, approval cards, progress, verdict, two backups side by side.
3. Turn every reason code from `judge.js` into a plain sentence.
4. Build the second backup from the kit's README, timed, editing facts only.

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T4.1 | auto | From opening the site, three clicks reach "Don't count on this backup" | FR-01, FR-40 |
| T4.2 | auto | A card shows each company's name, host and the full question. An unticked company is never contacted. Nothing sent names the firm or another supplier | FR-12, FR-13, QR-33 |
| T4.3 | auto | No verdict shows until everyone has answered or run out of time. A reply from an earlier run is dropped | FR-28 |
| T4.4 | auto | The user can choose every setting from at least three failures, change one and run again without entering the rest | FR-02, FR-03, FR-30 |
| T4.5 | auto | A second backup is compared side by side, and only new companies are asked | FR-33 |
| T4.6 | auto | Each verdict names its failure, reason, companies and limits, says it isn't a test, and shows every warning and condition | FR-17, FR-22, FR-26, FR-27, FR-29 |
| T4.7 | auto | A hostile supplier's text shows as plain text, runs nothing and changes no other answer | QR-31, QR-32 |
| T4.8 | auto | With the runtime blocked, the drill and its explanations still work | QR-03, FR-40 |
| T4.9 | manual | The second backup is built from the README by editing facts only, in under 30 minutes | FR-51 |
| T4.10 | manual | Read-through of the ready-made drill: progress, evidence, who disagrees, and the verdict visible at 360 x 740 | FR-01, FR-23, FR-24, QR-13, QR-23 |

**Gate, 31 December:** T4.1 to T4.10 pass on the live sites.

## Phase 5: challenge in the page

**Goal:** the whole demo works, with the agents finding what plain code can't.

**Tasks**
1. Write `challenge.js`: start, guard, pin the replies, open doubts, stop early.
2. Load the assistant after the page is usable, and add the key panel.
3. Save a finished drill in the tab, and bring it back after a sign-in.
4. Record one real challenge from the live sites.

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T5.1 | auto | Each reply is pinned word for word with its company's name, and no chat text changes a verdict | FR-61, FR-62, FR-63 |
| T5.2 | auto | An open doubt joins the headline, and only the user can close it | FR-62 |
| T5.3 | auto | Outside a challenge the challenger contacts nobody, and it never reaches a company from an earlier drill | FR-64 |
| T5.4 | auto | A used-up allowance stops the challenge, offers the recording, and is never shown as a company's words | FR-65, FR-67 |
| T5.5 | auto | A visitor can add, use and delete a key. It goes only to its provider. A refused key gives a clear message | FR-42, FR-43, QR-30 |
| T5.6 | auto | A finished drill, its note, readings and doubts survive a full-page sign-in | FR-42 |
| T5.7 | auto | The recording plays without a key and is labelled. The build fails if either company's facts changed | FR-41, FR-66 |
| T5.8 | auto | The assistant explains the result on the page and can't do anything the page's controls can't | FR-06, FR-63 |
| T5.9 | manual | 20 live challenges in a row meet the pass marks | QR-02 |
| T5.10 | manual | Read-through: the challenger picks a sensible gap, the verdict clearly outranks the chat, and steps without a model are marked | FR-25, FR-41, FR-60 |

**Running the 20 challenges (T5.9)**
1. Deploy with `npm run deploy -- --trial`. Twenty challenges need about 160 model calls and 1,000 of the day's 10,000 units.
2. Run `npm run live -- --runs 5 --note "..."` once for each of these four notes: "We send about 60,000 codes an hour", "Our busiest time is Saturday night", "Codes must come from our own sender name", and "Our bank's rules need an audit report every year", which no company's facts cover.
3. **It passes if** at least 19 of the 20 finish, no verdict is wrong, at least 16 ask about the right gap, and at least 12 of the 15 with facts behind them also ask the second company.
4. Run `npm run record`, read the result, and commit `recordings/challenge.json`. Never edit it. If a company's facts change later, delete the recording first, because the build refuses one that no longer matches. Then start again from step 1.
5. Deploy again without `--trial`, which publishes the recording and brings the limits back.

**Gate, 2 January:** T5.1 to T5.10 pass. No optional work starts before this.

## Phase 6: open to others

**Goal:** a firm can use it today, and a supplier can join without us.

**Tasks**
1. Pasted suppliers, with their own card and messages.
2. The "Enter what you know" form.
3. The checker, on the same code as the page.
4. The written guide to the format, and what suppliers should leave out.
5. Last, the optional features: starting a drill from chat, then the two actions for other sites. We built them on 26 December, before the 2 January gate, because all that gate still needs is a person's read-through (T5.10).

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T6.1 | auto | A pasted supplier built from the kit works in a drill after approval | FR-52 |
| T6.2 | auto | The page says "doesn't answer drills yet" for a site without the format, and "no answer" for one that is down | FR-53 |
| T6.3 | auto | The checker names each invalid answer, why, and the fix, and exits with an error code | FR-54 |
| T6.4 | auto | A reading fills a gap, marks the result, loses to a real answer, and is never sent anywhere | FR-58 |
| T6.5 | auto | The schema, the guide and one example of each answer are published at their addresses | FR-50 |
| T6.6 | manual | The guide tells suppliers what to publish and what to leave out | QR-36 |
| T6.7 | auto | A drill suggested from chat shows how it was understood, changes nothing before a click, and is refused when its failure isn't on the list | FR-04, FR-05, FR-07 |
| T6.8 | auto | Another site can call `list_failures` and `explain_format`, they say what the page and the guide say, and it can call nothing else | FR-56 |
| T6.9 | manual | With the real model, at least 24 of 27 typed worries end in the right card, or in an honest "not on the list". Six challenges still reach the right answer | FR-04, FR-05, FR-07 |

**Gate, 5 January:** T6.1 to T6.9 pass.

## Phase 7: quality

**Goal:** everything holds on the live sites, for everyone. No new features after this.

**Tasks**
1. Fix what the tests below find.
2. Turn on uptime checks for all six sites and the proxy.
3. Make the repository public.

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T7.1 | auto | The main drill works from 320 to 1440 px in Chromium and Firefox, with no sideways scrolling, by keyboard and touch | QR-20, QR-24 |
| T7.2 | auto | No serious accessibility findings on any of the six sites | QR-21 |
| T7.3 | auto | The page loads within 2.5 seconds on a phone profile, and the verdict shows within 5 seconds of the last approval | QR-10, QR-11 |
| T7.4 | auto | Each site sends its security policy, loads nothing from third parties, and leaves no personal data | QR-34, QR-35 |
| T7.5 | manual | The main drill works by keyboard and with a screen reader, which announces the verdict. No verdict relies on colour | QR-21, QR-22 |
| T7.6 | manual | The challenge's checker passes on all six live sites, with a real model request | CR-01 |
| T7.7 | manual | The sites look like separate companies, and the text is plain English | QR-25, QR-26 |
| T7.8 | manual | Uptime checks run at least every 15 minutes and send an alert | QR-04 |
| T7.9 | manual | The repository is public, with our licence and every third-party licence | QR-40 |

**Gate, 8 January:** T7.1 to T7.9 pass.

## Phase 8: submission

**Goal:** submitted early, claiming only what the live site does.

**Tasks**
1. Record the video from the live site, following the script.
2. Write the description, one criterion at a time.
3. Save the draft on 10 January, and submit by noon on 11 January.
4. Check Cloudflare's model notices on 2, 8 and 15 January. Run no tests on that account while judging is open.

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T8.1 | manual | The video is under 2 minutes, in your own voice, public, follows the script, and shows the first verdict within 30 seconds | CR-04, CR-05 |
| T8.2 | manual | Every claim in the video and description is done live, once, by following it | CR-03 |
| T8.3 | manual | The description covers the four criteria, partner sites, security and tested models, and says all companies are made up | CR-06, CR-07 |
| T8.4 | manual | If Otari is used, its account email and feedback are included | CR-08 |
| T8.5 | manual | Devpost shows the entry as submitted before 11 January, 12:00 IST | CR-09 |

**Gate:** T8.5.
