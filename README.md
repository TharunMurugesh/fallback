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

An entry for the Open Agentic Web Challenge. The five companies in the demo are made up. A drill compares what companies say: it isn't a test of their systems, and no real bank has tried it yet.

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
npm run gate -- 2      # is Phase 2 finished?
npm run supplier       # builds a supplier's site from its facts. Read kit/README.md
node checker/check.mjs https://supplier.example   # says what is wrong with a supplier's answers
npm run live           # two real challenges on the live site. Read scripts/live.js first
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
| `tests/`               | Tests, one folder for each phase              |
| `docs/`                | The design, the plan and the test guide       |

**Types:** 43 of our 102 source files are type-checked. The verdict rules, the proxy's limits and the agents' safety rules are among them. Most files that only draw the page aren't.

Start with [the proof](docs/proof.md) and the [problem](docs/problem-statement.md). For detail, there are the [requirements](docs/requirements.md), the [architecture](docs/architecture.md) and the [implementation plan](docs/implementation-plan.md).
