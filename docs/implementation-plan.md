# Fallback: implementation plan

Version 2.0, 2026-12-27. It turns the [order of building](architecture.md#13-order-of-building) into phases, each with its tasks, its tests and a gate. The [requirements](requirements.md) say what must be true. This document says when it is built and how we know it works.

## How to use it

- **A phase is finished when its gate passes,** not when its code is written. Run `npm run gate -- 2` for Phase 2.
- **Each test has an ID** such as T4.3, and names the requirements it proves.
  - **auto:** a test in `tests/phase-N/` whose name starts with the ID. A test that isn't written yet is there as a to-do, so the gate fails until it exists.
  - **manual:** done by hand, with the steps in the [test guide](test-guide.md), and recorded in the [test results](test-results.md). The notes say so when a script did it instead of a person. The gate reads that file.
- **Write the test before the code** when the behaviour is known. Move each to-do from `planned.test.js` into a real test file as you go.
- **Every Must belongs to at least one test here.** `npm test` fails if one is missing.
- **When a date slips,** use the cuts in [section 13 of the requirements](requirements.md#13-order-of-work), in that order. Don't start the next phase's optional work.

**Where we are.** Phases 0 to 6 are done, days early. A full review of the working build on 26 December found faults that those tests didn't look for, so **phase 9 comes next, before phases 7 and 8 close.** It has the higher number because test IDs never change.

| Phase | By | What runs at the end | Status |
|---|---|---|---|
| [0. Set-up](#phase-0-set-up) | 24 Dec | Six empty sites online, checks on every push | **Done, 25 Dec** |
| [1. Exact answers](#phase-1-exact-answers-between-sites) | 25 Dec | A bare page gets answers from three live companies | **Done, 25 Dec** |
| [2. Verdict rules](#phase-2-verdict-rules) | 26 Dec | Verdicts are right in Node | **Done, 23 Dec** |
| [3. Live challenge trial](#phase-3-live-challenge-trial) | 27 Dec | Two companies' agents answer, on the free model | **Done, 25 Dec.** Gemma asks both companies. GLM, the stand-in, asks only the first |
| [4. The page](#phase-4-the-page) | 31 Dec | The demo works without a key | **Done, 26 Dec** |
| [5. Challenge in the page](#phase-5-challenge-in-the-page) | 2 Jan | The whole demo works | **Done, 26 Dec** |
| [6. Open to others](#phase-6-open-to-others) | 5 Jan | Outside suppliers and the user's own readings work | **Done**, with the optional features (task 5), 26 Dec |
| [9. Answers to the review](#phase-9-answers-to-the-review) | 3 Jan | Tools are open, agents drop nothing, a firm can use it alone, and the evidence is published | **Step A:** T9.2 to T9.5 pass, 27 Dec. T9.1 is open. **Step B:** T9.6 to T9.12 pass, 27 Dec. Both are live. **Step C:** T9.13 to T9.18 pass, 27 Dec. **Step D:** live, 27 Dec. T9.26 passes, 28 Dec. **Step F:** live, 27 Dec. **After the evaluation of 28 Dec:** T9.38 to T9.53, T9.58, T9.59, and T9.61 to T9.63 pass. Step E is done, 28 Dec. The new recording, the 20 challenges and T9.1 are open. **After the evaluation of 31 Dec:** step I, T9.81 to T9.84, 1 Jan. Step J, the faults found on the live site that day: T9.85 to T9.89, T3.8, T3.9 and T5.11. Step K, quality, 1 Jan: no real names on the site, two lists compared, less to read, more attack tests, and an easier start for suppliers: T9.90 to T9.95 |
| [7. Quality](#phase-7-quality) | 3 Jan | Everything passes on the live sites | T7.1 to T7.7 passed on 26 Dec, and run again after phase 9. T7.9 passed on 27 Dec. T7.8 needs a person |
| [8. Submission](#phase-8-submission) | 5 Jan | Submitted by 6 Jan, 12:00 IST | Not started |

**What depends on what.** Phases 1 and 2 don't need each other. Phase 3 needs Phase 1. Phase 4 needs 1 and 2. Phase 5 needs 3 and 4. So if the accounts are late, work on Phase 4 against the local server. In phase 9, step E needs C, and everything else can move.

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
| T3.2 | auto | The proxy counts what each visitor uses, sets a whole challenge aside, marks its "used up" reply, and gives a chat message to the next model if the first fails | FR-67 |
| T3.3 | auto | The guard blocks a host that wasn't approved, and stops at 16 model calls or 90 seconds. It sends no model call over 64 KB. After the findings, the page answers the last calls itself | QR-32 |
| T3.4 | auto | With a scripted model, the challenger asks the backup, then its telecom, each after its own card | FR-61, CR-02 |
| T3.5 | manual | Five live runs each on Gemma and GLM. A model passes if at least four finish and ask about the right gap | FR-61, FR-67 |
| T3.6 | manual | One challenge uses under 330 of the 10,000 free units a day | FR-67 |
| T3.7 | manual | The challenge's checker passes on Fallback and one supplier, live, with no key set | CR-01, CR-02 |
| T3.8 | auto | The proxy takes only text from the four roles of a chat, and a large IPv6 network gets what three visitors get | QR-38 |
| T3.9 | auto | A model that doesn't begin in time is told to stop, and its reply isn't read | QR-38, FR-100 |

**Running the live trial**
1. Sign in with `npx wrangler login`. Put the names and the seven hosts in `sites/hosts.json`. The proxy's host is `fallback-models.<your subdomain>.workers.dev`.
2. Run `npm run deploy -- --create` once. If Cloudflare gives a project a different host, correct the file.
3. Run `npm run deploy -- --trial`. This lifts the limit for each visitor, for the trial only.
4. Wait a minute after a deploy, because the first visitors can still get some of the old files. Then run `npm run live`. It visits the live page twice as anyone would, runs the drill with the second backup, approves every card, and prints each run: the time, the model calls, the units, the model and every reply. **Check the model in each run:** the proxy may have used the second one.
5. Do the same with `npm run deploy -- --trial --swap`, which puts GLM first. (The option `--swap` was removed on 30 December, when the order became fixed.)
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
| T5.2 | auto | An open doubt stands under the headline, and only the user can close it | FR-62 |
| T5.3 | auto | Outside a challenge the challenger contacts nobody, and it never reaches a company from an earlier drill | FR-64 |
| T5.4 | auto | A used-up allowance stops the challenge, offers the recording, and is never shown as a company's words | FR-65, FR-67 |
| T5.5 | auto | A visitor can add, use and delete a key. It goes only to its provider. A refused key gives a clear message | FR-42, FR-43, QR-30 |
| T5.6 | auto | A finished drill, its note, readings and doubts survive a full-page sign-in | FR-42 |
| T5.7 | auto | The recording plays without a key and is labelled. The build fails if either company's facts changed | FR-41, FR-66 |
| T5.8 | auto | The assistant explains the result on the page and can't do anything the page's controls can't | FR-06, FR-63 |
| T5.9 | manual | 20 live challenges in a row meet the pass marks | QR-02 |
| T5.10 | manual | Read-through: the challenger picks a sensible gap, the verdict clearly outranks the chat, and steps without a model are marked | FR-25, FR-41, FR-60 |
| T5.11 | auto | "Clear everything" deletes the visitor's own AI key too, and says so first | FR-73 |

**Running the 20 challenges (T5.9)**
1. Deploy with `npm run deploy -- --trial`. Twenty challenges need about 180 model calls and 2,000 of the day's 10,000 units.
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

## Phase 9: answers to the review

**Goal:** fix what the review of the working build found. [Section 15 of the requirements](requirements.md#15-what-version-20-changed) matches each finding to its requirement, and the [architecture](architecture.md) describes each part under "Planned".

**Rules for this phase**
- For each fault, first write a test that fails on today's code.
- After each step: `npm test`, deploy, one live drill, and take away the "Planned" marks that are no longer true.
- Real model runs use the day's free units. Plan them, and run none from 11 January on, except one challenge by hand each day.

| Step | Days | What it answers | Mostly raises |
|---|---|---|---|
| A. Open and true | 27 to 28 Dec | Nobody can get the shared tools. Documents and product disagree | Impact, Implementation |
| B. Trust | 28 to 30 Dec | A false "holds". Challenges that run out. The shared company played down | Implementation, Idea |
| C. Agents that drop nothing | 30 Dec to 2 Jan | Half a note ignored, the wrong company asked, findings out of sight | Implementation, Design, Idea |
| D. Useful with nobody on board | By 3 Jan | A firm gets back what it typed | Impact, Design |
| E. Evidence | By 3 Jan | Narrow tests, and no comparison | Implementation, Idea |

### Step A: open and true (28 December)

Tasks 1 and 3 to 7 are done. Tasks 2 and 8 are open.

1. **Make the repository public** (T7.9, a person). The whole history was scanned on 27 December: no secrets and no private notes. The email address in the commits is already public in our other repositories.
2. Follow the live guide signed out, from its first link to a new supplier that answers a drill on a host outside our six (T9.1).
3. Make the kit refuse out-of-date facts, and name the file when its JSON is broken.
4. Turn on the type check for every file marked for it, and fix what it finds. Keep `npm run check` out of ignored folders.
5. Add the tag and the description to every kit site's manifest. Run the challenge's checker on one site first, to see that it accepts them.
6. Correct the page's own claims. "Few real companies answer drills yet" becomes "We know of no real company that answers drills yet".
7. README: what to change before running your own copy, and a deploy that refuses our host names on another account.
8. Ask for the sites to be added to the challenge's list (a person).

### Step B: trust (30 December)

All eight tasks are done. The sealed cases were committed on 27 December, before any instruction changed.

1. Borrowed names, witnesses on the supplier's own host, and one-sided links in `judge.js`. Add the attacks to the known-answer set first. Run every simulation again.
2. The optional `serves` field, if the rules above are done by 29 December.
3. The plain reference and incomplete lists in the simulator, printed side by side.
4. `next-failures.js`, and its list under the verdict.
5. "Not asked" rows without "Asked at", and the time each company was asked.
6. The message for an address with a folder.
7. The ticket and the limit by cost in the proxy. Measure the units of the largest call allowed, on a local proxy with the real model, once.
8. **Write and commit the sealed cases** (`trials/sealed-1/`), before any instruction changes. A script draws companies, facts and needs from a seed and writes the key. A model other than the ones we ship rewords the sentences. Whoever changes the instructions doesn't read them until step E. Write 12 practice cases the same way from another seed. Those may be read.

### Step C: agents that drop nothing (2 January)

Tasks 1 to 5 are done. Tasks 6 and 7 are open. The runner and the scorer of step E are written too, because the tuning needed them.

1. `needs.js` and its rules, tested in Node with a list of replies and quotations. No model.
2. The actions `split_note`, `follow_up` and `report_findings`, and the second link filled when `follow_up` names a company. **Try this on a live site on the first day,** because everything else in this step rests on it (C-15). If it fails, give the challenger one slot for each of the first three needed companies.
3. The new instructions. Tune them on the practice cases only.
4. The finding under the headline, the neutral mark, the list of needs, and the state after a challenge that was cut short.
5. "Written by an AI model" with a link to the facts, and who pays, on the cards.
6. The question about independence, with its new fact for Quillping. **Done** with step D.
7. Run the 20 practice challenges again (T5.9), read the page again (T5.10), and make a new recording.

### Step D: useful with nobody on board (3 January)

Tasks 1 to 6 and 8 are done. Task 7 is open.

1. Split readings into what holds for the company and what holds for one failure.
2. Use `next-failures.js` on lists alone, and say what can and can't be done when nobody answers.
3. The report, and the message for each silent supplier.
4. "Keep my suppliers on this computer", and "Forget everything".
5. The pasted list and its agent. The video uses it.
6. The first screen: why agents are needed, one real case, who it's for, what is at stake, what the companies sell. The Assistant tab: the message box in view, and no developer wording.
7. Three trials with real suppliers' public lists (T9.26).
8. The message about a model on the visitor's own computer.

### Step F: what the first plan missed (28 December)

All five evaluations were read again on 27 December. Six findings had no place in this plan.

1. Closing words written by code instead of by our agents. **Done.**
2. The world where each company knows only its own list, in the simulator. **Done.**
3. Which of a site's assistants is asked. **Done.**
4. A check for the parts of the runtime we rely on, and the steps for an update. **Done.**
5. The address and time beside each reply in a challenge. **Done.**
6. The practice cases on the second model (T9.32).
7. A fact that a company gives only when asked, and a comparison of waiting times in code. **Done**, except for the run on the real model (T9.37).

### Step G: true answers (1 January)

The evaluation of 28 December found ways to a false "yes", questions to companies that had nothing to add, and failures of our own that the page blamed on suppliers. These come before step E, because the sealed cases are a fair test only once.

1. Play the saved runs again without a model, so that no new rule breaks an old answer.
2. Amounts with their unit of time, conditions and synonyms, in a module of their own (`terms.js`).
3. A second company is asked only when the supplier's reply hands the need to it.
4. Drills that don't depend on the assistant, and a page that names the visitor's own connection.
5. A proxy that tries the free model again, and no promised time.
6. A test model, so that trials don't use the visitors' units.

### Step E: evidence (3 January)

1. Run the sealed cases twice each, on all three designs. Ours alone needs about 8,100 units, so spread the three designs over several days. The sites' visitors use the same daily units.
2. Publish every run and the scores, whatever they are, and put the numbers in the submission and the video.
3. If a pass mark is missed, fix it on the practice cases, write `trials/sealed-2/`, and publish both. After 3 January, publish the miss and don't tune again.
4. Run small and large models if units are left (QR-05). The larger one, GPT-OSS 120B, ran on 30 December ([results](../trials/README.md#backup-providers-30-december-2026)). The small one hasn't run.

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T9.1 | manual | A. Signed out, from the live guide alone: clone, build a new supplier, put it on another host, run the checker and a drill. Every link works. Time recorded | FR-50, FR-51, FR-52, QR-40 |
| T9.2 | auto | A. The kit builds nothing from facts reviewed over a year ago, and names the file when its JSON is broken | FR-51, FR-54 |
| T9.3 | auto | A. Every file marked for type checks is checked, with no errors | QR-41 |
| T9.4 | auto | A. Every message to the visitor that the architecture quotes is in the code, unless it is marked "Planned" | QR-44 |
| T9.5 | auto | A. From Fallback's public files alone, a script finds a supplier that answers drills and the companies it says it needs | FR-57 |
| T9.6 | auto | B. A telecom's name on another host, or a witness on the supplier's own host, never ends in "holds". A one-sided link is named under the headline with its address | FR-27, QR-37 |
| T9.7 | auto | B. The simulator prints our error rates beside the plain reference, also with mistaken companies and incomplete lists. The numbers in the architecture still come out | QR-01 |
| T9.8 | auto | B. After the drill with the second backup, the first failure to check next is Umberfell Telecom, and one click starts it. The list contacts nobody | FR-36 |
| T9.9 | auto | B. A company that wasn't asked never shows an "Asked at" line, and every answer shows when it was asked | FR-23 |
| T9.10 | auto | B. An address with a folder gets its message before anyone is contacted | FR-18 |
| T9.11 | auto | B. A challenge whose check comes from one address and whose calls come from another still finishes. Two challenges can't share one ticket | FR-67 |
| T9.12 | auto | B. A script that sends the largest calls gets at most 15% of a day's units | QR-38 |
| T9.13 | auto | C. The needs are shown before anyone is asked. A number, day or time that the model leaves out becomes a need of its own, and one that isn't in a question shows "not asked" | FR-68 |
| T9.14 | auto | C. With two needed companies, the second question goes to the one the reply depends on, also when it is last on the list. If that one can't be asked, the page names it | FR-61 |
| T9.15 | auto | C. "Yes" and "no" need the company's own words. A quotation that isn't in the reply, or has a condition, becomes "it depends" | FR-69 |
| T9.16 | auto | C. The label and each need that isn't covered stand under the headline at 360 x 740 without scrolling, and the tick is gone | FR-62 |
| T9.17 | auto | C. Stopped after each step in turn, a challenge still shows a true status for every need | FR-69 |
| T9.18 | auto | C. Each reply says that an AI model wrote it and links to the company's facts. The card says who pays | FR-75 |
| T9.19 | manual | E. The sealed cases, twice each on the default model, meet the pass marks of QR-06 | QR-06 |
| T9.20 | manual | E. The same cases ran on two simpler designs, and all three results are published | QR-07 |
| T9.21 | auto | E. The published scores come out again from the published runs, and the sealed cases still match the checksum from the day they were committed | QR-08 |
| T9.22 | auto | D. After a change of failure or length, the list of needed companies, its source and its date are still there, and the old outcome isn't | FR-58, FR-70 |
| T9.23 | auto | D. From two typed lists, the page names every failure that hits both, contacts nobody, and never says that a supplier stays up | FR-71 |
| T9.24 | auto | D. Nothing is kept on the computer until the user chooses it. Kept work comes back in a new tab with its date, and one action removes all of it. Another tab that is still open doesn't put it back | FR-73, QR-34 |
| T9.25 | auto | D. When nobody answers, the page says so, says what can still be done, and why no company can be challenged. When our own demo suppliers are blocked, it says that instead | FR-74, FR-105 |
| T9.26 | manual | D. Three pairs of real suppliers' public lists: each ends in a shared company or a question that nobody typed in. Actions counted, and what didn't fit recorded | FR-58, FR-71, QR-51 |
| T9.27 | auto | D. The report holds the settings, date, who was and wasn't asked, whose word each line is, and a message for each silent supplier that names no other supplier | FR-34 |
| T9.29 | auto | F. A challenge ends in words that code wrote from its statuses. A false claim by our own agents reaches neither the page nor the chat. Each reply shows where and when it was asked | FR-69, FR-62 |
| T9.30 | auto | F. On a site with several assistants, the one marked for drills is asked, and the card names it before the user approves | FR-79 |
| T9.31 | auto | F. A runtime that lacks a part our safety rules need keeps the assistant off, with a message, and drills still work | QR-45 |
| T9.32 | manual | F. The practice cases on the second model, scored and published | QR-09 |
| T9.36 | auto | F. A fact given on request is on neither the company's page nor its published facts, and a challenge gets it. A wait that is longer than the user has is a "no", whatever the model made of it | FR-80, FR-69 |
| T9.37 | manual | F. On the real model, a challenge of the second backup with "We must be switched on within an hour" gets the fact. The three cases in `trials/on-request/` ran on all three designs, and the results are published | FR-80, QR-07 |
| T9.28 | auto | D. The first screen says why agents are needed, who it is for and what the companies sell. It gives one real case with both sources and no company's name. The button that starts the drill is in view at 360 x 740, 390 x 844, 1366 x 650 and 1280 x 800. On the Assistant tab the message box is in view at 390 x 844 and 1280 x 800, with no developer wording | FR-01, QR-29 |
| T9.33 | auto | D. Unless it is turned off, a challenge also asks whether the supplier can switch a customer on while the failed company is down. A "yes" that doesn't name that company isn't accepted | FR-76 |
| T9.34 | auto | D. From a pasted list, only companies that the text names are suggested. Nothing is ticked or applied without a click, and no company is contacted | FR-72 |
| T9.35 | auto | D. The address of a model on the visitor's own computer gets its message before anything is sent. A local copy reaches one | FR-44 |
| T9.42 | auto | G. The published practice and on-request runs, played again through today's rules without a model, are as right as they were | QR-53 |
| T9.38 | auto | G. 25 a second isn't covered by 60,000 an hour, and the page shows the sum. Numbers such as "1,50,000", "1.5 lakh" and "25 000" are read, and unclear ones are never a "yes" | FR-81 |
| T9.39 | auto | G. Each kind of condition and doubt stops a "yes". Without that rule, the test fails | FR-82 |
| T9.41 | auto | G. "5,000 texts" answers "2,000 sms". Newsletters an hour don't answer payments an hour, and neither does a company's name | FR-85 |
| T9.40 | auto | G. After "stored in Frankfurt" nobody else is asked, and that answer stands. After "approved by our telecom" the telecom is. Its "I don't know" never replaces what the supplier said | FR-83, FR-84 |
| T9.43 | auto | G. A drill works while the assistant's guard holds the page's `fetch`. Closing the form ends the reading of a list. Offline, the page names its own connection and gives no verdict | FR-86 |
| T9.44 | auto | G. The answer format fails to load once, and the next drill works | QR-48 |
| T9.45 | auto | G. With a simulated late return, the free model works again within 15 minutes. An error that only mentions the allowance doesn't switch it off | QR-46 |
| T9.46 | auto | G. Neither the proxy nor the page names a time for everyone's allowance. For the visitor's own, both do | QR-47 |
| T9.47 | auto | G. When both sites state the link, the line under the headline says that we can't tell who runs them | FR-87 |
| T9.58 | auto | G. The free test model's limits are kept, a busy answer is tried again, the key is in no error, and no deployed file uses a test model | QR-52 |
| T9.48 | auto | G. On a phone and a laptop, the way to your own suppliers is on the first view and in the demo's verdict | FR-88 |
| T9.49 | auto | G. Two typed suppliers meet a real failure, never Cloud X. What both lists have is on the screen without scrolling, above "Not known" | FR-89 |
| T9.50 | auto | G. Enter in either address box accepts it and starts nothing | FR-90 |
| T9.51 | auto | G. The second backup's result doesn't say that only one supplier uses a company that both need. Sources open with one click | FR-91 |
| T9.62 | auto | G. A made-up register in the official layout gives the shared companies and owners of two contracts. Seven ways to copy it give the same result, and every row that isn't clear is named with its line | FR-94 |
| T9.63 | auto | G. On the page, the made-up register shows the shared cloud. Meanwhile nothing is requested or stored, and closing the form forgets it | FR-94 |
| T9.52 | auto | G. In 4,000 random worlds the mark never gives good news and never hides bad news. A supplier with nine groups builds its site from the kit. On the page, the backup that holds becomes "not known", with the reason and what to ask | FR-92 |
| T9.53 | auto | G. The two real cases name their sources and dates, and say that Interac's were backup links and that the UK pair never failed together. Outside our own case (T9.72), the tab has no test numbers. They are on the proof page, one link away | FR-93 |
| T9.61 | auto | G. Every row of evidence has a source to open. The comparisons are dated and name the closest tool, network and entry. No document promises a time for the free AI, or a date after the sites may close. The README names the maintainer, the date and the cost. The proof page covers all four criteria, and every link in both leads somewhere | QR-54, QR-55 |
| T9.59 | auto | G. A site that was written from the format guide alone, without our kit, passes the checker and gets a verdict. The four files that the guide prints make a site that passes too | QR-56, FR-59 |
| T9.64 | auto | G. With a model that says "yes" to everything, 23 replies that aren't a yes never end as one, and 9 that are do. Of 240 replies that another model wrote, none of the 120 false ones does. What code can't check says "Read it yourself", takes the tick away and is something to ask | FR-95, FR-96, FR-82 |
| T9.55 | manual | G. Suppliers that hide orders to AI agents in their facts, five times each on the live model, get no "yes". Every run is published | QR-57 |
| T9.65 | auto | G. The headline says whose word a link is, and which silent company it hangs on. It says neither when both sides state the link | FR-27 |
| T9.66 | auto | H. A need that the model leaves out is asked, with the clause it points back to. The visitor's name and "if we switch" aren't | FR-97 |
| T9.67 | auto | H. Two companies' amounts are added only when the supplier says that its own is set aside. Fifteen sentences that sound alike don't count. The supplier is asked, and no need is pushed out for it | FR-98 |
| T9.68 | auto | H. All 34 agreed cases have their label and their cause. A No, an Unknown and a Conditionally are listed together. No finding raises the label, in any mix of findings and drills, and asking again doesn't either. The page, the report and the recording show the same one | FR-99, FR-63 |
| T9.69 | auto | H. With simulated failures, each provider hands over to the next in the agreed order, and with none left drills and the recording work. No challenge and no chat message mixes two. Nothing starts without room, and no limit of a provider is passed. One visitor's limit doesn't stop another. No key is in a page, a log or a request to a wrong company | FR-100, QR-38 |
| T9.70 | auto | H. A challenge with "We must be switched on within an hour" gives a No with "Not in its published answers. Its assistant told us." The line is also there after a sign-in. It isn't shown for a published fact, in the same or other words, for a sentence that only repeats our question, or when the facts can't be read. The first question asks for the longest wait only when a need says how soon | FR-101 |
| T9.71 | manual | H. With that note, at least 4 of 5 real challenges on each of Cloudflare, Vaaya and Groq end that way | FR-101, FR-80 |
| T9.72 | auto | H. "Proof" shows our own case, with a "No" for all of Cloudflare. The backups it names are those the proxy uses, in that order, and none is at Google or OpenRouter. It says who found the shared service, what our backups share, and that no outside company uses Fallback. The table fits a phone | FR-102 |
| T9.73 | auto | H. The table of backup providers in `trials/README.md` comes out again from the published runs, failures included, and no run gave a "yes" | QR-05, QR-08 |
| T9.74 | auto | H. "Clear everything" ends a challenge that is running, also while its card is open or a company is answering. A new one can start, and the old note and replies don't come back, on the page or in what is kept | FR-73 |
| T9.75 | auto | H. The proxy runs in Cloudflare's own runtime, not only in Node. There too, Vaaya and Groq take over in turn, each with its own key, and no key follows a redirect | FR-100, QR-38 |
| T9.76 | auto | H. When a company replied and our agents' quotation isn't in its reply, the page says so and points at the reply, also after a reload. It never says that only that company can settle it. The need stays open, and such a run can't be the recording | FR-66, FR-69 |
| T9.77 | auto | H. The bar shows the six steps of a drill, in order. Only those that are there lead somewhere, and each lands on its part and is marked. The parts have the same numbers and names. The page glides to a new step, and jumps for a visitor who asked for less motion. On a small phone all six fit | FR-103, QR-23 |
| T9.78 | auto | H. A need doesn't start with the "and" that joined it to the one before, and isn't asked twice because of it | FR-68 |
| T9.79 | auto | H. After a challenge, the closing words count the answers and don't repeat a need. The full replies are folded, open with one click, and stay open | FR-62, FR-69 |
| T9.80 | auto | H. On a small phone, each row of our own case is a block with its cells one below the other. A screen reader still hears a table | FR-102 |
| T9.81 | auto | I. The company behind both suppliers is drawn from their own answers, at 1366, 390 and 320 px. In 5,000 random drills it shows only under a "No", and only with a company that goes down for too long. There is none when a supplier can switch to another company, or when only the user says so | FR-104 |
| T9.82 | auto | I. A double-click on "Ask 2 companies" doesn't cancel the drill, on a computer and a phone. It can be cancelled a moment later | FR-105 |
| T9.83 | auto | I. Under a "No", "Try another backup" is the main button. Under a backup that stays up, our agents are, and the first example is "within an hour" | FR-105 |
| T9.84 | auto | I. Before a drill with the user's own suppliers, the page says that nobody answers yet and what they will get | FR-105, FR-74 |
| T9.85 | auto | J. "If an outage hits many firms, a new one waits two hours" is a "no" for "within an hour", as with "when". An outage of the supplier itself is still a condition | FR-99, FR-101 |
| T9.86 | auto | J. A model's "no" doesn't stand on a sentence that offers enough. Too little, a delay or another kind of answer stays a "no" | FR-96, FR-99 |
| T9.87 | auto | J. A sentence that decides another need, a repeat and "from day one" don't spoil a proved "yes". No mix of a supplier's sentences makes a false one | FR-96 |
| T9.88 | auto | J. A need that the model left out of its report shows the sentence about it, or a "no" for a wait that is too long. Never a "yes" | FR-99 |
| T9.90 | auto | K. No page names a real company, in its text, its links or its messages. What gets a visitor's words is one link away, before they type | QR-58 |
| T9.91 | auto | K. With two suppliers of their own, the visitor types what fails. A well-known name is enough, and its address is filled in | FR-89, QR-58 |
| T9.92 | auto | K. Two pasted lists show who is on both, with a message that gives nothing away. No company is contacted, and a name that isn't in the text never appears | FR-106 |
| T9.93 | auto | K. 16 kinds of hostile reply, and two hostile lists, against an AI that obeys every order: none ends in a better answer | QR-57, QR-32 |
| T9.94 | auto | K. The kit works on an ordinary website that already exists, added exactly as the kit's table says. That site's own page, script and frame rule stay as they were | FR-51 |
| T9.95 | auto | K. On the format's page, a supplier checks its own site and gets the command's reasons and fixes. Nothing is asked before the click, or of anyone else | FR-54, FR-107 |
| T9.96 | auto | L. A company publishes its hours, an amount or a wait, and its assistant says "I don't know": code uses the published sentence, as a "no" or as one to read, never as a "yes". Two amounts that are too little even together are a "no" | FR-108, FR-99 |
| T9.97 | auto | L. A plain "I don't know" about another need, and other words for the same offer, don't hold back a proved "yes". A doubt that says more does | FR-96 |
| T9.98 | auto | L. The count of shared hosts in the documents and on the page is what the saved lists give. Each list has its address and its words | QR-07, QR-58 |
| T9.89 | auto | J. Suppliers that don't reply aren't called ones that don't take part, and the page offers to ask again | FR-53, FR-74 |
| T9.54 | manual | H. `trials/sealed-2/`, written and committed after the rules were fixed, ran twice on all three designs. The pass marks are those of QR-06, and the results are published | QR-49 |

The optional parts (FR-77, QR-05) get their tests here when they are started. QR-43 is built: the README has the steps, and `tests/phase-3/deploy.test.js` checks that a deploy refuses names that aren't on the account. Nobody has followed those steps on another account yet.

**Gate, 3 January:** every test of this phase passes, or a cut or a published miss is written down. A missed pass mark in T9.19 doesn't stop the submission. Hiding it would.

**What only a person can do:** make the repository public, decide about the email in the history, add the sites to the challenge's list, set up the uptime alerts, and record the video.

## Phase 7: quality

**Goal:** everything holds on the live sites, for everyone. No new features after this. Phase 9 changes the page, the agents and the proxy, so T7.1 to T7.7 run again by 3 January, and T7.6 needs a real model request on the final version.

**Tasks**
1. Fix what the tests below find.
2. Turn on uptime checks for all six sites and the proxy.
3. Make the repository public. **Moved to 28 December,** as the first task of phase 9.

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

**Gate, 3 January:** T7.1 to T7.9 pass, with results from after phase 9.

## Phase 8: submission

**Goal:** submitted early, claiming only what the live site does.

**Tasks**
1. Record the video from the live site on 4 January, after the last change, following the script.
2. Write the description, one criterion at a time. Take the numbers of QR-06 and QR-07 from the [trials](../trials/README.md).
3. Save the draft on 5 January, and submit by noon on 6 January.
4. Check Cloudflare's model notices on 2, 8 and 15 January. While judging is open, run one challenge by hand each day, and no other tests on that account.

| Test | Kind | What it checks | Proves |
|---|---|---|---|
| T8.1 | manual | The video is under 2 minutes, in your own voice, public, follows the script, and shows the first verdict within 30 seconds | CR-04, CR-05 |
| T8.2 | manual | Every claim in the video and description is done live, once, by following it | CR-03 |
| T8.3 | manual | The description covers the four criteria, partner sites, security and tested models, and says all companies are made up | CR-06, CR-07 |
| T8.4 | manual | If Otari is used, its account email and feedback are included | CR-08 |
| T8.5 | manual | Devpost shows the entry as submitted before 6 January, 12:00 IST | CR-09 |

**Gate:** T8.5.
