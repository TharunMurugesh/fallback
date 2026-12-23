# Fallback

**Will your backup fail too? Find out before the outage.**

You pick what fails, your main supplier and your backup. Fallback asks each of them, and the companies behind them, the same question on their own websites. Plain code then works out whether the backup would hold.

An entry for the Open Agentic Web Challenge. **In progress:** the verdict rules work, and the website isn't built yet. All companies in it are made up.

## Try the rules

You need Node.js 26. There is nothing to install.

```sh
npm test               # the known answers, and more than 200,000 random drills. About 20 seconds
npm run simulate       # every random study in full. About a minute
npm run gate -- 2      # is Phase 2 finished?
```

Tests marked `TODO` belong to phases that aren't built yet.

## Where things are

| Folder | What it holds |
|---|---|
| `sites/fallback/core/` | The verdict rules. No network, clock or model |
| `kit/` | What a supplier copies to answer drills |
| `cases/` | Drills with known answers, and the simulator |
| `tests/` | Tests, one folder for each phase |
| `docs/` | The design and the plan |

Start with the [problem](docs/problem-statement.md), then the [requirements](docs/requirements.md), the [architecture](docs/architecture.md) and the [implementation plan](docs/implementation-plan.md).
