# Fallback: technical specification

Version 1.1, 2026-12-23. Status: draft for approval. Version 1.1 matches the [architecture](architecture.md) after its review.

This document says what Fallback is built with. The [requirements](requirements.md) say what it must do, and the [architecture](architecture.md) shows how the parts work together and why the main choices were made. If they disagree, the requirements win. Codes such as FR-12 point to the requirements.

Items marked **untested** are assumptions. Section 14 says how and when each is tested.

## 1. Summary

- Five static websites and no server of our own. All product code runs in the visitor's browser.
- Plain HTML, CSS and JavaScript, with no framework. The agents run on the challenge's own browser runtime, unchanged.
- One plain function works out the verdict. No model is involved, so drills are free and need no key.
- Models are used only for the assistant and the challenger. The visitor brings a key, and a free Google AI Studio key is enough.
- Target running cost: zero. Everything we ship is open source. The hosting, code hosting and default model are free services, not open source.

## 2. How it fits together

```mermaid
flowchart LR
  subgraph B["Visitor's browser"]
    P["Fallback page<br/>drill, verdict, approval cards"]
    A["Lead and challenger agents"]
  end
  M["Main supplier site"]
  K["Backup supplier site"]
  T["Telecom T site"]
  U["Telecom U site"]
  G["Model provider<br/>visitor's own key"]
  P -- answer_drill --> M
  P -- answer_drill --> K
  P -- answer_drill --> T
  P -. after a change .-> U
  A -- "run_drill, read_result" --> P
  A -. "asks the supplier's own agent" .-> K
  A --> G
```

**A drill (no model)**
1. The user picks a failure, its length and the downtime they can accept, then approves the first card.
2. The page opens each supplier's bridge in a hidden frame and calls `answer_drill`. Each call stops after 20 seconds.
3. If a supplier says it will be up in time, a second card lists the companies it needs. The page asks the approved ones.
4. The verdict function runs once every approved company has answered or run out of time.

**A challenge (uses a model)**
1. The user presses "Challenge this verdict". The page points the challenger at a supplier from this drill and sends a new message.
2. The challenger picks the biggest gap and writes one question. Our own card shows it in full and asks for approval.
3. The supplier's own agent, loaded from the supplier's site, answers.
4. The page pins the reply beside the verdict, marked "said in chat, not counted".

## 3. Technology stack

Versions are the latest on 23 December 2026. We pin exact versions and commit the lockfile.

### What the visitor's browser runs

| Part | Choice | Licence | Why this | Turned down |
|---|---|---|---|---|
| Pages | HTML, CSS, JavaScript modules | - | The challenge asks for open web technologies. One page and five small sites don't need a framework | React, Vue, Svelte: more to download and a build step, with no requirement behind it |
| Agent runtime | `agentify-website` runtime from the challenge repo, commit `6d14439`, unchanged | Apache-2.0 | It is the challenge's own runtime, so linking and consent work as judges expect | Writing our own: no time, and a risk to CR-01 |
| Cross-site calls | The runtime's action bridge (`action-transport.js`) | Apache-2.0 | Exact answers, with no model in between | Agents carrying answers ([D-2](architecture.md#d-2-where-the-verdict-is-worked-out)) |
| Answer format | JSON Schema, draft 2020-12 | - | An open standard that any supplier can use | A format of our own with no schema |
| Schema check | `@cfworker/json-schema` 4.1.9, copied into the repo | MIT | Runs under our security policy | Ajv: it generates code at run time, which the policy blocks |
| Type | Kerf for Fallback, system fonts for the suppliers | OFL-1.1 | Free to ship, and helps the sites look like separate organisations (QR-25) | Hosted web fonts: QR-34 bans third-party loads |

There is no database, login, server or analytics. The runtime keeps the visitor's key in their browser.

### What we use to build and test

None of this reaches the visitor.

| Job | Tool | Licence |
|---|---|---|
| Scripts and local server | Node.js 26 LTS | MIT |
| Type checking of plain JavaScript, through JSDoc comments | TypeScript 7.1.2 | Apache-2.0 |
| Formatting and linting | Biome 2.6.12 | MIT or Apache-2.0 |
| Unit tests | `node:test`, built into Node | MIT |
| Random-input tests of the verdict rules | fast-check 5.0.1 | MIT |
| Browser tests in Chromium, Firefox and WebKit | Playwright 1.66.1 | Apache-2.0 |
| Accessibility checks | `@axe-core/playwright` 4.14.1 | MPL-2.0 |
| Page speed | Lighthouse CI 0.18.0 | Apache-2.0 |
| Challenge rules | `check_site.mjs` from the challenge repo | Apache-2.0 |
| Deploys | Wrangler 4.177.0 | MIT or Apache-2.0 |
| Video | OBS Studio | GPL-2.0 or later |

### Services

| Service | Used for | Free limit that matters | Cost |
|---|---|---|---|
| [Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) | Hosting the five sites | Unlimited static requests, 500 builds a month, 20,000 files a site | 0 |
| GitHub and GitHub Actions | Code and automatic checks | Free on standard runners while the repo is public | 0 |
| [UptimeRobot](https://uptimerobot.com/pricing/) | Uptime alerts | 50 monitors, one check every 5 minutes | 0 |
| Google AI Studio | Default models | See section 6 | 0 |

## 4. Repository layout

```text
sites/
  fallback/           the product: page, drill runner, verdict, agents
  main-supplier/      made-up company
  backup-supplier/    made-up company
  telecom-t/          made-up company
  telecom-u/          made-up company
format/               schema, written guide, one example per kind of answer
kit/                  what a supplier copies, plus its README
checker/              command that tests a supplier's answers
cases/                the known-answer set (QR-01)
vendor/               challenge runtime and schema checker, unchanged, with licences
scripts/              build, local server, deploy
tests/                unit and browser tests
docs/                 requirements, this document, architecture, test results
```

- `npm run build` copies each site, the runtime and the fonts into `dist/<site>/`, then runs the challenge's own `build_network.mjs` to write the network and bridge files. `dist/` is not committed.
- The four supplier sites are built from `kit/`, so our own sites prove that the kit works.
- `vendor/` is never edited. A test compares it with recorded checksums.

## 5. Parts and their interfaces

### In the Fallback page

The [architecture](architecture.md) describes each part and the workflow in full.

| Module | Does | Must not |
|---|---|---|
| `judge.js` | Works out the verdict from section 8 of the requirements | Use the clock, network, page or a model |
| `plan.js` | Says which companies to ask next | The same |
| `host.js` | Checks addresses and compares names | The same |
| `drill.js` | Holds the drill's state, from the first card to the last answer | Decide a verdict |
| `ask.js` | Asks one host over the bridge, with a 20-second limit | Trust what comes back |
| `answer.js` | Checks size (8 KB), format, and that the answer matches this drill's question | Repair a bad answer |
| `view.js` | Draws cards, progress and the verdict as plain text | Insert supplier text as HTML |
| `site-actions.js` | Gives the assistant its page actions | Apply anything without a click |
| `assistant.js` | Loads the runtime late, sets the default model, replaces its prompts | Edit the runtime |
| `challenge.js` | Resets the link, guards the challenge, pins the reply | Change the verdict |

`judge.js`, `plan.js`, `answer.js` and `host.js` have no browser code in them, so Node tests, the checker and the page all run the same files.

**The verdict function**

```js
judge({ question, main, backup, answers, whatIf })
// question: { drill, failure, failure_name, lasts_minutes, accept_minutes, today }
// main, backup: host names. whatIf: host -> changed needs
// answers: host -> checked answer, or { missing: "not asked" | "no answer" | "no format" | "invalid" }
// question.today: "2026-12-23", passed in so that the same input always gives the same result
//
// returns { verdict, would, reasons, based_on, shared, ask_next, warnings }
// verdict: "holds" | "not_needed" | "fails_too" | "not_known"
```

**A drill's states:** `setup`, `card`, `asking`, `done`. The user can cancel a card or an ask and get the earlier verdict back. A new question gets a new ID, and every run has its own number. A result from any run but the current one is dropped.

**Page actions for the assistant**

| Action | Input | Returns |
|---|---|---|
| `run_drill` | Failure from the published list, length, accepted downtime, suppliers, changed needs, a note about the user's set-up. Anything left out keeps its current value | At once: "waiting for your approval", with the question as the page understood it. Or "busy" while a card waits, companies are being asked or a challenge runs |
| `read_result` | Nothing | The current state, and the verdict once there is one |

### On every supplier site

| Item | Detail |
|---|---|
| `answer_drill` | Read-only action, open to every site (`callerOrigins: ["*"]`). Input: drill ID, failure, length in minutes. Output: one answer as in [section 6.4 of the architecture](architecture.md#64-an-answer) |
| `facts.json` | The only file a supplier edits for drills: service, plan, basis, review date, needs, the answer for each failure, and facts for its agent |
| The supplier's agent | One agent with facts the format can't hold, such as "Standard has no second telecom", and a chat panel on the supplier's own page. The challenge's checker needs the panel |

The accepted downtime is never sent to a supplier. It is the user's own business, and knowing it would let a supplier shape its answer.

### Addresses

- A pasted address must use `https`. Plain `http` is accepted only for `.localhost` names during development.
- The page keeps only the host. Once the visitor approves, it reads that site's manifest to see whether it answers drills.

### Checker

`node checker/check.mjs https://supplier.example` asks the site each built-in failure and prints what is wrong and how to fix it. It exits with an error code, so a supplier can run it automatically.

## 6. Models

### Choice

| Role | Model | Cost with a free key | Licence |
|---|---|---|---|
| **Default** | Gemini 3.5 Flash-Lite, on Google AI Studio | 0 | Closed |
| **Open alternative** | Gemma 4 26B or 31B, on the same key | 0. Google lists no paid tier for it | Apache-2.0 |
| **Fully local, for development** | Gemma 4 E4B, on Ollama | 0 | Apache-2.0 |

The visitor can also pick another provider in the runtime's settings panel, such as OpenRouter, Groq or Otari.

**Why Gemini is the default and Gemma isn't.** We would rather default to the open model, but its free limit is the problem:

| | Gemini 3.5 Flash-Lite | Gemma 4 | Gemini 3.8 Flash |
|---|---|---|---|
| Requests a minute | 15 | 30 | 5 |
| Requests a day | 500 | 14,400 | **20** |
| Input tokens a minute | 250,000 | **16,000** | Not checked |

Google doesn't publish these numbers. They are third-party measurements from December 2026, and AI Studio shows the real ones for each key.

- One drill started in chat plus one challenge needs about 9 model calls and up to 15,000 input tokens (our estimate, **untested**). That nearly fills Gemma's minute. A second challenge straight after would be refused.
- People also report Gemma 4 leaking its private reasoning into replies and breaking tool calls on this kind of endpoint.
- **Rule for switching:** on 26 December we run both models through the same 20 runs (QR-02). If Gemma passes and stays within its limit, it becomes the default. It is a change of one setting per site.

The runtime's panel suggests Gemini 3.8 Flash for a Google key. At 20 requests a day that lasts about two visits, so our page sets the suggestion to our default. We checked that this works without editing the runtime.

### Keeping calls small

| Limit | Value |
|---|---|
| Input to any one model call | About 1,600 tokens on average, 2,500 at most |
| Each agent's instructions | 5,000 characters or fewer. The challenge's build script warns above that |
| Chat history sent to the challenger | None. It gets the result and the user's own notes only |
| Supplier agent's reply | 120 words or fewer |
| Calls in one challenge | About 6: lead, challenger twice, supplier's agent, challenger, lead. The page stops it at 12 |

### Terms to respect

The [Gemini API terms](https://ai.google.dev/gemini-api/terms) matter here:
- **Free keys share data.** Google may use free-tier content to improve its products, and people may read it. The key panel tells visitors not to type anything confidential.
- **EEA, Switzerland and UK.** An app offered to users there may use only paid services. Our reading is that this may cover our site even though visitors bring their own key. The panel says so and points them to a paid key or another provider. Drills aren't affected.
- **Adults only, and professional use.** Fallback is a business tool, so this fits.

A bank would use a paid key or its own model endpoint, not a free key. We say this openly.

### Without a key

Drills, changes and verdicts all work. The challenger doesn't run, and the page says why and still lists what to ask next (FR-65).

**Left out for now: a challenger that works without a key.** A small Cloudflare Worker could pay for calls to Gemma 4 on Workers AI, whose free daily allowance covers very roughly 80 to 100 challenges. It would let judges see the agents talk with no setup. It also adds the only server in the project and something to abuse, and it changes FR-65 and [D-5](architecture.md#d-5-what-agents-do-that-plain-code-cant). Decide after the 1 January gate.

## 7. Agents

| Agent | Site | Tools | Instructions in short |
|---|---|---|---|
| **Lead** | Fallback | `run_drill`, `read_result`, the challenger | Turn a worry into a failure the format supports, or say it doesn't fit. Explain results. Never state a verdict that `read_result` didn't give |
| **Challenger** | Fallback | One partner: the supplier from this drill | Find the biggest gap the verdict doesn't cover. Ask one question of up to 140 characters. Say what the reply means. The page shows the supplier's own words |
| **Supplier's agent** | Each supplier | Its own facts | Answer from the facts. Say "I don't know" when they don't cover it |

- Networks are written in the Neuro SAN HOCON format the challenge uses, and published as JSON.
- Fallback's `peer_policy` is `open`, so that any supplier can be pasted (C-06). Suppliers' policies are `closed`.
- All instructions are public, so they hold no secrets (C-09).

## 8. Hosting and security headers

**Cloudflare Pages, one project per site.** Each gets its own `name.pages.dev` host, which C-05 needs. GitHub Pages was turned down because all our sites would share one origin and it can't send custom headers. Cloudflare now steers new projects to Workers, but Pages is still supported and gives cleaner host names.

Each site has a `_headers` file:

| Path | Header |
|---|---|
| All pages | The policy below, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` |
| `/bridge/*` | The policy without `frame-ancestors`, because other sites must be able to frame it. No `X-Frame-Options` |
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
- `style-src` needs `'unsafe-inline'` because the runtime adds its own styles.
- `connect-src` and `frame-src` allow any `https` site on Fallback, because a user can paste any supplier. Suppliers' sites use `frame-src 'none'`.
- Every site needs a `404.html`. Without one, Cloudflare returns the home page for a missing file, and a site without the format would look broken instead of getting the FR-53 message.

## 9. Security

| Threat | Defence |
|---|---|
| A supplier sends code or markup | It is shown as text only. The policy blocks inline and outside scripts |
| A supplier's text tries to instruct our agents | Drills use no model. In a challenge, the reply can't change a verdict or skip an approval card |
| A supplier's agent network tries to contact others or run up model calls | The page guards `fetch` during a challenge: our site, that supplier and the model provider only, no redirects, 12 model calls, 90 seconds |
| A supplier answers for another company | The page files each answer under the host it asked |
| A supplier hangs or sends too much | 20-second limit; answers over 8 KB are dropped |
| An old answer is reused | It must match the drill ID, failure and length, and be under 365 days old |
| The visitor's key is stolen | Only our own scripts run on the page. The key goes to the chosen provider and is never sent to a supplier |
| A dependency is tampered with | Exact versions, a lockfile, checksums on `vendor/`, and GitHub Actions pinned to commits |

**What remains.** The key sits in the browser's storage, and the policy allows connections to any `https` site. If someone did get a script onto the page, it could send the key away. The script rules are the defence. The key panel suggests a free key with no billing.

**Our own secrets** are the Cloudflare token and a test key for the model. They live in GitHub's secret store and an ignored `.env`, never in the repo.

## 10. When things go wrong

| Failure | What the visitor gets |
|---|---|
| A company's site is down or slow | "No answer" after 20 seconds, and the drill finishes |
| A site has no drill answers | "This site doesn't answer drills yet" |
| An answer is malformed, out of date or for another question | It is not used, with the reason shown |
| The runtime fails to load | Drills still work, because they load only the bridge code (QR-03) |
| The key is missing, refused or over its limit | What happened, how to fix it, and that drills still work |
| The supplier's agent doesn't reply in a challenge | "No reply", and the question joins what to ask next |
| Cloudflare is down | All five sites are down. We accept this for a demo |

The only automatic retry is one more try at opening a bridge, inside the same 20 seconds. The user can run the drill again, and it costs nothing.

## 11. Look, speed and accessibility

- The layout is one column from 320 px and two columns when there is room. Grid and container queries, with no fixed widths.
- The verdict is a heading with a word and a shape, never colour alone. It sits in a live region so that screen readers announce it.
- Approval cards sit inside the page and take focus when they appear. They don't block the page, so the chat stays usable.
- Each site has its own colours, type and layout. The parts that belong to the kit behave the same.
- The runtime is 2.1 MB on disk, so it loads after the page is usable. Drill code loads first and doesn't wait for it.
- Motion is off when the visitor's system asks for less.

## 12. Tests

| Layer | What it proves | Requirements | When |
|---|---|---|---|
| Unit | Verdict rules, answer checks, name matching, age | FR-20, FR-21, BR-1 to BR-10 | Every push |
| Known-answer set | At least 50 cases, with no false "holds" | QR-01 | Every push |
| Random drills against a simulated truth | No wrong verdict when companies tell the truth and go down only because of companies they list. The order of answers never matters | QR-01, BR-1, FR-21 | Every push |
| Hostile supplier network | The guard blocks other hosts, and a broken bridge can't hang a challenge | QR-32, C-14 | Every push |
| Browser, all five sites | Drills, refusals, time limits, what-ifs, a hostile supplier, a pasted site | FR-10 to FR-32, FR-52, FR-53, QR-32 | Every push |
| Three browser engines, 320 to 1920 px | The main drill works everywhere | QR-20, QR-24 | Every push |
| Accessibility | No serious findings on any site | QR-21 | Every push, plus a manual pass |
| Speed | Loading, layout shift and response limits. Lighthouse can't measure response time, so a Playwright test does | QR-10, QR-11 | Every push |
| Real model | 20 runs, spaced to stay within the free limit | QR-02, QR-12 | By hand, before each gate |
| Challenge checker | PASS on all five live sites | CR-01 | After each deploy |

A scripted model stands in for the real one in automatic browser tests, so they are free and repeatable.

## 13. Running, deploying and watching

**Locally.** `npm ci`, then `npm run dev`. One Node server serves all five sites on one port as `fallback.localhost`, `telecom-t.localhost` and so on, so they are separate origins just as they are live. It sends the headers from each `_headers` file, with `http` allowed. The challenge's checker accepts only plain `localhost`, so it checks one site at a time. WebKit on Windows may not resolve `.localhost` names (**untested**), so those tests run in GitHub Actions.

**On every push,** GitHub Actions runs format, lint, types, unit tests, the known-answer set, the build and the browser tests.

**On main,** if everything passes, it deploys the five sites, suppliers first and Fallback last. A smoke test then runs one drill on the live sites. To undo a bad deploy, roll back to the previous one in Cloudflare's dashboard.

**Watching.** UptimeRobot checks each site's manifest every 5 minutes and sends an email if one fails (QR-04). GitHub's scheduled jobs were turned down for this because they can run late.

**Licence.** Apache-2.0 for our code, the same as the runtime. `NOTICE` lists every third-party part.

## 14. What still has to be tested

**Already checked on 23 December 2026,** in Chrome on local addresses, with throwaway scripts:
- The unmodified runtime starts under a policy matching section 8, with nothing blocked.
- With that policy adapted for local `http`, the page got exact answers from two other origins in about 0.2 to 0.3 seconds each. It also spotted a site without the format and cut off one that hung.
- The bridge still works when the host redirects `action-bridge.html` to `action-bridge`, as Cloudflare Pages does.
- The schema checker runs under the policy.
- Google, OpenRouter, Groq and Otari all accept calls made directly from a browser.

**To test by 26 December**

| Question | Pass | If it fails |
|---|---|---|
| Do drills work on real Cloudflare hosts, in three browser engines? | Exact answers from three companies | Read each supplier's answers from a public file |
| Does the challenger get a real reply from the backup's agent? | A reply within 45 seconds in most runs | Rethink what the agents do |
| Which default model is reliable? | 19 of 20 runs finish | Try the other model, then a paid provider for the demo |
| Are the token and call estimates right? | Under 15,000 input tokens for a drill and a challenge | Shorten the instructions |
| Is the runtime light enough on a phone? | QR-10 passes | Load the assistant only when the user opens it |

## 15. Accounts and set-up needed

| What | Why | When |
|---|---|---|
| Free Cloudflare account, and an API token that can only edit Pages | Hosting and deploys | Before the 26 December test |
| Free Google AI Studio key, with no billing | Model tests | Before the 26 December test |
| The GitHub repo made public | QR-40 and free automatic checks | By the 1 January gate |
| Free UptimeRobot account | Uptime alerts | When the sites are live |
| Names and host names for the four made-up companies, checked against real trademarks | Hosts are hard to change once shared | Before the first deploy |
