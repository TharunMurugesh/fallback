# Fallback

**Will your backup fail too? Find out before the outage.**

Companies pay for a backup supplier in case the main one fails, but they don't know which failures would take down both at once. Fallback asks both suppliers, **and the companies behind them,** the same question on their own websites: "If this fails, do you still work?" Fixed rules then say whether the backup would hold.

### [Try it: fallback-drill.pages.dev](https://fallback-drill.pages.dev)

Three clicks to the first result. No account, no AI key.

![The backup says it keeps working. The telecom it needs relies on Cloud X and says, on its own site, that it will be down for 4 h 10 min. A small picture shows Cloud X, the telecom, and both suppliers that need it. Fallback says: Don't count on it if Cloud X fails.](docs/images/first-verdict.png)

**What is different:** the company behind a supplier can overturn that supplier's own claim. Above, the backup says it stays up. Its telecom says it will be down.

**Staying up isn't the same as being able to take over.** In the demo, Quillping's public answer says that it works without Cloud X. Its own facts also say that new customers are switched on in a console whose sign-in runs on Cloud X. So while Cloud X is down it does that by phone, on working days from 09:00 to 18:00. That part is published. Its two-hour wait in a large outage isn't in its published answers, and our AI agents get it by asking.

**Fixed rules decide. When you add your own needs, AI agents ask.** The first result uses no AI. The challenge's hosts draw the same line for deals between agents: the agents talk, and [a deterministic Arbiter](https://www.cognizant.com/us/en/ai-lab/blog/ai-agent-negotiation-open-agentic-web), which is code and not an AI, settles the deal. Our rules are our own, and answer a different question.

| You want to                                | Do this                                                                                         |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| See the proof for each judging criterion   | Read [the proof, on one page](docs/proof.md)                                                    |
| Check your own two suppliers               | Choose "Use my own suppliers". None of them has to join first                                   |
| Compare two suppliers' public lists        | Choose "Compare two suppliers' public lists" and paste both. An AI model reads them             |
| Compare two contracts in a bank's register | Choose "Compare contracts" in the side bar. Nothing you paste leaves the page                   |
| Let your company answer drills             | Follow the [kit](kit/README.md), or the [open format](https://fallback-drill.pages.dev/format/) |

An entry for the Open Agentic Web Challenge. The five companies in the demo are made up, and [the reasons are below](#what-is-made-up-and-why). A drill is a rehearsal: it compares what companies say, and isn't a test of their systems. No real bank has tried it yet.

## What it does, in numbers

| Claim                                                                                                                          | Result                                                                                      | Check it                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| The first verdict takes three clicks, with no account and no key                                                               | **3 clicks**                                                                                | Open the site, choose "Run this drill" and approve two cards ([N1](docs/proof.md#every-number-and-how-to-check-it)) |
| No verdict is wrong when every company tells the truth                                                                         | **0 wrong in 390,000 drills**                                                               | `npm run simulate truth` ([N2](docs/proof.md#every-number-and-how-to-check-it))                                     |
| When companies are too hopeful or forget who they need, asking the companies behind them removes most wrong "stays up" answers | **6.1% wrong, against 32.6% for a firm that believes its two suppliers**                    | `npm run simulate reference` ([N3](docs/proof.md#every-number-and-how-to-check-it))                                 |
| Two suppliers of the same service often name the same host                                                                     | **37 of 105 pairs (35%)**                                                                   | `node trials/shared-hosts.js` ([N4](docs/proof.md#every-number-and-how-to-check-it))                                |
| Asking a company's assistant settles needs that its published facts can't                                                      | **8 of 8 needs, against 2 of 8 from reading alone**                                         | `node trials/score.js on-request` ([N5](docs/proof.md#every-number-and-how-to-check-it))                            |
| Orders hidden by a hostile supplier got no "yes" from our agents                                                               | **20 of 20 needs right in 10 live runs, and 16 of 16 kinds of attack stopped in the tests** | `node trials/score.js hostile` ([N7](docs/proof.md#every-number-and-how-to-check-it))                               |

[All ten numbers, with their source and what each one covers](docs/proof.md#every-number-and-how-to-check-it). On every push, a test compares N2 to N8 with their sources.

## The layers, and how to plug each one in

Six of the eight layers are working tools. A website with agents can take one without the others.

```mermaid
flowchart TB
  subgraph REAL["Real: working tools, Apache 2.0"]
    direction TB
    L5["L5 Agents: ask about your needs"] --> L4["L4 Verdict rules: no AI"]
    L5 --> L6["L6 Model proxy: runs the AI"]
    L4 --> L1["L1 Answer format: one question, five answers"]
    L2["L2 Supplier kit: builds a site that answers"] --> L1
    L3["L3 Checker: tests a live site"] --> L1
  end
  subgraph DEMO["Made up: there to try the tools on"]
    L7["L7 Demo companies"]
    L8["L8 Example lists and register"]
  end
  L7 -- "built with" --> L2
```

**In words:** everything rests on the answer format (L1). The kit (L2) gives a supplier's site its answers, and the checker (L3) tests them. The rules (L4) read those answers and give the verdict. The agents (L5) start from that verdict and use the proxy (L6) for their AI. The demo companies (L7) are built with the kit, and the examples (L8) fill the two comparison tools. A real supplier takes the place of L7, and nothing else changes.

| Layer                                                               | Real or made up | What it does                                                                                                                                                       | Use it yourself                                                              |
| ------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| L1. [Answer format](format/fallback-answer-1.schema.json)           | Real            | One question and five possible answers, as JSON with a schema. It lets any company say whether it keeps working when another one fails.                            | Publish it from any website, in any language.                                |
| L2. [Supplier kit](kit/README.md)                                   | Real            | Turns one file of facts into a site, or a part of an existing site, that answers drills and has its own assistant.                                                 | `npm run supplier -- "Your company" my-facts.json my-site`                   |
| L3. [Checker](checker/check.mjs)                                    | Real            | Asks a live site what a drill would ask, and says which answers can't be used and how to fix them.                                                                 | `node checker/check.mjs https://your-site.example cloud.example`             |
| L4. [Verdict rules](sites/fallback/core/judge.js)                   | Real            | Decide whom to ask next and what the answers add up to. Plain JavaScript with no network, clock, AI or other package.                                              | Copy the folder, then import judge from judge.js and nextToAsk from plan.js. |
| L5. [Agents](sites/fallback/fallback_assistant.hocon)               | Real            | Turn a visitor's needs into questions, ask the companies that the visitor approves, and report the exact words. Live AI models on the challenge's own runtime.     | Link to Fallback through its agent-manifest.json, which is open to any site. |
| L6. [Model proxy](proxy/worker.js)                                  | Real            | Runs the AI on our account, so that a visitor needs no key. It has a daily limit for each visitor and moves to another provider when one fails.                    | Deploy your own copy on a free account.                                      |
| L7. [Demo companies](sites/hosts.json)                              | Made up         | Two kinds of supplier on five live websites: three that send login codes and two telecoms. They are built with layers 1 and 2, as a real supplier's site would be. | Replace them with your own two suppliers on the Drill tab.                   |
| L8. [Example lists and register](sites/fallback/register-sample.js) | Made up         | Fill the two comparison tools with one click, so that a visitor can see a result before pasting anything.                                                          | Paste two real lists, or rows of a bank's own register.                      |

## What is made up, and why

| Made up                                           | Why                                                                                                                                                                                                    | What is real in it                                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| The five demo companies, their facts, and Cloud X | We know of no real supplier that answers drills yet, and we won't put words in a real company's mouth. Because their facts are fixed and public, the right verdict is known, so anyone can check ours. | Their websites, the questions between the sites, the assistants and the rules. A real supplier would use the same ones.                   |
| The ready-made drill: Cloud X is down for 4 hours | It rehearses a failure that hasn't happened, as a fire drill does. Nobody has to be down for you to try it.                                                                                            | The verdict. We wrote the facts so that a hidden link exists, and the rules find it again in each drill, from what the live sites answer. |
| The example lists and the example register        | A bank's register is confidential, so the example has the EU's layout and made-up rows.                                                                                                                | The comparison. It works the same way on what you paste.                                                                                  |
| The companies in the simulations                  | A real outage shows one outcome. In a made-up world we know what fails, so every verdict can be marked right or wrong.                                                                                 | The rules being tested. They are the same files that run on the site.                                                                     |

Real events, real companies and their sources are in [the proof](docs/proof.md#the-real-cases).

## Where to check it

The app is one page, and every tab is in its HTML. So a program that runs no JavaScript can read all of it at [fallback-drill.pages.dev](https://fallback-drill.pages.dev).

| To check                                              | Open                                                                                    |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| A finished drill and every number, inside the app     | [Proof, All the evidence](https://fallback-drill.pages.dev/#all-evidence)               |
| The same as data                                      | [evidence.json](https://fallback-drill.pages.dev/evidence.json)                         |
| A guide to the site for programs                      | [llms.txt](https://fallback-drill.pages.dev/llms.txt)                                   |
| Each judging criterion, claim by claim                | [docs/proof.md](docs/proof.md)                                                          |
| How the parts work together                           | [docs/architecture.md](docs/architecture.md)                                            |
| What it must do, and the evidence for the problem     | [docs/requirements.md](docs/requirements.md)                                            |
| Every run of the agents, the weaker ones too          | [trials/README.md](trials/README.md)                                                    |
| That the tests pass on each push                      | [GitHub Actions](https://github.com/TharunMurugesh/fallback/actions/workflows/test.yml) |

## Who looks after it

- **Tharun Murugesh** maintains it. The sites are free to use.
- **Nothing depends on us.** The code is open under Apache 2.0. A supplier's answers are files on its own site, so they keep working without ours, and anyone can [run a copy](#run-your-own-copy).
- **The format can change only by adding optional fields.** Anything else gets a new version number, and the old address stays.
- **What it costs:** drills use no AI and cost nothing to run. A challenge by the AI agents took 110 of Cloudflare's units or so in eight runs on the live site on 31 December 2026, and 72 on average in 60 shorter trial runs on 28 December. The free plan has 10,000 units a day, so about 90 challenges for everyone together. When they are gone, free plans at Vaaya and Groq take over, for about 25 more. On the paid plan, at [Cloudflare's price](https://developers.cloudflare.com/workers-ai/platform/pricing/) of $0.011 for 1,000 units, one is about $0.0012, on top of $5 a month.

## Who gets what you type

The site names no real company, so the names are here. Drills send nothing to an AI model. When you chat, start a challenge or have a list read, the text goes to one of these:

| When                     | Company                                   | What it says it keeps                                                                                                                                                       |
| ------------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First                    | Cloudflare                                | No inputs or outputs of a normal request                                                                                                                                    |
| If that one can't answer | Vaaya, which runs its models at DeepInfra | [Vaaya](https://vaaya.ai/privacy): no requests, but a short start of the first message with personal details removed. [DeepInfra](https://deepinfra.com/docs/data): nothing |
| If that one can't either | Groq                                      | [None by default](https://console.groq.com/docs/your-data), and up to 30 days to look into a failure or abuse                                                               |
| With a key of your own   | Only the provider you choose              | Its own terms. Google doesn't allow its free keys here in the EEA, Switzerland and the UK, so use a paid one there                                                          |

We keep no text. [More on privacy](docs/architecture.md#8-trust-and-privacy).

## Run it on your computer

You need Node.js 26.

```sh
npm ci
npx playwright install chromium firefox
npm run dev            # all six sites, with a scripted model. Open http://fallback.localhost:4173
npm test               # known answers, over 200,000 random drills and browser tests. Three to five minutes
npm run deploy         # puts everything online. Read "Run your own copy" first
npm run check          # formatting, lint, and types where a file asks for them (@ts-check)
npm run simulate       # every random study in full. About a minute
npm run supplier       # builds a supplier's site from its facts. Read kit/README.md
node checker/check.mjs https://supplier.example   # says what is wrong with a supplier's answers
npm run live           # two real challenges on the live site. Each takes about 110 of your 1,500 free units a day
npm run record         # one real challenge, kept as the recording that visitors can play
```

To test in the Chrome you already have, download only Firefox and set `BROWSER=chrome`. One test of the main drill always runs in Firefox too.

## Use a model on your own computer

The live site can't reach one, because browsers and our security policy only let it connect to `https` addresses. A copy on your computer can:

1. Start your model server, and let it accept requests from `http://fallback.localhost:4173`. For Ollama, set `OLLAMA_ORIGINS` to that address first.
2. Run `npm run dev`, then open that address and "Your AI key".
3. Type any word as the key. Under the advanced settings, enter the server's address, such as `http://localhost:11434/v1`, and the model's name. Then choose "Save and start".

Drills need no model at all.

## Run your own copy

It runs on a free Cloudflare account, with no payment method. Drills work without the model proxy, but the build expects one.

1. Sign in: `npx wrangler login`.
2. In [sites/hosts.json](sites/hosts.json), under `live`, change the first six addresses to names of your own that end in `.pages.dev`. The proxy's address is `fallback-models.<your workers.dev subdomain>.workers.dev`. Leave `cloud-x` as it is.
3. Make the six empty projects: `npm run deploy -- --create`. If Cloudflare gives one a different address, put that in the file.
4. See what would run, then run it: `npm run deploy -- --dry-run`, then `npm run deploy`.
5. If you like, add the two backups for the AI: `npx wrangler secret put VAAYA_API_KEY --config proxy/wrangler.jsonc`, and the same with `GROQ_API_KEY`. Without a key, that company is left out.
6. The recorded challenge names our sites, so make your own: wait a minute, then `npm run record` and `npm run deploy`.

A deploy stops if your account doesn't have the projects in that file, so you can't deploy with our names by mistake.

## Where things are

| Folder                 | What it holds                                 |
| ---------------------- | --------------------------------------------- |
| `sites/fallback/core/` | The verdict rules. No network, clock or model |
| `proxy/`               | The free model proxy, with its limits         |
| `kit/`                 | What a supplier needs to answer drills        |
| `format/`              | The answer format: guide, schema and examples |
| `checker/`             | Tests a supplier's answers from outside       |
| `cases/`               | Drills with known answers, and the simulator  |
| `trials/`              | Cases for testing the agents, and every run   |
| `recordings/`          | The challenge that visitors can play          |
| `tests/`               | Tests, in the order the parts were built      |
| `docs/`                | The problem, the proof and the design         |

**Types:** 44 of our 102 source files are type-checked. The verdict rules, the proxy's limits and the agents' safety rules are among them. Most files that only draw the page aren't.

Start with [the proof](docs/proof.md) and the [problem](docs/problem-statement.md). For detail, there are the [requirements](docs/requirements.md) and the [architecture](docs/architecture.md).
