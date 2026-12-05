# AI Trading System

Modular monolith for NSE strategy research, backtesting, risk control and controlled live execution.

## Workspace

- `apps/web` — Next.js dashboard
- `apps/api` — NestJS HTTP API
- `apps/worker` — NestJS background processing
- `packages/*` — framework-agnostic domain and platform packages
- `tests/*` — integration, end-to-end and broker-contract suites
- `infra/*` — Docker, Compose and Azure assets
- `context/*` — specifications and architecture source material

## Repository policy

- There is exactly **one Git repository**, at the workspace root.
- Do not run `git init` inside `apps/`, `packages/`, `tests/` or `infra/`.
- All ignore rules live in the root `.gitignore`; app and package folders must not add their own.
- Line-ending policy is centralised in the root `.gitattributes`.

## Quick start

```bash
pnpm install
cp .env.example .env
# Set DATABASE_URL to your PostgreSQL instance.
# Fill SEED_OPERATOR_EMAIL, SEED_OPERATOR_PASSWORD and CONFIG_ENCRYPTION_KEY.
pnpm docker:up        # starts local Redis Stack
pnpm db:migrate
pnpm db:seed
pnpm db:verify
pnpm dev
```

| Service      | URL                               |
| ------------ | --------------------------------- |
| Dashboard    | http://localhost:3000             |
| API          | http://localhost:8000/api/v1      |
| Swagger      | http://localhost:8000/api/docs    |
| PostgreSQL   | external — set `DATABASE_URL`     |
| Redis        | localhost:6379 (`pnpm docker:up`) |
| RedisInsight | http://localhost:8001             |

PostgreSQL is external. The Compose file under `infra/docker/` starts Redis Stack only. For the API/worker
containers, set `DATABASE_URL` to a host reachable from Docker (`host.docker.internal` on Docker Desktop,
or your managed database host). Use `?sslmode=require` when your provider requires TLS.

## If a port is already in use

`pnpm dev` already starts web, API and worker. Stop it before starting a single app.

```bash
pnpm ports      # inspect listeners on 3000/8000
pnpm dev:stop   # stop stale listeners on 3000/8000
```

## Research dashboard

The R2 research cockpit keeps the R1 routes and adds the instrument catalog and its drill-downs:
`/instruments`, `/instruments/[id]`, the coverage day detail, `/issues`, `/api-calls` and the
instrument/provider issue dialogs. Backfill and job plans are rendered by `/jobs/[id]`. Sign in with
the operator created by `pnpm db:seed`.
The API and worker accept `offline`, `research` and `backtesting` and refuse `paper` and `live`.

R2 adds Upstox V3 historical ingestion, a persisted per-instrument fetch/data status, strict coverage,
20 active quality rules, month-chunked backfills, a Redis-backed provider budget, a job ledger with
live updates and an outbound API-call ledger. It still has no order route and no broker write method.

R3 adds the strategy registry and the 15-minute opening-range-breakout research evaluator. The
operator runs an evaluation from `/strategies/[id]`, watches the `strategy-evaluation` job ledger,
and reviews signals and the instrument-day "why no trade" ledger under `/strategies/[id]/evaluations`.
R3 writes research signals only; it sends no order and writes no fill, position or trade cost.

R4 adds shared backtesting and simulated execution. From `/backtests` the operator creates a single
or suite run with pinned parameter, risk, cost and slippage configuration, watches
`backtest-execution`, and reviews eleven suite windows, simulated trades and unfilled intents, the
equity/drawdown curve, metrics and the promotion-gate panel. The engine reuses the R3 ORB session
book; only the execution port differs. R4 sends no order and writes no live position. See
`docs/operations/backtesting.md`.

## Guardrails

- `TRADING_MODE` defaults to `offline`; the example sets `research`, and backtests run in
  `offline`, `research` or `backtesting`.
- Live trading is gated by R6–R8 and is never enabled by a local default.
- Never commit `.env`.
- Strategies may not import broker adapters or send orders directly.
- Every backtest and live trade records its strategy version and configuration snapshot.
- The Upstox adapter is read-only. R2 adds no order, modify or cancel method.
- A successful HTTP fetch is never displayed as complete; only strict coverage can.

See `docs/operations/r2-runbook.md`, `docs/operations/system-issues.md` and
`docs/operations/catalog-status.md` for the R2 operating model, and
`docs/operations/backtesting.md` for the R4 suite, fill, cost, promotion and limitation runbook.

See `context/` for the architecture, strategy, risk, execution and backtesting specifications.
`context/current-implementation.md` is the as-built R1–R4 snapshot. See
`context/monorepo-setup-plan.html` for the full setup plan and
`context/development-commands.html` for the searchable command deck.
