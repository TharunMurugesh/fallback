# Fallback

**Will your backup fail too? Find out before the outage.**

You pick what fails, your main supplier and your backup. Fallback asks each of them, and the companies behind them, the same question on their own websites. Plain code then works out whether the backup would hold.

An entry for the Open Agentic Web Challenge. **Try it at [fallback-drill.pages.dev](https://fallback-drill.pages.dev).** **In progress:** drills work, with two backups side by side, and AI agents can challenge a verdict by asking the companies' own assistants. You can also use it before any supplier joins: enter or paste the companies that each of yours needs, and it shows which failures would hit both, with a report and a message to send them. The five companies we built are made up.

## Try it

You need Node.js 26.

```sh
npm ci
npx playwright install chromium firefox
npm run dev            # all six sites, with a scripted model. Open http://fallback.localhost:4173
npm test               # known answers, over 200,000 random drills and browser tests. About two minutes
npm run deploy         # puts everything online. Read "Run your own copy" first
npm run check          # formatting, lint and types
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
5. The recorded challenge names our sites, so make your own: wait a minute, then `npm run record` and `npm run deploy`.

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
| `trials/`              | Cases for testing the agents, some sealed     |
| `tests/`               | Tests, one folder for each phase              |
| `docs/`                | The design, the plan and the test guide       |

Start with the [problem](docs/problem-statement.md), then the [requirements](docs/requirements.md), the [architecture](docs/architecture.md) and the [implementation plan](docs/implementation-plan.md).
