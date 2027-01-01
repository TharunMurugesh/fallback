# Fallback: technical specification

Version 2.0, 2026-12-27. Status: design approved, wording still a draft. It describes the version in this repository. What version 2.0 of the [requirements](requirements.md) adds is marked "Planned" here, and version 3.0 of the [architecture](architecture.md) describes it.

This document says what Fallback is built with. The [requirements](requirements.md) say what it must do, and the [architecture](architecture.md) shows how the parts work together and why the main choices were made. If they disagree, the requirements win. Codes such as FR-12 point to the requirements.

Items marked **untested** are assumptions. Section 14 says how and when each is tested.

## 1. Summary

- Six static websites. All product code runs in the visitor's browser. The one server is a small proxy that gives visitors a free model for live challenges (FR-67). Drills don't depend on it.
- Plain HTML, CSS and JavaScript, with no framework. The agents run on the challenge's own browser runtime, unchanged.
- One plain function works out the verdict. No model is involved, so drills are free and need no key.
- Models are used only for the assistant and the challenger. By default the site provides the model, free and with no key or sign-in. A visitor can use their own provider instead, or play a recorded challenge.
- Running cost: zero for us, for judges and for visitors, testing included. Everything we ship is open source, and so are both default models. The hosting, model service and code hosting are free services, not open source.

## 2. How it fits together

```mermaid
flowchart LR
  subgraph B["Visitor's browser"]
    P["Fallback page<br/>drill, verdict, approval cards"]
    A["Lead and challenger agents"]
  end
  M["Main supplier site"]
  K["Two backup supplier sites"]
  T["Telecom T site"]
  U["Telecom U site"]
  G["Our model proxy,<br/>or the visitor's provider"]
  P -- answer_drill --> M
  P -- answer_drill --> K
  P -- answer_drill --> T
  P -. after a change .-> U
  A -- "read_result" --> P
  A -. "asks its agent" .-> K
  A -. "then asks its agent" .-> U
  A --> G
```

**A drill (no model)**
1. The user picks a failure, its length and the downtime they can accept, then approves the first card.
2. The page opens each supplier's bridge in a hidden frame and calls `answer_drill`. Each call stops after 20 seconds.
3. If a supplier says it will be up in time, a second card lists the companies it needs. The page asks the approved ones.
4. The verdict function runs once every approved company has answered or run out of time.

**A challenge (uses a model)**
1. The user presses "Challenge this verdict". The page points the challenger at a supplier from this drill and sends a new message.
2. Code writes the first question from the user's needs. Our own card shows it in full and asks for approval.
3. The supplier's own agent, loaded from the supplier's site, answers.
4. If the reply depends on the company behind the supplier, the challenger writes a second question from it. A second card, then that company's own agent answers.
5. The page pins both replies beside the verdict, marked "Said in chat. It can only lower the answer". What was found can lower the label "Will this backup work for you?" and never raise it (FR-99).

## 3. Technology stack

Versions are the latest on 23 December 2026. We pin exact versions and commit the lockfile.

### What the visitor's browser runs

| Part | Choice | Licence | Why this | Turned down |
|---|---|---|---|---|
| Pages | HTML, CSS, JavaScript modules | - | The challenge asks for open web technologies. One page and six small sites don't need a framework | React, Vue, Svelte: more to download and a build step, with no requirement behind it |
| Agent runtime | `agentify-website` runtime from the challenge repo, commit `6d14439`, unchanged | Apache-2.0 | It is the challenge's own runtime, so linking and consent work as judges expect | Writing our own: no time, and a risk to CR-01 |
| Cross-site calls | The runtime's action bridge (`action-transport.js`) | Apache-2.0 | Exact answers, with no model in between | Agents carrying answers ([D-2](architecture.md#d-2-where-the-verdict-is-worked-out)) |
| Answer format | JSON Schema, draft 2020-12 | - | An open standard that any supplier can use | A format of our own with no schema |
| Schema check | `@cfworker/json-schema` 4.1.9, copied into the repo | MIT | Runs under our security policy | Ajv: it generates code at run time, which the policy blocks |
| Type | Kerf for Fallback, system fonts for the suppliers | OFL-1.1 | Free to ship, and helps the sites look like separate organisations (QR-25) | Hosted web fonts: QR-34 bans third-party loads |

There is no login or analytics. The only server is the model proxy (section 6), which stores nothing but daily counts. The runtime keeps the visitor's key in their browser.

### What we use to build and test

None of this reaches the visitor.

| Job | Tool | Licence |
|---|---|---|
| Scripts and local server | Node.js 26 LTS | MIT |
| Type checking of plain JavaScript, through JSDoc comments | TypeScript 7.1.2 | Apache-2.0 |
| Formatting and linting | Biome 2.6.12 | MIT or Apache-2.0 |
| Unit tests, and the runner for all tests | `node:test`, built into Node. Browser tests use Playwright as a library inside it, so one command checks a whole phase | MIT |
| Random-input tests of the verdict rules | Our own simulator in `cases/`, because it also has to know the true outcome | Apache-2.0 |
| Browser tests in Chromium, Firefox and WebKit | Playwright 1.66.1 | Apache-2.0 |
| Accessibility checks | `axe-core` 4.14.1, run inside the page by Playwright. It is one file with no dependencies | MPL-2.0 |
| Page speed | Playwright, with the slow network and processor of Lighthouse's phone profile. Lighthouse itself was turned down: it adds a large set of packages, and can't measure how fast a tap shows or when the verdict comes | Apache-2.0 |
| Challenge rules | `check_site.mjs` from the challenge repo | Apache-2.0 |
| Deploys | Wrangler 4.177.0 | MIT or Apache-2.0 |
| Video | OBS Studio | GPL-2.0 or later |

### Services

| Service | Used for | Free limit that matters | Cost |
|---|---|---|---|
| [Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) | Hosting the six sites | Unlimited static requests, 500 builds a month, 20,000 files a site | 0 |
| GitHub and GitHub Actions | Code and automatic checks | Free on standard runners while the repo is public | 0 |
| [UptimeRobot](https://uptimerobot.com/pricing/) | Uptime alerts | 50 monitors, one check every 5 minutes | 0 |
| [Vaaya](https://vaaya.ai/terms), behind the same Worker | First backup for the model, with the same Gemma | 200,000 tokens a day, 30 requests a minute. About 18 challenges a day | 0. Past the limit it refuses |
| [Groq](https://console.groq.com/docs/rate-limits), behind the same Worker | Second backup, with Qwen | 200,000 tokens and 100 requests a day, 8,000 tokens and 10 requests a minute. About 10 challenges a day | 0. Past the limit it refuses |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/), behind a Worker | Default model for live challenges | 10,000 units ("Neurons") a day, 300 model requests a minute | 0. Past the limit it refuses, and never bills |

## 4. Repository layout

```text
sites/
  fallback/           the product: page, drill runner, verdict, agents
  main-supplier/      made-up company
  backup-one/         made-up company, needs Telecom T
  backup-two/         made-up company, needs Telecom U. Built from the kit README, timed
  telecom-t/          made-up company
  telecom-u/          made-up company
format/               schema, written guide, one example per kind of answer
kit/                  what a supplier copies, plus its README. brand.css is the only file with its look
checker/              command that tests a supplier's answers from outside, in a real browser
cases/                the known-answer set (QR-01), the simulator and its seeds
trials/               cases for the agents (QR-06): 12 for practice and 30 sealed, and the scripts that write, run and score them
recordings/           one real challenge, exported from a live run, for visitors without a key
vendor/               challenge runtime, its network builder and the schema checker, unchanged, with licences
proxy/                the free model proxy (FR-67)
scripts/              build, local server with a scripted model, deploy
tests/                one folder for each phase of the implementation plan
docs/                 requirements, this document, architecture, implementation plan, test results
```

- `npm run build` copies each site, the runtime and the fonts into `dist/<site>/`, then runs the challenge's own `build_network.mjs` to write the network and bridge files. `dist/` is not committed.
- `npm run supplier` builds one supplier's site from the kit and its facts, and refuses facts that give an answer nobody can use, or that were last reviewed over a year ago.
- The five company sites are built from `kit/`, so our own sites prove that the kit works. Each has its own `brand.css`, and nothing else of its own but its facts. They don't use Fallback's look on purpose, so that nobody mistakes one company for another (QR-25).
- The build writes each company's facts into its page as plain words. It also puts two things into Fallback's page: the ready-made drill as a sentence, and a list of every script the page starts with. Without them a phone fetched the scripts in a chain, and the main text came after 3.1 seconds instead of 0.9.
- `vendor/` is never edited. A test compares it with recorded checksums.

## 5. Parts and their interfaces

### In the Fallback page

The [architecture](architecture.md) describes each part and the workflow in full.

| Module | Does | Must not |
|---|---|---|
| `judge.js` | Works out the verdict from section 8 of the requirements | Use the clock, network, page or a model |
| `plan.js` | Says which companies to ask next | The same |
| `host.js` | Checks addresses and compares names | The same |
| `main.js` | Connects all the parts. No other file knows them all | Hold any state |
| `drill.js` | Holds the drill's state, from the first card to the last answer | Decide a verdict |
| `challenges.js` | Holds the note, the running challenge and every doubt | Touch a verdict, or close a doubt without a click |
| `ask.js` | Asks one host over the bridge, with a 20-second limit | Trust what comes back |
| `reply.js` | Checks a reply's size (8 KB) and format before anything uses it | Repair a bad answer |
| `answer.js` | Checks that the answer matches this drill's question, and reads what it says | The same |
| `reading.js` | Turns what the user typed into an answer, and puts it in only where a company gave no usable one | Replace a real answer |
| `view.js` | Draws cards, progress and the verdict as plain text | Insert supplier text as HTML |
| `own-company.js` | The box where the user pastes the address of a supplier or a failure of their own | Contact it before its card is approved |
| `reading-view.js` | The "Enter what you know" form | Send anything anywhere |
| `challenge-view.js` | Draws the challenge panel under the verdict | Keep state of its own |
| `dom.js` | Makes the page's elements, for every file that draws | Set anything as HTML |
| `shell.js` | Opens tabs, closes the side bar, marks the step on screen, and repeats the verdict in the bar | Know how a drill works |
| `words.js` | Turns the verdict's codes into sentences | Leave a code without one |
| `site-actions.js` | Gives the assistant its page actions: `read_result` and `run_drill` | Apply anything without a click |
| `proposal.js` | Turns what the assistant asked for into a drill the page offers, and writes the sentence the assistant answers with | Pick the closest company when none matches |
| `suggestion-view.js` | Draws the suggested drill above the chat, with what it would change | Start it without a click |
| `suggestions.js` | Passes a suggestion from the assistant's action to the page | Hold anything |
| `choices.js` | The failures and suppliers the page offers, for the page and for other sites | List a company with no site, except Cloud X |
| `assistant.js` | Loads the runtime late, starts challenges in it, and deletes a visitor's key | Edit the runtime |
| `challenge.js` | Fills and empties the links, replaces the runtime's prompts, pins the replies | Change the verdict |
| `recording.js` | Plays the recorded challenge, labelled, in a panel of its own | Contact anyone, or touch the visitor's drill |
| `saved.js` | Keeps the finished drill and the user's readings in the tab for a sign-in, and checks what comes back | Trust a saved verdict |
| `guard.js` | Stands in front of `fetch` during a challenge: who can be reached, 16 model calls, 90 seconds | Let anything through once it has stopped |
| `challenge-facts.js` | Picks whom to challenge, and cuts the result down to short facts for our agents | Pass on a supplier's free text |
| `result-store.js` | Holds what `read_result` may show. The page writes it and the agents' action reads it | Hold anything else |

`judge.js`, `plan.js`, `answer.js`, `reading.js` and `host.js` have no browser code in them, so Node tests, the checker and the page all run the same files.

**The verdict function**

```js
judge({ question, main, backup, answers })
// question: { drill, failure, failure_name, lasts_minutes, accept_minutes, today }
// main, backup: company IDs. What-ifs and plans add an input each, if they are built
// answers: company ID -> answer, or { missing: "not asked" | "no answer" | "no format" | "invalid" }
// a user's own reading is an answer with from: "user". A company's reply never keeps that field
// question.today: "2026-12-23", passed in so that the same input always gives the same result
//
// returns { verdict, reasons, condition, based_on, unchecked, if_up, shared, ask_next, warnings, readings_used }
// reasons: { main, backup }, each { status, reason, disagrees }. disagrees: who says otherwise, and for how long
// condition: for a "not_known", { verdict, companies }: the result if those silent companies stay up (BR-15), or null
// unchecked: { company, needs }: a needed company lists one that gave no usable answer
// if_up: those of them that a "holds" or "not_needed" hangs on, because nothing can take their place (BR-21)
// verdict: "holds" | "not_needed" | "fails_too" | "dont_count" | "not_known"
```

**A drill's states:** `setup`, `card`, `asking`, `done`. The user can cancel a card or an ask and get the earlier verdict back. A new question gets a new ID, and every run has its own number. A result from any run but the current one is dropped.

**Page actions for the assistant**

| Action | Input | Returns |
|---|---|---|
| `run_drill` (FR-07) | `company_that_fails`, `main_supplier` and `backup_supplier`, each "unchanged" if the visitor didn't say. If they gave them, `lasts_minutes` and `longest_downtime_user_accepts_minutes` | At once: `status`, and `tell_the_visitor`, the sentence to answer with. The status is "waiting for the visitor" when a card is up. It is "not shown" when the failure isn't on the list, the drill can't start, a card waits, companies are being asked or a challenge runs |
| `read_result` | Nothing | The current state, and the verdict once there is one |

**What we learned about `run_drill`** from the real model, on 26 December:
- **It names no company in its description.** When it did, the lead credited one company with another's words in 1 of 5 challenges. Code matches the names instead.
- **The three companies are required.** When the model could leave one out, it filed the company that fails as a supplier.
- **Code writes the answer.** Left to phrase it, the model dropped a company from the list it was given.
- **It takes no note about the user's set-up,** though the first design had one. A model retelling "60,000 codes an hour" could change the number, so the visitor types it.

**Actions for other sites** (FR-56), in `bridge/bridge-actions.js` on Fallback's own bridge, read-only and open to every site:

| Action | Input | Returns |
|---|---|---|
| `list_failures` | Nothing | The failures a drill can use, each with its host and name, and the lengths offered |
| `explain_format` | Nothing | The format's version, the addresses of its schema and guide, and what each of the five answers means |

### On every supplier site

| Item | Detail |
|---|---|
| `answer_drill` | Read-only action, open to every site (`callerOrigins: ["*"]`). Input: drill ID, failure, length in minutes. Output: one answer as in [section 6.4 of the architecture](architecture.md#64-an-answer) |
| `facts.json` | The only file a supplier edits for drills: service, plan, where it runs, basis, review date, needs, the answer for each failure, and facts for its agent |
| The supplier's agent | One agent with facts the format has no field for, such as "new standby customers can send up to 10,000 codes an hour. We can add more within the hour, if our telecom has room", and a chat panel on the supplier's own page. The challenge's checker needs the panel |

The accepted downtime is never sent to a supplier. It is the user's own business, and knowing it would let a supplier shape its answer.

### Addresses

- A pasted address must use `https`. Plain `http` is accepted only for `.localhost` names during development.
- The page says what is wrong with an address it can't use: it's empty, isn't an address, isn't `https`, or isn't public.
- The failure can't be one of the two suppliers. That drill would only ask whether a company works while it is down.
- The page keeps only the host. Once the visitor approves, it reads that site's manifest to see whether it answers drills.

### Checker

`node checker/check.mjs https://supplier.example` asks the site each built-in failure and prints what is wrong and how to fix it. Add more addresses to ask about other companies too. It also asks about the companies the answers say they need.

- **It runs the page's own files in a real browser,** because an answer comes from code on the supplier's page. So it can't accept what a drill would refuse, and the supplier's code stays in the browser's sandbox.
- **It asks once more with the clock moved on 40 days.** A review date that moves was never typed by a person, so it fails.
- **It warns, without failing,** when an answer contradicts its own list, lists no company, or doesn't say where the service runs.
- **It exits with** 0 when every answer can be used, 1 when one can't, and 2 when it couldn't check. So a supplier can run it automatically.

## 6. Models

### Choice

| Role | Model | Cost | Licence |
|---|---|---|---|
| **Default** | `@cf/google/gemma-4-26b-a4b-it`, on Cloudflare Workers AI, through our proxy | 0 for everyone. No key or sign-in | Apache-2.0 |
| **First backup** | `google/gemma-4-26b-a4b-it:free`, at Vaaya, through our proxy | 0 | Apache-2.0 |
| **Second backup** | `qwen/qwen3.8-27b`, at Groq, through our proxy | 0 | Apache-2.0 |
| **Last backup** | `@cf/zai-org/glm-4.7-flash`, on Cloudflare Workers AI | 0 | MIT |
| **Visitor's own account, free** | `google/gemma-4-31b-it:free`, on OpenRouter | 0. 20 requests a minute and 50 a day, so about four challenges | Apache-2.0 |
| **Visitor's own key, paid** | Any model on Otari or another OpenAI-compatible provider | The visitor's own credit | Varies |
| **Fully local, for development** | Gemma 4 E4B, on Ollama | 0 | Apache-2.0 |

**Why Workers AI is the default**
- **Nobody pays.** Judges and visitors need nothing, and we need only the free Cloudflare account that hosts the sites.
- **Gemma and GLM are on its free plan.** Cloudflare named both as free when it [moved three large models to the paid plan](https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/) in July 2026.
- **Both can call tools,** which the challenge needs. Whether they do it reliably through the runtime is **untested**.
- **Capacity.** One challenge that asks two companies uses 100 to 145 of the 10,000 daily units on Gemma, measured on 27 December. That is 70 to 100 challenges a day for everyone. Cloudflare's documents say that the allowance returns at 00:00 UTC. On 28 December it was still gone at 04:30 UTC, so the page promises no time.
- **The backups were tried on 30 December.** Qwen at Groq finished five of five challenges, in 14 to 52 seconds. Vaaya finished five of eight, in 20 to 28 seconds. The other three passed its limit for a minute, because we ran them too close together. A free Google key finished one of five and OpenRouter none, both because they were busy. [Every run is published](../trials/README.md#backup-providers-30-december-2026).

**Will it last until judging ends on 19 January?** Probably, but nobody guarantees it. As of 23 December, Cloudflare's [notices](https://developers.cloudflare.com/changelog/product/workers-ai/) list neither model for retirement, and the last round of retirements, in November, recommended this Gemma as a replacement. That round gave only 15 days' notice, and it retired a model that July's notice had listed as free. So we have a stand-in, and read the notices on 2, 8 and 15 January.

**Rule for choosing.** On 27 December, Gemma and GLM each get five challenges from a bare page, through the proxy. A model passes if at least four finish and ask about the right gap. If both pass, Gemma is the default, because it was the one Cloudflare recommended. If only GLM passes, they swap. If neither passes, OpenRouter's free Gemma gets the same test on our own account. If that passes, visitors need a free OpenRouter account for a live challenge, and the recording carries the demo for everyone else. If nothing passes, the gate has failed. The chosen default then gets the full 20 runs (QR-02) by 2 January, on a day of its own, because they use about 4,100 units. People report Gemma 4 leaking its reasoning into replies and breaking tool calls on Google's own endpoint, so we check for both.

**What we turned down**

| Option | Why not |
|---|---|
| Otari as the default | The visitor pays, and the challenge's free credits are gone. It stays as the choice for people who have an account |
| A free Google AI Studio key | Google's terms allow only paid services for an app offered in the EEA, Switzerland and the UK, and our main user is a European bank |
| Groq's free plan as the default | 8,000 tokens a minute, and one challenge needs about 11,000. It works as a backup, one challenge at a time, because the proxy waits when Groq asks it to |
| Cerebras | A trial credit that needs a payment method and expires in 30 days |
| `z-ai/glm-5.3:free` on OpenRouter | It is due to end on 7 January, before judging |

### Keeping calls small

| Limit | Value |
|---|---|
| Input to any one model call | About 1,600 tokens on average, 2,500 at most |
| Each agent's instructions | 5,000 characters or fewer. The challenge's build script warns above that |
| Chat history sent to the challenger | None. It gets the result and the user's own notes only |
| A company agent's reply | 120 words or fewer |
| Calls in one challenge | About 11: the lead, the challenger's seven steps, the two companies' agents, and the lead's summary. The page stops it at 16 |

### Terms to respect

- **Default model.** Cloudflare says Workers AI [keeps no inputs or outputs](https://developers.cloudflare.com/workers-ai/platform/data-usage/) of a normal request and doesn't train on them. We haven't checked its terms for limits by country.
- **Free keys elsewhere may share data.** The key panel tells visitors not to type anything confidential.
- **Google keys.** The runtime's panel also offers Google. Beside it we say that people in the EEA, Switzerland and the UK need a paid key, because of the [Gemini API terms](https://ai.google.dev/gemini-api/terms). We can't check which kind someone pastes. The panel suggests Gemini 3.8 Flash, which allows about 20 requests a day on a free key (a third-party figure), so our page suggests Flash-Lite instead. This works without editing the runtime.
- **Deleting a key.** The runtime's own "Delete setup" leaves the key working in that tab. So the page hides that button and has its own, which removes every copy and loads the page again.

A bank would use a paid key or its own model endpoint, not a free service. We say this openly.

### The free model proxy

It follows the pattern in the challenge's own hosting guide (FR-67). Drills, changes and verdicts don't use it.

| Item | Choice |
|---|---|
| Where | One Cloudflare Worker on the free plan, on its own host. It reaches Cloudflare's models through a binding, with no key. The keys of Vaaya and Groq are secrets of the Worker |
| Manifest | On all six sites, `llm_router.base_url` is the proxy, `publisher_funded` is true, and `byok_router` is Otari. The runtime never sends a visitor's key to `base_url` |
| Requests it accepts | Our six origins, the one model named in the network files, a capped size, and messages with only text, from the four roles of a chat. It drops any `Authorization` header and sets the output cap itself |
| Order | Gemma at Cloudflare, Gemma at Vaaya, Qwen at Groq, GLM at Cloudflare. One for each challenge and each chat message (FR-100) |
| Limits | 1,500 units a day for each visitor at all providers together, 15% of Cloudflare's 10,000 (about 12 challenges), three times that for a large IPv6 network (a /48), and what the providers give a day for everyone. A request can be 16 KB, and a reply 500 tokens |
| Counting | One SQLite-backed Durable Object, a small Cloudflare store that is [on the free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/). It keeps the units used by each visitor's scrambled address for one day, and no chat text |
| Before a challenge | The page asks for a ticket (`POST /v1/challenge`). It sets 240 units aside for up to 16 calls and 10 minutes. The answer names the provider that will run it. With less left there is no ticket, and the answer says whether it is the visitor's limit or everyone's. After a failure the page asks again with `?skip=` and the providers that failed. Afterwards the page gives the ticket back (`DELETE /v1/challenge`), and the rest returns to the visitor ([D-10](architecture.md#d-10-how-the-free-allowance-is-shared)) |
| When it runs out | Status 200 and a chat reply that says whose limit it is and offers the visitor's own key, as the organisers advise, plus a header that tells the page to stop a running challenge. We use 200 because the challenge's checker treats a 429 as a router that is down |
| When the model fails | One more try, if nothing has been sent back yet. Then a chat message goes to the next provider, and a challenge starts again there. A provider has 25 seconds to begin its reply, and is then told to stop |
| Money at risk | None. There is no paid plan behind it |

For our own 20-run test we use a test copy without the per-visitor limit. It shares the same daily units, so we run no tests on it while judging is open.

If no live challenge can run, the page says whose limit is used up and how to use a key, promises no time for everyone's (QR-47), lists what to ask next (FR-65), and offers the recorded challenge (FR-66).

## 7. Agents

| Agent | Site | Tools | Instructions in short |
|---|---|---|---|
| **Lead** | Fallback | `read_result`, `run_drill`, the challenger (which can contact nobody outside a challenge) and the reader | Explain results. Hand over a challenge or a pasted list, then say only "Done", because code writes what was found. Never state a verdict that `read_result` didn't give. Pass a worry to `run_drill` once, and answer with the sentence it returns |
| **Challenger** | Fallback | `read_result`, `split_note`, `follow_up`, `report_findings`, and up to two partners: a supplier from this drill and one company it needs | Split the note into needs. Send the supplier the question that code wrote. If the reply depends on a company behind, name it with `follow_up` and ask it what is still missing, without naming the supplier. Report a status and the company's own words for each need, then say only "Done". Code writes the summary, and sets every status ([D-7](architecture.md#d-7-how-a-challenge-covers-every-need)) |
| **Reader** | Fallback | `read_pasted_list`, `suggest_companies`. It can reach nobody | Pick the companies out of a list that the visitor pasted. Never add one that the text doesn't name. The visitor confirms each one |
| **A company's agent** | Each company site | The facts in its instructions. On its own page also `read_drill_answers`, because the challenge's checker fails a site whose agent has no tool. Another site's challenge doesn't get it, which saves a model call | Answer from the facts. Say what the answer depends on. Say "I don't know" when the facts don't cover it |

- Networks are written in the Neuro SAN HOCON format the challenge uses, and published as JSON.
- Fallback's `peer_policy` is `open` and its challenger has two link slots, so that any supplier can be pasted (C-06). The build expects five of the challenge builder's warnings, each listed with its reason in `scripts/build.js`, such as those about slots and open policy. It stops on any other. Suppliers' policies are `closed`. Fallback's manifest also lists the five company sites in `allowed_peers`. The runtime ignores that list when the policy is open, so it changes nothing for a visitor, but it shows people and tools which sites are connected (CR-01).
- All instructions are public, so they hold no secrets (C-09).

## 8. Hosting and security headers

**Cloudflare Pages, one project per site.** Each gets its own `name.pages.dev` host, which C-05 needs. GitHub Pages was turned down because all our sites would share one origin and it can't send custom headers. Cloudflare now steers new projects to Workers, but Pages is still supported and gives cleaner host names.

Each site has a `_headers` file:

| Path | Header |
|---|---|
| All pages | The policy below, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` |
| `/bridge/*` | The policy without `frame-ancestors`, because other sites must be able to frame it. No `X-Frame-Options` |
| `/bridge/action-bridge*`, on the company sites | A `Link` header that lists every file the page will load |
| `/runtime/sandbox-worker.js` | The stricter policy the runtime's guide gives |
| Public JSON files | `Access-Control-Allow-Origin: *` |

```text
default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data:; font-src 'self'; worker-src 'self';
connect-src 'self' https:; frame-src https:;
base-uri 'none'; form-action 'none'; frame-ancestors 'none';
require-trusted-types-for 'script'; trusted-types agentify-website
```

- Cloudflare joins repeated headers, so the narrower rules come last and first remove the broad one with `! Content-Security-Policy`.
- The `Link` header is there for speed (QR-11). Each file the bridge page loads only names the next, so a browser would fetch them one by one. The list is in a header because the page itself belongs to the runtime and is never edited. A test fails when the list and the files differ. We never fetch anything from a company before its card is approved.
- `style-src` needs `'unsafe-inline'` because the runtime adds its own styles.
- `connect-src` and `frame-src` allow any `https` site on Fallback, because a user can paste any supplier. That also blocks a model on the visitor's own computer, and the page says so before it sends anything (FR-44). Suppliers' sites use `frame-src 'none'`.
- Every site needs a `404.html`. Without one, Cloudflare returns the home page for a missing file, and a site without the format would look broken instead of getting the FR-53 message.

## 9. Security

| Threat | Defence |
|---|---|
| A supplier sends code or markup | It is shown as text only. The policy blocks inline and outside scripts |
| A supplier's text tries to instruct our agents | Drills use no model. In a challenge, the reply can't change a verdict or skip an approval card |
| A supplier's agent network tries to contact others or run up model calls | The page guards `fetch` during a challenge: our site, the companies approved so far and the model provider only, no redirects, 16 model calls, 90 seconds |
| A supplier answers for another company | The page files each answer under the host it asked |
| A supplier lists a false telecom that it controls | A company with a borrowed name, or on the supplier's own site, confirms nothing. One with a new name still counts, and a line under the headline says that only the supplier names it ([D-8](architecture.md#d-8-how-far-a-suppliers-witness-is-trusted)) |
| The user's own reading leaks which suppliers a firm uses | It stays in the page and in that tab's `sessionStorage`, which no other site can read and which is gone when the tab closes. It is never sent to a supplier. The assistant's model provider sees it only if the user opens the chat, and the page says so first |
| The second question tells a telecom who relies on it | The page refuses a question that contains the supplier's name or host |
| Someone drains the free model proxy | A daily limit for each visitor, and no paid plan. The limit goes by cost, so one address gets at most 15% of Cloudflare's day (QR-38). Seven IPv4 addresses or three large IPv6 networks could use that up, and then two other providers take over. Visitors' own keys and the recording still work |
| A user mistakes their own reading for the supplier's word | The headline starts "On your own reading" and never says plain "holds" |
| A supplier hangs or sends too much | 20-second limit; answers over 8 KB are dropped |
| An old answer is reused | It must match the drill ID, failure and length, and be under 365 days old |
| The visitor's key is stolen | Only our own scripts run on the page. The key goes to the chosen provider and is never sent to a supplier |
| A dependency is tampered with | Exact versions, a lockfile, checksums on `vendor/`, and GitHub Actions pinned to commits |

**What remains.** The key sits in the browser's storage, and the policy allows connections to any `https` site. If someone did get a script onto the page, it could send the key away. The script rules are the defence. The key panel suggests a key with a small spending limit, or a free one with no billing.

**Our own secrets** are the proxy's access to Workers AI (a Cloudflare binding, so there is no key to leak), the keys of Vaaya and Groq, and the sign-in to Cloudflare for deploys. The two keys are secrets of the Worker, which nobody can read back. The proxy sends each only to its own company, follows no redirect with it, and logs only the code of an error. The sign-in stays on the computer that deploys, limited to what we deploy. Neither the repo nor GitHub holds a secret.

## 10. When things go wrong

| Failure | What the visitor gets |
|---|---|
| A company's site is down or slow | "No answer" after 20 seconds, and the drill finishes |
| A site has no drill answers | "This site doesn't answer drills yet" |
| An answer is malformed, out of date or for another question | It is not used, with the reason shown |
| The runtime fails to load | Drills still work, because they load only the bridge code (QR-03) |
| The key is missing, refused or over its limit | What happened, how to fix it, that drills still work, and the recorded challenge |
| The supplier's agent doesn't reply in a challenge | "No reply", and the question joins what to ask next |
| The free model proxy is down or used up | A message and the recording. Drills and visitors' own keys aren't affected |
| The default model is retired, refused or used up | The next provider takes over (FR-100), and the page shows which model answered, and where |
| Cloudflare is down | All six sites are down. We accept this for a demo |

The only automatic retry is one more try at opening a bridge, inside the same 20 seconds. The user can run the drill again, and it costs nothing.

## 11. Look, speed and accessibility

- The page is a side bar and a panel, from edge to edge, with thin lines between them. The side bar holds the name, five tabs (About, Drill, Assistant, How it works, Proof), two tools (Compare contracts, Your AI key) and, at the bottom, the button that closes it to icons. Below 760 px it is a row of the five tabs at the bottom, and the key moves to the bar.
- The panel scrolls under a fixed bar, which is slightly see-through. On the Drill tab the bar shows the six steps, with a link to each one that is there (FR-103). On another tab it shows what the drill waits for, or its verdict, so the verdict always stands above the chat (FR-25). There are no accounts (QR-34).
- Inside the panel, the drill is one path from top to bottom. Each step is a card as wide as the panel, with its parts side by side when there is room and below each other when there isn't. It follows the panel's width, not the window's, because the side bar changes it.
- The page is plain `#FBFBFB` or `#121212`, with icons in the other one and the logo's orange as the accent.
- The verdict is a heading with a word and a shape, never colour alone. It sits in a live region so that screen readers announce it.
- Approval cards sit inside the page and take focus when they appear. Their title and buttons are then in view together, if the screen has room for both. They don't block the page, so the other tabs stay usable.
- Each site has its own colours, type and layout. The parts that belong to the kit behave the same.
- The runtime is 2.1 MB on disk, so it loads after the page is usable. Drill code loads first and doesn't wait for it.
- Motion is off when the visitor's system asks for less.

## 12. Tests

The [implementation plan](implementation-plan.md) lists every test by phase, with an ID and the requirements it proves. This table is the overview by kind.

| Layer | What it proves | Requirements | When |
|---|---|---|---|
| Unit | Verdict rules, answer checks, name matching, age, plans, own readings | FR-20, FR-21, FR-58, BR-1 to BR-16 | Every push |
| Known-answer set | At least 50 cases, with no false "holds" | QR-01 | Every push |
| Random drills against a simulated truth | No wrong verdict when companies tell the truth and go down only because of companies they list. The order of answers never matters | QR-01, BR-1, BR-11, FR-21 | Every push |
| Hostile supplier network | The guard blocks other hosts, and a broken bridge can't hang a challenge | QR-32, C-14 | Every push |
| Asking less never earns a "holds" or a "not needed" | Untick each company in turn in every random drill with true answers | BR-14 | Every push |
| Conditions on a "not known" | In random drills with true answers, whenever the named companies stay up, the result named in the condition is right | FR-29, BR-15 | Every push |
| Coming back from a sign-in | A finished drill, its note, readings and open doubts survive a full-page redirect | FR-42 | Every push |
| Silent companies | The table of useful verdicts comes out the same from the committed seeds | Section 3.2 of the requirements | When the rules change |
| Browser, all six sites | Drills, refusals, time limits, two backups side by side, a hostile supplier, a pasted site | FR-10 to FR-33, FR-52, FR-53, QR-32 | Every push |
| Browser engines, 320 to 1920 px | The main drill works in Chromium and Firefox. WebKit, which Safari uses, isn't run | QR-20, QR-24, QR-27, QR-28 | Every push |
| Accessibility | No serious findings in any state of the page or on any site. Text that the checker can't judge counts as a finding, or it would skip everything on glass | QR-21 | Every push, plus a manual pass |
| Speed | Loading, layout shift, response time and time to the verdict on a phone profile. The fastest of three runs counts, because other work on the same computer can only slow one down | QR-10, QR-11 | Every push |
| Challenger outside a challenge | Ordinary chat that reaches it contacts nobody | FR-64 | Every push |
| Recording | It matches the supplier's current facts and plays without a key | FR-66 | Every push |
| Real model | 20 runs over four set-up notes, through a test copy of the proxy, on the free allowance. A person starts the script and reads the questions asked | QR-02, QR-12 | By hand, before each gate |
| A visitor's key never reaches the proxy | A hostile manifest or setting can't send it there | QR-30 | Every push |
| The proxy's limits | It refuses other origins, models and large requests. A used-up reply stops a challenge and is never pinned as a company's words | FR-67 | Every push |
| Small and large models | Five challenges each on a model of about 4B and a larger one, results published | QR-05 | The larger one, GPT-OSS 120B, ran on 30 December. The small one hasn't run |
| Challenge checker | PASS on all six live sites | CR-01 | After each deploy |

A scripted model stands in for the real one in automatic browser tests, so they are free and repeatable.

## 13. Running, deploying and watching

**Locally.** `npm ci`, then `npm run dev`. One Node server serves all six sites on one port as `fallback.localhost`, `telecom-t.localhost` and so on, so they are separate origins just as they are live. It sends the headers from each `_headers` file, with `http` allowed. The challenge's checker accepts only plain `localhost`, so it checks one site at a time. WebKit on Windows may not resolve `.localhost` names (**untested**), so those tests run in GitHub Actions.

**On every push,** GitHub Actions runs format, lint, types, unit tests, the known-answer set, the build and the browser tests.

**Deploys are by hand,** with `npm run deploy`. It stops if the account doesn't have the projects in `sites/hosts.json`. Then it goes in this order: the proxy first, then the companies, and Fallback last. GitHub holds no Cloudflare token, so nothing in a public repo can deploy. A live drill is then run in Chrome and Firefox. To undo a bad deploy, roll back to the previous one in Cloudflare's dashboard.

**Watching.** UptimeRobot checks each site's manifest and the proxy's `/health` every 5 minutes, and sends an email if one fails (QR-04). The proxy refuses everyone but our sites, so without `/health` it would always look down. GitHub's scheduled jobs were turned down for this because they can run late.

**Licence.** Apache-2.0 for our code, the same as the runtime. `NOTICE` lists every third-party part.

## 14. What still has to be tested

**Already checked on 23 December 2026,** in Chrome on local addresses, with throwaway scripts:
- The unmodified runtime starts under a policy matching section 8, with nothing blocked.
- With that policy adapted for local `http`, the page got exact answers from two other origins in about 0.2 to 0.3 seconds each. It also spotted a site without the format and cut off one that hung.
- The bridge still works when the host redirects `action-bridge.html` to `action-bridge`, as Cloudflare Pages does.
- The schema checker runs under the policy.
- Google, OpenRouter, Groq and Otari all accept calls made directly from a browser.

**To test by 27 December**

| Question | Pass | If it fails |
|---|---|---|
| Do drills work on real Cloudflare hosts, in three browser engines? | Exact answers from three companies | Read each supplier's answers from a public file |
| Does the challenger get a reply from a supplier's agent, then from its telecom's? | Both within 90 seconds in at least 4 of 5 runs, not counting the cards | Ask one question. If that fails too, rethink what the agents do |
| Is a free Workers AI model reliable enough? | At least 4 of 5 runs finish and ask about the right gap, on Gemma or GLM | Try OpenRouter's free Gemma. If the gap is the problem, shorten the challenger's choices to three named kinds |
| How much of the daily allowance does one challenge use? | Under 330 units, which gives at least 30 a day | Switch the model's reasoning off, shorten the instructions, or use GLM |
| Does the runtime stream through the proxy unchanged, and does the challenge's checker accept a site-paid model? | Both, with no key set | Follow the hosting guide's 429 reply, or make the visitor's own key the default |
| Are the token and call estimates right? | Under 15,000 input tokens for a challenge | Shorten the instructions |
| Does a drill survive the Otari sign-in? | The same verdict and note are there afterwards | Ask for the connection before the drill |
| Is the runtime light enough on a phone? | QR-10 passes | Load the assistant only when the user opens it |

## 15. Accounts and set-up needed

| What | Why | When |
|---|---|---|
| Free Cloudflare account, and an API token limited to what we deploy | Hosting and deploys. The same account runs the free model proxy, so the token also needs Workers and Workers AI. No payment method | Before the 27 December test |
| Free OpenRouter account, with no billing | The fallback model test | Before the 27 December test |
| Otari account. No credit needed | Testing the sign-in redirect, and CR-08 | By the 2 January gate |
| The GitHub repo made public | QR-40 and free automatic checks | 28 December |
| Free UptimeRobot account | Uptime alerts | When the sites are live |
| Names and host names for the five made-up companies, checked with a web search | Hosts are hard to change once shared | Before the first deploy |
