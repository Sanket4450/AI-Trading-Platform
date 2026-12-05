# Current implementation state (as built)

**Snapshot:** 2026-12-05. This file records what the repository actually implements, not what an
earlier plan proposed. The HTML files in `context/` are the original design records; where they
conflict with this file, the code and this file win.

R1 (foundation), R2 (research data platform), R3 (strategy registry and ORB) and R4 (shared
backtesting and simulated execution) are delivered. R5–R9 are not implemented beyond placeholder
packages and reserved tables.

## Release status

| Release | Scope                                                    | Status      |
| ------- | -------------------------------------------------------- | ----------- |
| R1      | Foundation, schema, auth, configuration, dashboard, jobs | Delivered   |
| R2      | Upstox historical ingestion, coverage, catalog, quality  | Delivered   |
| R3      | Strategy registry and opening-range-breakout             | Delivered   |
| R4      | Backtesting and simulated execution                      | Delivered   |
| R5      | Live ingestion, signals, risk and order state            | Not started |
| R6      | Sandbox, production auth, static IP and compliance       | Not started |
| R7      | Paper-trading validation and readiness gates             | Not started |
| R8      | Controlled live deployment and reconciliation            | Not started |
| R9      | Additional strategies                                    | Not started |

R2–R4 are research capabilities. The API and worker accept `offline`, `research` and `backtesting`;
`paper` and `live` are refused at startup. There is no order route, no broker write method and no
live market-data processor.

## Workspace and toolchain

- 17 Nx projects: `apps/web`, `apps/api`, `apps/worker`, 13 `packages/*`, and `tests`.
- Node.js 24, pnpm 11.28.8, Nx 22.7.12.
- Next.js 16.4 with React 19 and Tailwind 4; NestJS 12 for both API and worker.
- TypeScript 5.9 for web, packages and tests; TypeScript 6.0 for the Nest apps.
- Vitest 3 for web, packages and tests; Vitest 4 for the Nest apps; Playwright for the e2e smoke test.
- Oxlint across every project, plus `scripts/check-boundaries.mjs` for the Nx dependency contracts.
- Shared packages build with `tsup` to `dist/`; apps consume built output, not package source.

## Runtime topology

| Process | Port / transport | Responsibility |
| ------- | ---------------- | -------------- |
| `apps/web` | `:3000` | Next.js dashboard, login, `/api/proxy` route handler, `/jobs` socket client |
| `apps/api` | `:8000`, base `/api/v1` | Session auth, read APIs, command validation, job enqueue, Swagger at `/api/docs` |
| `apps/worker` | Redis consumers + schedules | Historical ingestion, coverage, quality, reconciliation, maintenance, backtest replay |
| PostgreSQL | external `DATABASE_URL` | Durable source of truth; PostgreSQL 17+ |
| Redis Stack | `:6379` (`pnpm docker:up`) | BullMQ queues, provider budget, job-event pub/sub, RedisInsight on `:8001` |

`apps/web` is the only browser surface and never touches PostgreSQL. The API coordinates work and
the worker owns ingestion and maintenance.

## Dashboard routes

Operator routes in `apps/web/src/app/(dashboard)`:

- `/` — overview, health, coverage and recent activity.
- `/accounts`, `/accounts/[id]` — accounts, permissions, credentials, equity and sessions.
- `/instruments`, `/instruments/[id]`, `/instruments/[id]/coverage/[date]` — catalog, drill-down,
  month grid and coverage day detail. Instrument issues open in a dialog on the detail page.
- `/issues` — active `system_issues`; the detail view is a dialog, not a route.
- `/jobs`, `/jobs/[id]` — run ledger, stage rail, event timeline, instrument progress and the
  external API call table.
- `/api-calls` — provider-wide call ledger with filters and keyset pagination.
- `/audit` — immutable operator audit trail.
- `/settings` — runtime settings, provider state, configuration versions and provider-wide issues.
- `/strategies`, `/strategies/[id]` — strategy versions, parameter bindings, effective config and
  runtime registry status.
- `/strategies/[id]/evaluations`, `/strategies/[id]/evaluations/[runId]` — research evaluation runs,
  signal review and the instrument-day explainability ledger.
- `/backtests`, `/backtests/[id]` — suite/single run list, new-run dialog, window table,
  equity/drawdown charts, trade and unfilled-intent ledgers, metrics, pinned configuration and the
  promotion-review panel.
- `/login` and `/service-unavailable` are the only unauthenticated pages.

`apps/web/src/proxy.ts` protects every route except login and auth callbacks (Next.js 16 replaced
`middleware` with `proxy`). Browser mutations go through `lib/api-browser.ts` and
`/api/proxy/[...path]`, so the session token stays HttpOnly.

## API surface

Every API route is under `/api/v1`. All routes require a session except `GET /health` and
`POST /auth/login`. Swagger UI is served at `/api/docs` outside the versioned API. Active controllers:

- `health` — database/Redis liveness and readiness.
- `auth` — login, logout, current session.
- `accounts` — list, summary, detail, permissions, credentials, access, equity, sessions, credential
  rotation.
- `instruments` — search, detail, provider mappings, corporate actions, candles, corporate-action
  import.
- `instruments` (catalog) — fetch/data status, status summary, per-instrument issues, coverage
  detail, coverage day, day issues, coverage recompute, fetch preview/launch, fetch cancel.
- `strategies` — list, summary, detail, versions, effective config, create version, range coverage
  eligibility, evaluation run create/list/detail/results/exclusions/signals/cancel, strategy-wide
  signals and signal detail. Runtime status resolves through `@ai-trading/strategies`.
- `backtests` — create/list/summary/detail/windows/trades/intents/equity/metrics/promotion
  reviews/confirm review/cancel, plus range coverage readiness for the run dialog.
- `configuration` — list, summary, detail, diff, create, bind.
- `jobs` — list, summary, detail, events, api calls, cancel.
- `issues` — list, summary, detail.
- `api-calls` — cross-run provider call ledger.
- `audit` — list, summary, detail.
- `settings` — list and update runtime settings; provider status; instrument sync, calendar sync and
  daily-stat refresh commands.
- `system` — status, overview, jobs, coverage rebuild, gap repair, quality scan, ingestion
  reconcile, health snapshots, notifications, reports, trading calendar, risk events, sessions.

The `admin` user role is required for corporate-action import, instrument-master sync,
trading-calendar sync, coverage rebuild, gap repair, quality scan, ingestion reconcile,
evaluation-run create/cancel, backtest create/cancel and promotion-review confirmation.
Other reads and the instrument fetch/cancel commands require a valid session but no specific role.

`orders`, `positions`, `trading`, `risk`, `reports`, `notifications` and `market-data` have
placeholder controllers with no routes, and their Nest modules are not imported into `AppModule`.
The reserved tables exist for later releases.

## Worker jobs

Job definitions are the single source of truth in
`packages/contracts/domain/jobs.constants.ts` (re-exported as `@ai-trading/domain`).

| Job | Queue | Main stages |
| --- | ----- | ----------- |
| `instrument-sync` | `historical-data` | fetch, normalize, persist, finalize |
| `calendar-sync` | `historical-data` | fixture, reconcile, finalize |
| `historical-backfill` | `historical-data` | prepare, chunks, finalize |
| `historical-finalize` | `historical-data` | prepare, repair, refresh |
| `intraday-sync` | `historical-data` | prepare, instruments, finalize |
| `coverage-recompute` | `historical-data` | prepare, instruments, finalize |
| `coverage-rebuild` | `historical-data` | clear, instruments, finalize |
| `quality-scan` | `historical-data` | scan, stale, finalize |
| `ingestion-reconcile` | `historical-data` | sweep, issues, finalize |
| `refresh-materialized-view` | `maintenance` | refresh |
| `ensure-partitions` | `maintenance` | ensure |
| `strategy-evaluation` | `strategy-evaluation` | prepare, evaluate, finalize |
| `backtest-execution` | `backtest-execution` | prepare, windows, finalize |

Schedules run in `Asia/Kolkata` (`apps/worker/src/schedulers/market.scheduler.ts`):

| IST time | Days | Job |
| -------- | ---- | --- |
| 08:00 | Mon–Fri | `instrument-sync` |
| 08:05 | Mon–Fri | `calendar-sync` |
| 08:15 | Mon–Fri | `historical-finalize` (trading days only) |
| 08:30 | Mon–Fri | `ingestion-reconcile` |
| 16:00 | Mon–Fri | `intraday-sync` (trading days only) |
| 16:15 | Mon–Fri | `coverage-recompute` (trading days only) |
| 16:30 | Mon–Fri | `quality-scan` for the last 10 days (trading days only) |
| 18:00 | Mon–Fri | `refresh-materialized-view` |
| 09:00 | Saturday | `quality-scan` over the full retained history |
| 08:00 | 1st of month | `ensure-partitions` and API-call retention purge |

`WORKER_SCHEDULES_ENABLED=false` disables every schedule. Only `historical-data`, `maintenance`,
`strategy-evaluation` and `backtest-execution` processors are registered; the remaining worker
folders are placeholders. `strategy-evaluation` and `backtest-execution` are operator-initiated and
unscheduled, with concurrency 1.

## Data model

- 60 logical tables and one materialized view (`mv_instrument_daily_stats`).
- Migrations `0000`–`0028`. `0001`–`0028` are hand-written SQL; the runner records SHA-256
  checksums and refuses to run an edited applied migration.
- Candle partitions cover 2022-01 through 2027-03 (63 partitions). Quote partitions cover 2026-01
  through 2027-03 (15 partitions). `ensure_market_partitions()` extends them.
- `market_candles_1m` and `market_quote_snapshots` are partitioned. `instrument_day_coverage` and
  `instrument_data_status` are the rebuildable R2 caches.
- `job_runs` is one row per BullMQ job and `job_run_events` is the append-only timeline.
- `external_api_calls` is the append-only outbound-call ledger; successful bodies are never stored
  and rows older than 90 days are purged by `ensure-partitions`.
- `system_issues` is a current-state ledger: one active problem per row, cleared by the operation
  that later succeeds. There is no status history.
- `strategy_evaluation_runs` and `strategy_evaluation_results` are the R3 research run ledger and
  per-instrument-day explainability surface. `strategy_evaluation_exclusions` records classified
  provider-omission instrument-days that were excluded from the run instead of evaluated.
  `signals` stores research rows scoped by `evaluation_run_id`; the live scope
  (`trading_session_id`) remains reserved for R5.
- R4 owns `backtest_runs`, `backtest_windows`, `backtest_trades`, `backtest_order_intents`,
  `backtest_equity_curve`, `backtest_metrics` and `strategy_promotion_reviews`. Every window starts
  at the run's `initial_capital`; trades are written only after the exit fill; intents keep the
  unfilled/cancelled audit trail.
- Reserved R5–R8 tables (`risk_decisions`, `orders`, `order_events`, `fills`, `positions`,
  `trade_costs`, `round_trip_trades`, reconciliations) exist and are empty or unused.

### Migration history

| Migration | Effect |
| --------- | ------ |
| `0000_r1_schema` | Generated base R1 schema. |
| `0001_partitioned_market` | Partitioned candle and quote tables plus monthly partitions. |
| `0002_foreign_keys` | Cross-table foreign keys. |
| `0003_indexes_constraints` | Partial unique and BRIN indexes, extra checks. |
| `0004_immutability` | Updated-at and append-only triggers. |
| `0005_materialized_view` | `mv_instrument_daily_stats`. |
| `0006_partition_maintenance` | Partition helper functions. |
| `0007_drop_legacy` | Removes superseded R1 objects. |
| `0008_r2_ingestion_quality` | Gap fields, raw-payload uniqueness, `instrument_data_status`. |
| `0009_process_tracking` | Job stage columns and `job_run_events`. |
| `0010_drop_universes` | Replaced instrument universes with `instruments.is_sync_target`. |
| `0011_drop_daily_validation` | Removed the daily-oracle validation feature. |
| `0012_drop_ingestion_runs` | Removed the per-chunk ingestion-run ledger. |
| `0013_instrument_day_coverage` | Replaced `market_data_coverage` with `instrument_day_coverage`. |
| `0014_job_ledger_v2` | Rebuilt `job_runs`/`job_run_events` as the current ledger. |
| `0015_system_issues` | Replaced `data_quality_issues` with `system_issues`. |
| `0016_drop_redundant_columns` | Removed duplicate, constant, derived and unused columns. |
| `0017_pagination_indexes` | Composite keyset indexes for the operator lists. |
| `0018_external_api_calls` | Added the outbound provider-call ledger. |
| `0019_drop_job_runs_group_id` | Dropped the unused `job_runs.group_id`. |
| `0020_r3_strategy_evaluation` | Added evaluation runs/results, research signal scope and the `strategy-evaluation` job/stage checks. |
| `0021_r3_drop_dead_columns` | Dropped seven columns with no producer, consumer or planned owner. |
| `0022_trading_calendar_session_breaks` | Added session-break storage to the trading calendar. |
| `0023_drop_accounts_base_currency` | Dropped the unused `accounts.base_currency`. |
| `0024_r3_evaluation_exclusions` | Added the provider-omission exclusion ledger. |
| `0025_merge_legacy_strategy_version` | Merged the R1 `r1-seed` version into the runnable version on databases that had both. |
| `0026_r4_backtesting` | Run/window columns, active-run index, trade tightening, `backtest_order_intents`, equity/metrics window scoping, promotion-review index, cost/slippage config and job/stage checks. |
| `0027_r4_backtest_artifacts_deletable` | Removed the R1 no-delete triggers from the R4 artifact tables so `prepare` can replace a run and create can roll back. |
| `0028_drop_backtest_run_name` | Dropped the user-supplied run name; the UI derives a label. |

The seed creates the admin operator, one Upstox account, NSE/BSE exchanges, 51 sync targets (the
NIFTY 50 index and 50 cash equities), primary Upstox mappings, a 2022–2027 reviewed calendar
fixture, one runnable `orb-15m` strategy version (`opening-range-breakout@1.0.0`) with
parameter/risk/system configuration versions and their bindings, the `cost_model/nse-cash-intraday`
v1 and `slippage_model/nse-cash-intraday` v1 configuration versions with `cost`/`slippage` bindings,
and one `instrument_data_status` row per target. Fresh databases get version 1 directly; an
upgraded R1/R2 database keeps its
immutable legacy version 1 and gets the fallback runnable version, which migration `0025` merges
when both versions already exist.

## Ingestion and data quality

- `packages/adapters` owns the read-only Upstox V3 calls: instrument master, historical and
  intraday candles, holidays and timings. It classifies errors into request, auth, permission,
  reference, contract, throttle and transient classes. There is no order, modify or cancel method.
  A historical chunk that reaches the current IST date is split, with today fetched from the
  intraday endpoint because historical V3 returns nothing for the running session.
- `packages/market-data` owns tuple normalization, IST/UTC conversion, session windows, strict
  coverage, gap runs, quality-rule definitions, dedupe keys and catalog status precedence.
- One BullMQ job runs per instrument. The job iterates month chunks inside itself and records one
  progress event per chunk. Refresh defaults to `missing_only`; `force` requires a reason. A
  `missing_only` refresh recomputes the uncovered coverage edge before planning, and a month is
  skipped only when every scheduled session has a complete coverage row.
- A Redis-backed limiter enforces the provider budget across every worker process (40/second,
  400/minute, 1,600/30 minutes by default), honors `Retry-After`, backs off with jitter and
  supports cooperative cancellation.
- A successful HTTP fetch is never treated as complete. Only strict coverage (`complete`,
  `partial`, `missing`) can claim completeness, and a missing minute is never filled with a flat
  bar.
- The active quality catalog has 22 rule definitions in `packages/market-data/quality.ts`:
  `DQ-001`–`DQ-011`, `DQ-015`, `DQ-017`, `DQ-019`–`DQ-021`, and `DQ-023`–`DQ-028`. IDs `012`,
  `013`, `014`, `016`, `018` and `022` are retired gaps.
- Findings are written to `system_issues` and cleared when the operation succeeds. A clean operator
  refresh and a forced finalize both classify a still-short day as `provider_gap`; after three
  identical refetches it becomes `provider_omission`. That classification and the matching
  validation rows for the day are excluded from `open_critical_issues` and are an R4 preflight
  exclusion on a required day, not a permanent blocker. The preflight is day-scoped.
- DQ-020 is index-aware. An action-like ratio beyond the index move is critical; a market move or a
  stock-specific non-action move is a warning. A daily scan evaluates its window plus every date
  that already carries a mismatch row, so older evidence is not silently deleted. Known
  `announced`, `confirmed` and `applied` actions suppress the finding.

### Catalog projections

`instrument_data_status` carries a fetch status (`not_requested`, `queued`, `fetching`, `fetched`,
`partial`, `failed`, `cancelled`, `stale`) and a data status (`complete`, `partial_mismatch`,
`missing`, `pending`, `not_applicable`, `needs_review`). The UI shows one badge in a fixed
precedence, and `succeeded` is not `complete`. The catalog is a read model over stored evidence and
is never computed on read.

## Backtesting (R4)

- `packages/contracts/backtesting` owns the pure vocabulary and math: suite/window planning, fill
  rules, the versioned NSE cash-intraday cost model, slippage, corporate-action adjustment, equity,
  metrics, promotion gates and API/UI shapes. `packages/backtesting` re-exports it and adds the
  simulated execution port.
- `packages/strategies/opening-range-breakout/session-book.ts` is the single ORB session loop. R3
  injects the fill-at-limit port; R4 injects the next-bar conservative port. There is no second ORB
  implementation.
- A `single` run creates one window. A `suite` run uses the fixed `r4-2026-12` preset: development
  (2022–2024), validation (2025), holdout (2026-01-01–2026-09-30), seven contiguous 3-month
  walk-forward windows over validation+holdout, and one 1.5x-slippage stress window over the
  holdout. Eleven windows start independently at `initial_capital`.
- Fill model: a five-minute signal fills against the next one-minute bar; the entry is capped at
  the decision close plus protection and adverse ticks and cancels when the bar opens beyond the
  cap. Stops are evaluated before targets, gaps fill at the adverse open, and EOD exits at 15:15.
  There are no partial fills, random rejections or parameter searches.
- Costs: brokerage 0.03% capped at ₹20, STT 0.025% on sell, exchange 0.00297%, SEBI 0.0001%, stamp
  0.003% on buy, GST 18% on brokerage+exchange+SEBI, no DP charge. Each component is rounded to
  paise before GST. Slippage is 1 tick + 1 spread tick per side, and 3 ticks in the stress window.
- The worker replays day-major: one candle load per trading day, then every window containing that
  day advances. It persists trades, intents, one equity point per window-day, per-window metrics,
  pooled run metrics (development+validation+holdout) and five draft promotion reviews.
- Promotion gates match `context/backtesting.md`: 200 holdout trades, positive net expectancy,
  profit factor 1.2, drawdown 8%, 70% positive walk-forward windows, positive stress expectancy.
  `historical_constituents` is `blocked` because no point-in-time NIFTY 50 snapshot exists;
  `paper_trading` and `actual_execution` are `not_evaluated` until R7/R8. An admin confirms
  `passed`/`failed`/`waived`; a failed or blocked gate must be waived with a note before a pass.
- Every run records `universeBasis=current_constituents` and `tickSizeBasis=current`. Corporate
  split/bonus factors are applied to history; unadjustable actions exclude the instrument from the
  window.
- R4 writes no `signals` rows and no order, fill or position row. `backtest_order_intents` is a
  simulation audit trail, not an order ledger.

## Job observability

- `job_runs` and `job_run_events` are written by the worker's `JobTrackingService`.
- The worker publishes ledger facts to the Redis channel `ai-trading:job-events`.
- The API's Socket.IO gateway (`/jobs`) authenticates the session cookie and forwards broadcasts.
- `/jobs` and `/jobs/[id]` patch the server-rendered rows from that stream and refetch on reconnect;
  the HTTP response remains authoritative on first render.
- Every outbound provider attempt is recorded in `external_api_calls` and broadcast to the job
  detail page. Failed calls keep a capped error body; successful bodies are not stored.

## Authentication and configuration

- Argon2id password hashes and opaque 32-byte session tokens hashed with SHA-256 in
  `user_sessions`.
- HttpOnly session cookie for the dashboard; the same opaque token is accepted as a Bearer token.
- Session expiry defaults to 12 hours (`SESSION_TTL_HOURS`).
- `CONFIG_ENCRYPTION_KEY` drives AES-256-GCM credential encryption. The API returns credential
  metadata only, never ciphertext.
- Versioned configuration: `configuration_versions` plus `strategy_config_bindings`; a strategy
  version must have a `parameters` binding and the runnable `orb-15m` version also binds `risk`,
  `cost` and `slippage`. The configuration types include `cost_model` and `slippage_model`.
- `TRADING_MODE` defaults to `offline`; the example uses `research`. `assertResearchMode()` accepts
  `offline`, `research` and `backtesting` and refuses `paper`/`live` at API and worker startup. The
  API also refuses when an active account is outside the accepted modes.
- `JWT_SECRET` and `JWT_EXPIRES_IN` exist for compatibility but sessions do not use JWTs.

## Verification and tests

- `pnpm lint` runs Oxlint across all projects and `scripts/check-boundaries.mjs`.
- `pnpm db:verify` expects 60 logical tables, one materialized view, at least 63 candle partitions,
  at least 15 quote partitions, 51 sync targets with status rows and primary mappings, 2191
  calendar days in 2022–2027, valid tick sizes, the evaluation and backtest tables/indexes, the
  seven dropped R3 columns absent, exactly one runnable `orb-15m` version active and bound, the
  cost and slippage configuration versions bound to it, the `backtest-execution`/`windows` checks,
  exactly one NIFTY 50 index and zero live orders.
- Integration tests start `postgres:17-alpine` through testcontainers and run migrations plus the
  seed. The R4 suite covers a single window, an eleven-window shortened suite, idempotent retry,
  cancellation and a failed window.
- The local real-data R4 proof pins `RELIANCE`; the other sync targets do not have in-range
  one-minute history in the development database.
- Broker-contract tests assert that the API does not import order, position or trading modules, that
  the Upstox adapter has no order method, and that placeholder order controllers have no routes.
- The Playwright suite is a single dashboard smoke test until a later release asks for more.

## Known open items

- The reviewed NSE calendar remains a fixture; replace it with an authoritative source before R6.
- The 18 live-token checks in the R2 appendix are still open until a production-like Upstox token
  is available.
- Production Azure hosting, static IP, managed Redis and KMS-backed key rotation are R6/R8 work.
- Metrics, alerting, retention policy for candles/quotes and the net-equity formula are not
  implemented.
- R3 delivers a session-scoped strategy contract, a static registry, the pure ORB evaluator, the
  research evaluation job and the evaluation dashboard. R4 delivers the shared session book,
  simulated fills, costs, equity, metrics, promotion reviews, the worker pipeline, the API and the
  backtest dashboard. R5–R9 remain unimplemented.
- The R3/R4 real-data gate is open: a real run needs complete NIFTY 50 index coverage for the
  chosen range. The synthetic testcontainers proof covers the persistence path; a real run records
  `index_*` skips when the index is incomplete.
- R4 cannot claim a historically accurate NIFTY 50. Every run is labelled
  `universeBasis=current_constituents` and the `historical_constituents` promotion gate remains
  blocked until a reviewed point-in-time snapshot exists or an admin waives it with a note.
- R4 cost rates are seeded defaults, not exchange law; confirm them against the broker contract
  note before any live release. Historical tick sizes, partial fills, participation caps and a
  market-impact model are not reconstructed.
- Daily loss and max drawdown are measured, not enforced in R4. Enforcement belongs to R5.
- Run creation accepts only sync-target equities that are fully covered for the range. A classified
  provider omission (`provider_gap` + `classification=provider_omission`) is exempt: it neither
  disqualifies the instrument nor produces a result row. Those instrument-days are written to
  `strategy_evaluation_exclusions`; an index omission excludes the whole day for every instrument.
- Provider gaps are repaired, classified and excluded, never filled. `historical-finalize` sweeps
  short days (monthly full-history sweep plus `POST /system/gaps/repair`); repeated identical
  refetches raise `provider_gap`. R3 gates on the bars it reads: a hole inside the decision window
  skips the instrument-day, a hole only in the exit window withholds the entry with
  `exit_window_incomplete`, and a short index decision window skips the day.

## Where to read more

- `docs/operations/implementation-notes.md` — implementation history and deviations.
- `docs/operations/r2-runbook.md` — token, backfill, resume and recovery procedure.
- `docs/operations/job-ledger.md` — job and event contract.
- `docs/operations/system-issues.md` — issue ledger and clear-on-success rules.
- `docs/operations/catalog-status.md` — fetch/data status precedence.
- `docs/operations/backtesting.md` — R4 suite, fill, cost, gate, pipeline and limitation runbook.
- `docs/operations/schema-column-audit.md` — column-level cleanup record.
- `docs/architecture/README.md` and `docs/architecture/adr-0001-pnpm-nx-monorepo.md` — boundaries
  and the monorepo decision.
