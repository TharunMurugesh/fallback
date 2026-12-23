# Fallback

**Will your backup fail too? Find out before the outage.**

You pick what fails, your main supplier and your backup. Fallback asks each of them, and the companies behind them, the same question on their own websites. Plain code then works out whether the backup would hold.

An entry for the Open Agentic Web Challenge. **In progress:** the verdict rules work, and sites on a local server answer each other. The real page isn't built yet. All companies in it are made up.

## Try it

You need Node.js 26.

```sh
npm ci
npx playwright install chromium
npm run dev            # all six sites on this computer. Open http://fallback.localhost:4173
npm test               # known answers, 200,000 random drills and browser tests. About 30 seconds
npm run check          # formatting, lint and types
npm run simulate       # every random study in full. About a minute
npm run gate -- 2      # is Phase 2 finished?
```

To test in the Chrome you already have, skip the Playwright download and set `BROWSER=chrome`. Tests marked `TODO` belong to phases that aren't built yet.

## Where things are

| Folder                 | What it holds                                 |
| ---------------------- | --------------------------------------------- |
| `sites/fallback/core/` | The verdict rules. No network, clock or model |
| `kit/`                 | What a supplier copies to answer drills       |
| `cases/`               | Drills with known answers, and the simulator  |
| `tests/`               | Tests, one folder for each phase              |
| `docs/`                | The design and the plan                       |

Start with the [problem](docs/problem-statement.md), then the [requirements](docs/requirements.md), the [architecture](docs/architecture.md) and the [implementation plan](docs/implementation-plan.md).
