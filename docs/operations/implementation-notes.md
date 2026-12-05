# Implementation notes — monorepo setup

The plan of record is `context/monorepo-setup-plan.html`. This note records the versions and deviations that
were observed while executing it.

## Verified toolchain

| Tool              | Installed                                           |
| ----------------- | --------------------------------------------------- |
| Node.js           | 24.19.0 LTS                                         |
| pnpm              | 11.28.8                                             |
| Nx                | 22.7.12                                             |
| Next.js           | 16.4.2                                              |
| React / React DOM | 19.3.0                                              |
| NestJS            | 12.0.1                                              |
| TypeScript        | 5.9.3 (web, packages, tests) and 6.0.3 (Nest apps)  |
| Vitest            | 3.2.7 (web, packages, tests) and 4.1.12 (Nest apps) |
| PostgreSQL        | external — `DATABASE_URL` is the source of truth    |
| Redis             | Redis Stack (`redis/redis-stack`)                   |

## Deviations from the plan

1. **pnpm 11 rather than pnpm 12.** The installed Corepack-managed pnpm is 11.28.8. pnpm 11 already uses
   `allowBuilds` and stores workspace settings in `pnpm-workspace.yaml`, so the plan's configuration model is
   preserved.
2. **NestJS 12 rather than NestJS 11.** The current official Nest CLI generates Nest 12 with ESM/NodeNext,
   Vitest 4 and oxlint. The generated layout was kept; the CLI's Rust-based oxlint setup was extended to the
   entire workspace.
3. **Web build forces `NODE_ENV=production`.** Nx loads the root `.env`, which contains
   `NODE_ENV=development`. Next.js 16 fails to prerender its internal `_global-error` route when the build runs
   with `NODE_ENV=development`. The web build script is therefore `NODE_ENV=production next build`.
4. **`pnpm dev` starts the three apps, not every package watcher.** It first builds the shared packages, then runs
   `web`, `api` and `worker` in parallel. Start a package watcher separately with
   `pnpm --filter @ai-trading/<package> dev` when changing that package.
5. **The root layout keeps the shadcn tooltip provider and toaster.** They build correctly once the web build runs
   in production mode.
6. **Linting is Oxlint across the whole workspace.** All 16 projects use Oxlint 1.x, the Rust-based linter,
   with one root `.oxlintrc.json`. Nest apps use Vitest 4; web, packages and the cross-cutting test project use
   Vitest 3. Both run through Nx targets.
7. **The API runs on port 8000.** Port 4000 was already occupied in the local environment, so `API_PORT`, the
   Upstox redirect URI, Docker port mappings, Swagger/health URLs and every command reference now use `8000`.
8. **Stale dev processes are cleaned with `pnpm dev:stop`.** Interrupted `nest start --watch` or `node dist/main`
   processes can keep holding 3000/8000. `pnpm ports` shows listeners and `pnpm dev:stop` stops them.
9. **ESLint was removed in favour of Oxlint.** The previous mixed ESLint/oxlint setup is gone. Oxlint runs in every
   app, package and test project against the root config. The old Nx ESLint module-boundary rule is replaced by
   `scripts/check-boundaries.mjs`, which reads the Nx project graph and enforces the architecture contracts.

## Verification performed

```bash
pnpm lint                # oxlint across all projects + architecture boundaries
pnpm nx run-many -t typecheck test build
pnpm format:check
pnpm dev                 # web :3000, API :8000, worker
curl http://127.0.0.1:8000/api/v1/health
pnpm --filter @ai-trading/tests test:e2e
docker compose --env-file .env -f infra/docker/docker-compose.yml ps
pnpm db:generate && pnpm db:migrate
```

All 16 Nx projects pass typecheck, lint, test and build. The Playwright dashboard smoke test passes. Redis reports healthy, the external PostgreSQL is reachable through `DATABASE_URL`, and the R1 migrations are applied.

## R1 implementation notes

The plan of record is `context/r1-implementation-plan.html`. R1 is implemented end to end: schema, migrations,
seed, repositories, configuration management, API, dashboard, worker jobs and authentication.

### Database

- **56 logical tables + 1 materialized view.** The explicit M:N tables are
  `user_account_access`, `account_instrument_permissions`, `strategy_config_bindings` and
  `strategy_activations`.
- **Drizzle schema mirrors the database.** `packages/database/schema/*.ts` defines the tables, checks and simple
  indexes. `drizzle-kit generate` produces the base migration from `schema/drizzle.ts`.
- **Custom SQL is explicit.** `0001_partitioned_market.sql` creates the two partitioned tables and monthly
  partitions. `0002_foreign_keys.sql` adds every cross-table FK. `0003_indexes_constraints.sql` adds partial
  unique and BRIN indexes. `0004_immutability.sql` adds updated-at and append-only triggers.
  `0005_materialized_view.sql` creates `mv_instrument_daily_stats`. `0006_partition_maintenance.sql` adds
  partition helpers.
- **Migration runner.** `pnpm db:migrate` runs `packages/database/migrate.ts`, which applies numbered SQL files in
  order, records checksums in `schema_migrations`, and refuses to continue if an applied file changed.
- **End timestamps are nullable.** `effective_to`, `valid_to`, `deactivated_at`, `ended_at`, `closed_at`,
  `exit_at`, `finished_at` and similar columns are nullable so open-ended records do not need sentinel dates.
  Checks use `end IS NULL OR end > start`.
- **UUIDs.** Application repositories and the seed pass UUIDv7 values explicitly. The database fallback is
  `gen_random_uuid()` so raw SQL inserts still work.
- **Partition horizon.** Candle partitions cover 2022-01 through 2027-03 (63 partitions). Quote partitions cover
  2026-01 through 2027-03 (15 partitions). `ensure_market_partitions()` extends them.
- **R1 has no live orders.** The `orders` table exists for R5; R1 seeds and verifies zero rows.

### Seed

- The seed is idempotent and refuses to run without `SEED_OPERATOR_EMAIL` and `SEED_OPERATOR_PASSWORD`.
- Reference fixture: NIFTY 50 index and 50 NSE cash equities with known ISINs, all flagged
  `is_sync_target`, NSE/BSE exchanges, Upstox/simulated/CSV providers, two years of weekday calendar
  rows, the `orb-15m` strategy, parameter/risk/system configuration versions and their bindings.
- Upstox keys for the fixture are `NSE_EQ|<ISIN>` or `PENDING:<SYMBOL>` until the real instrument master is
  synced. The canonical `instruments.id` never changes.
- The seed writes one audit row per run. Reference and configuration counts remain stable.

### API and security

- **Authentication.** Argon2id password hashes, opaque 32-byte session tokens hashed with SHA-256 in
  `user_sessions`, HttpOnly session cookies, revocation and expiry. The web app stores the token in its own
  HttpOnly cookie and forwards it as a Bearer token from server components and the `/api/proxy` route handler.
- **Research-mode enforcement.** `assertResearchMode()` refuses to start the API or worker when
  `TRADING_MODE` is not `offline` or `research`. `SystemControlService.onModuleInit()` also refuses to start
  when an active account is outside those modes.
- **No order routes.** `OrdersModule`, `TradingModule`, `PositionsModule`, `RiskModule`, `BacktestsModule`,
  `ReportsModule` and `NotificationsModule` are no longer imported into the API. The tables remain for later
  releases.
- **Credentials.** `CONFIG_ENCRYPTION_KEY` drives AES-256-GCM envelope encryption. The API returns credential
  metadata only; ciphertext is never exposed.
- **API surface.** Health, auth, accounts, instruments (including coverage and fetch status),
  strategies, configuration, jobs, audit, settings (including provider state and provider-wide issues) and
  system status. See Swagger at `/api/docs`.
- **Ingestion writes.** A per-instrument fetch and a materialized-view refresh create `job_runs` and enqueue
  BullMQ jobs. R2 findings are written to the current-state `system_issues` ledger and are cleared by the
  operation that later succeeds; there is no acknowledge/resolve workflow.

### Worker

- `HistoricalDataModule` handles `historical-backfill`, `instrument-sync`, `calendar-sync` and
  `coverage-recompute`.
- `MaintenanceModule` handles `refresh-materialized-view` and `ensure-partitions`.
- Upstox is read-only. The adapter has no order, modify or cancel method.
- When `UPSTOX_API_KEY` or `UPSTOX_ACCESS_TOKEN` is empty, a provider job completes with
  `result.skipped=true` and a clear reason instead of failing the worker.
- The calendar sync uses the checked-in NSE fixture because Upstox does not expose a market-calendar endpoint.
  Replace it with a reviewed calendar source before R6.
- Scheduled jobs: instrument and calendar sync at 08:00 IST, materialized-view refresh at 16:00 IST, partition
  maintenance on the first of the month. `WORKER_SCHEDULES_ENABLED=false` disables them.

### Dashboard

- Operator routes: `/`, `/accounts`, `/accounts/[id]`, `/instruments`, `/instruments/[id]`, the coverage day
  detail, `/issues`, `/strategies`, `/strategies/[id]`, `/jobs`, `/jobs/[id]`, `/api-calls`, `/audit` and
  `/settings`. Issue details open in a dialog rather than a dedicated route.
- Server components read the API through `apps/web/src/lib/api.ts`; browser mutations call the API through
  `apps/web/src/lib/api-browser.ts` and the `/api/proxy/[...path]` route handler, so the token stays HttpOnly
  and each write appears in the browser network tab.
- `apps/web/src/proxy.ts` protects every route except login and auth callbacks. Next.js 16 replaced the
  `middleware` convention with `proxy`.
- The dashboard is dark-first, responsive at 390px, and shows the active trading mode on every screen.

### Deviations and follow-ups

1. **Migration order.** The plan's `0001_platform` depends on `providers` and `instruments` created in
   `0002_reference`. The implementation uses a dependency-correct order: generated base schema, then partitioned
   market tables, foreign keys, indexes, immutability, view and maintenance. The logical grouping is unchanged.
2. **Seed requires a password.** Per the R1 decision, the seed fails until `SEED_OPERATOR_PASSWORD` is set. It
   never prints or stores plaintext.
3. **Calendar source.** The R1 calendar is a fixture. The plan's implementation check for an authoritative
   special-session calendar remains open.
4. **Upstox status strings.** The mapping is covered by unit tests but must be confirmed against a live order book
   before R5.
5. **Net equity formula.** The R1 schema stores the inputs; the exact formula remains an R5/R6 check.
6. **Retention and KMS.** Candle retention, quote retention and key rotation ownership remain operational
   decisions before R7.
7. **Future Drizzle generation.** The R1 custom SQL uses the `0001`–`0007` range. Before running
   `drizzle-kit generate` in a later release, point it at a fresh output directory or rename the generated file to
   the next free number; do not overwrite the checked-in custom migrations. The runtime applies
   `packages/database/migrations/*.sql` in filename order.
8. **Instrument master size.** The first real sync can be large; `INSTRUMENT_SYNC_LIMIT` caps the fixture-sized
   R1 run. Raise it deliberately and monitor the transaction.

### Verification performed

```bash
pnpm db:migrate
pnpm db:seed
pnpm db:verify
pnpm --filter @ai-trading/tests test:integration
pnpm --filter @ai-trading/domain test
pnpm --filter @ai-trading/configuration test
pnpm --filter @ai-trading/adapters test
pnpm --filter @ai-trading/api test
pnpm --filter @ai-trading/api build
pnpm --filter @ai-trading/worker build
pnpm --filter @ai-trading/web build
```

The database verification reports 56 logical tables, 1 materialized view, 63 candle partitions, 15 quote
partitions, zero live orders and a parameters binding for every strategy version. The API smoke test covers
login, every read route, configuration create/idempotency/diff/bind, settings update and a bounded backfill. The
worker processes the backfill and records a skipped result when Upstox credentials are empty. The Playwright
suite is a single desktop dashboard smoke test with no page or server errors.

### Infrastructure layout

- `infra/docker/docker-compose.yml` starts Redis Stack only. PostgreSQL is external and configured solely
  through `DATABASE_URL` in the workspace `.env`. RedisInsight is available at http://localhost:8001.
- `infra/docker/docker-compose.apps.yml` composes the API, worker and web containers against that external
  database and the Compose Redis service.
- `.dockerignore` remains at the repository root because Docker only reads it from the build context root; the
  Dockerfiles still use the repository root as their build context.

## R2 implementation notes

The plan of record is `context/r2-implementation-plan.html`. R2 adds historical ingestion, strict
coverage, the instrument catalog and the quality workflow without changing the modular monolith or the
R1 lifecycle tables.

### Database

- **60 logical tables at the end of 0008.** `0008_r2_ingestion_quality.sql` adds gap fields to
  `market_data_coverage`, dedupe and lifecycle fields to `data_quality_issues` (replaced by
  `system_issues` in 0015), a unique raw-payload key and `instrument_data_status`.
- The migration is additive. It preflights duplicate raw payloads before creating the unique index and
  preserves legacy resolved/ignored issues with an explicit migration note.
- The seed flags the 51 reference instruments as `is_sync_target`, creates one status row per target,
  a 2022–2027 NSE calendar, corrected tick sizes and a research-mode account/system setting.
- `0009_process_tracking.sql` added the first job stage columns and the append-only
  `job_run_events` stream behind `/jobs`.
- `0010_drop_universes.sql` replaces versioned instrument universes and strategy membership rows with
  `instruments.is_sync_target`.
- `0011_drop_daily_validation.sql` removes the daily-oracle validation feature: the
  `market_data_daily_validation` table, the coverage comparison columns and the `partial_reconciled`
  data status.
- `0012_drop_ingestion_runs.sql` removes the per-chunk `market_data_ingestion_runs` ledger.
- `0014_job_ledger_v2.sql` rebuilds `job_runs` and `job_run_events` as the current ledger: one row per
  BullMQ job, typed `instrument_id`, structured `error`, six event columns (`stage`, `type`,
  `occurred_at`, `data`) and a `latest_event_id` pointer. The old ledger is discarded by design.
  At this point the database has 55 logical tables; `0018_external_api_calls.sql` adds the 56th.
- `0015_system_issues.sql` drops `data_quality_issues` and creates `system_issues`, a current-state
  ledger with `source`, `kind`, `severity`, provider/instrument scope, a unique `dedupe_key`,
  occurrence counters and a mechanism-owned `payload`. Resolved rows are deleted, not stored.
- `0016_drop_redundant_columns.sql` removes the columns listed in
  `docs/operations/schema-column-audit.md`: duplicate timestamps, cash/INR/IST constants,
  same-row calculations and unused reserved-feature fields. The `positions` open-position guard
  moves from the derived `status` to `closed_at IS NULL`. No logical table is dropped.
- `0018_external_api_calls.sql` adds `external_api_calls`, the append-only ledger of every outbound
  network request: one row per attempt with service, operation, instrument, latency, status,
  classified outcome, the three-bucket `request_scope` and a capped error body. Successful
  response bodies are never stored — the payload tables already own them. The maintenance job
  deletes rows older than 90 days, so the ledger stays a debugging surface rather than an archive.
- `0019_drop_job_runs_group_id.sql` drops `job_runs.group_id`, which was written once per fetch as a
  fresh UUID and never read by a query, rollup or cancellation. The partial index on the column
  drops with it.
- `pnpm db:verify` asserts 56 tables, the R2 tables and indexes, 51 sync targets, 51 status rows,
  51 primary mappings, valid tick sizes, calendar coverage and zero orders.

### Provider and pipeline

- `packages/adapters` owns the read-only V3 historical, intraday, holidays and timings calls,
  error classification and the rate-limiter interface. It still has no order method.
- `packages/market-data` owns tuple normalization, IST/UTC conversion, session windows, strict
  coverage, gap runs, the 20-rule active catalog, dedupe keys and catalog status precedence.
- The worker runs one job per instrument, iterates month chunks inside that job, and records one
  `progress` event per chunk on the job timeline. It also runs a Redis-backed three-window provider budget,
  retry/backoff and cooperative cancellation.

### API and dashboard

- The catalog-first surface adds instrument coverage status, per-instrument fetch/cancel/recompute,
  coverage day detail and the current-state issue ledger. Jobs expose instrument children and progress;
  settings expose provider state and provider-wide issues. Every mutation records an audit row.
- A broker-contract test asserts that the API does not import order, position or trading modules, that
  the Upstox adapter has no order method and that the placeholder order controller has no route.
- Reference sync and corporate-action import require the global `admin` user role.
- The dashboard adds `/instruments/[id]`, its coverage day detail, issue dialogs on the instrument and
  settings pages, and the instrument table inside `/jobs/[id]`. Job views patch from the Socket.IO event
  stream and refetch on reconnect instead of polling.

### Open checks

The 18 checks in the R2 appendix remain open until a live token is available. The most important are:
first/last bar labeling, response ordering, zero-volume index behavior, daily-versus-minute volume
tolerance, 2022–2026 special-session windows, tick-size history, `Retry-After` behavior, BOD refresh
time and the NIFTY index identity test. The checked-in fixtures are provisional where marked.

### Verification performed

```bash
pnpm db:migrate
pnpm db:seed
pnpm db:verify
pnpm nx run-many -t typecheck -p api web worker tests
pnpm nx run-many -t test -p domain configuration market-data adapters api worker web
```

The external PostgreSQL migration 0008 applied successfully, the R2 seed completed and `db:verify`
reported the R2 tables, 1 materialized view, 63 candle partitions, 15 quote partitions, 51 sync targets
with status rows and primary mappings, 2191 calendar days and zero orders. The subsequent
`0010_drop_universes.sql`, `0011_drop_daily_validation.sql` and `0012_drop_ingestion_runs.sql`
migrations leave 55 logical tables; `0018_external_api_calls.sql` brings the current count to 56.

### Live read-only checks (2026-10-27)

A live, read-only Upstox smoke test was run with the operator token. No order endpoint was called.

| Check             | Result                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| Instrument master | 82,291 rows. RELIANCE tick 10 paise, HDFCBANK 5, MARUTI 100; NIFTY 50 index has no tick.                   |
| Tick transform    | The paise-to-rupee transform produces 0.1000, 0.0500 and 1.0000 as required.                               |
| Historical order  | January 2022 RELIANCE returned 7,500 minute bars in descending order. Sorting is required.                 |
| Bar labeling      | After sorting, the first bar is 09:15 and the last is 15:29; 15:30 is excluded.                            |
| Daily oracle      | 20 daily rows. Minute volume was 1.0583% below daily volume for the month. (Feature removed in 0011.)      |
| Holidays          | The current-year endpoint returned 22 rows and revealed that the provisional 2026 fixture had wrong dates. |
| Timings           | NSE on 2026-10-23 was 09:15–15:30 IST; the 2026 Muhurat session is 14:20–15:30 IST.                        |

Consequences:

- The provisional 2026 holiday fixture was replaced with the live list. Settlement holidays where NSE
  remains open are not treated as market holidays.
- Special sessions can fall on a weekend. The calendar now treats a reviewed special session as a
  trading day even when the weekday is Saturday or Sunday. 2026-02-01 is a normal 09:15–15:30 Budget
  Day session and 2026-11-08 is the 14:20–15:30 Muhurat session.
- The daily-versus-minute volume tolerance default was provisionally 2% (`0.02`), not the plan's
  0.5%, because the observed RELIANCE January 2022 difference was 1.0583%. Open check #4 is closed by
  removal: `0011_drop_daily_validation.sql` drops the oracle and leaves strict coverage only.
- A full backfill was **not** started. The plan's stop condition applied at the time; the daily-oracle
  feature was later removed, so completeness now rests on strict coverage alone.
- `0013_instrument_day_coverage.sql` replaces `market_data_coverage` with `instrument_day_coverage`:
  `instrument_id`, `trading_date`, `expected_bars`, `stored_bars`, `checked_at`. The verdict, gap
  metrics and evidence blob were dropped because they are derived; `not_applicable` rows were dropped
  because the calendar and listing window already express that. The table is a rebuildable cache,
  refilled by the `coverage-rebuild` job (`POST /system/coverage/rebuild`) or the nightly
  `coverage-recompute`.

### Calendar correction (2026-11-26)

The NSE fixture was corrected against `/v2/market/timings` and the V3 candle counts for RELIANCE:

- `2024-01-22`, `2024-05-20` and `2024-11-20` are NSE closures and no longer expect bars.
- The `2024-11-01` Muhurat session is `18:00-19:00` IST and `2025-10-21` is `13:45-14:45` IST.
- Special sessions added: `2023-11-12` (Sunday Muhurat), `2024-01-20` (Saturday, `09:15-15:30`), `2024-03-02` (Saturday, `09:15-10:00` and `11:30-12:30`), `2024-05-18` (Saturday DR), and `2025-02-01` (Saturday Budget Day, `09:15-15:30`).
- `trading_calendar.session_breaks` records the `2024-03-02` and `2024-05-18` `10:00-11:30` suspensions, so break minutes are not expected bars.
- `calendar-sync` now prunes coverage rows and coverage-owned issues for dates that stop being trading days, then refreshes instrument statuses.
- `calendar-sync` audits non-trading dates in the last `CALENDAR_RECONCILE_LOOKBACK_DAYS` (default 90) using `/v2/market/timings` plus a RELIANCE candle probe. A provider session with candles raises a critical `calendar_mismatch` audit issue; the reviewed fixture is not changed automatically.

Provider 1-minute gaps (70 bars across six days) remain unchanged and are not filled or synthesized.

### Finalize catch-up (2026-11-27)

`historical-finalize` repairs gaps instead of only the newest session:

- It reads the last `FINALIZE_LOOKBACK_SESSIONS` (`10`) trading sessions from the calendar and asks `getIncompleteSessionTargets` for the `(instrument, date)` pairs whose coverage row is missing or short.
- Only those pairs are force-refetched, so a session missed while the worker was down is repaired on the next scheduled run without re-downloading healthy instruments.
- Per-pair failures are recorded as `DQ-026` and counted in `result.failed` with `result.partial=true`; the job still succeeds and the pair stays a gap, so the next run retries it.
- The unused `catchUp` payload flag and the single-date `finalizeDates` helper were removed; there is no manual catch-up endpoint.
- First run repaired `2026-11-23`, which no scheduled run had finalized: `333` gaps across `50` instruments in the `2026-11-12`–`2026-11-26` window, `0` failures, `124,875` rows written.

### Data-quality corrections (2026-11-26)

- Candle decimals are written at the database scale (`numeric(20,4)`) and revision checks compare numerically. A refetch of unchanged bars no longer records `provider_revision`.
- The NIFTY 50 index tick is `0.0500`, matching the observed price grid. Equity ticks come from the live Upstox master.
- `tick_size_mismatch` is now one warning per instrument and tick value, not one per trading day. A backfill rechecks the instrument once and clears the previous warning.

### Refresh plans from recomputed coverage (2026-12-01)

An operator refresh (`POST /instruments/:id/fetch`, `missing_only`) could stop after showing the
elapsed sessions as missing. Coverage is a projection that stops at the last recompute; a month with
`10` stored complete days was judged complete because no row existed for the next `2` sessions. The
fetch skipped that month, the final recompute wrote `missing` coverage and `DQ-003` issues for the
two days, and a second refresh fetched them only because the first run had created the rows.

- The worker now recomputes coverage from the last stored row through the plan's `to` before it
  builds the skip decision and the gap baseline. Sessions that elapsed since the last recompute are
  therefore visible before the provider is asked for anything.
- `isMonthComplete` now counts scheduled sessions from `trading_calendar` and requires a complete
  coverage row for each one. A month with a missing row or a short day is no longer complete.
- The fetch preview uses the same rule, so a stale month is reported as a request instead of a skip.

### Current-session candles use the intraday endpoint (2026-12-01)

The Upstox historical V3 endpoint returns no candles for the running IST date. Any historical chunk
that reaches today is now split before the request:

- History through yesterday uses `/v3/historical-candle/:key/minutes/1/:to/:from`.
- Today uses `/v3/historical-candle/intraday/:key/minutes/1`.

Both requests are rate limited, retried, archived as separate raw payloads and attributed to the
chunk, so a single-day repair for today calls only the intraday endpoint and no historical request
is made for today. The calendar special-session audit uses the same rule when its probe date is
today. Backfill, finalize and intraday sync therefore agree on how the current session is fetched.
Before the run closes, a backfill that reaches today recomputes today's coverage and retries the
session on its own if it is still short, so one refresh fills the current day instead of requiring a
second refresh.

## R3 — strategy registry and opening-range breakout (2026-11-24)

### Delivered

- Session-scoped strategy contract v2 in `packages/trading-engine`; supporting data types, reason
  codes, runtime statuses and the shared ORB parameter schema/defaults in `packages/domain`.
- Pure indicator math (five-minute rollup, cumulative VWAP, seeded EMA, median, direction-aware
  tick rounding) and the deterministic ORB session evaluator in `packages/strategies`.
- Static registry keyed by `strategies.code`, `code_ref` parsing, deep schema equality and `ajv`
  parameter validation.
- Migrations `0020_r3_strategy_evaluation.sql`, `0021_r3_drop_dead_columns.sql`,
  `0024_r3_evaluation_exclusions.sql` and `0025_merge_legacy_strategy_version.sql`; 59 logical
  tables and one materialized view.
- `orb-15m` version 1 is the seeded runnable version (`opening-range-breakout@1.0.0`) with the shared
  schema and bindings to the existing parameter, risk and system configuration versions. Fresh
  installs seed only this version; later versions are created by the operator.
- `strategy-evaluation` job, worker processor and module registration, day-batched evaluation,
  per-day delete/insert idempotency, cancellation between days and progress per day.
- API create/list/detail/results/signals/cancel routes with admin-only mutation, pinned configs,
  universe snapshot, active-run `409`, queue rollback and audit actions
  `strategy.evaluation_run.created` / `.cancelled`.
- Runtime status on `GET /strategies` and `GET /strategies/:id`, plus the `/strategies/[id]/evaluations`
  and run-detail dashboard routes.

### Decisions and deviations

- The shared ORB schema includes the seeded `strategy` key and the documented optional parameters so
  the immutable configuration v1 remains valid without being rewritten.
- Strategy version consolidation (2026-12-02): fresh databases seed a single runnable version 1
  (`opening-range-breakout@1.0.0`) and no `r1-seed` fixture. An upgraded R1/R2 database keeps its
  immutable `r1-seed` row and gets a runnable fallback; migration
  `0025_merge_legacy_strategy_version.sql` merges an existing pair by disabling the version
  immutability trigger inside the migration transaction, re-pointing references and deleting the
  duplicate. This deliberately deviates from the R3 plan's two-version provenance for new installs.
- `signal_at` is the bar close; `candle_start` is the bar start.
- R3 enforces the plan's one-open-position session book even if a config says more. Values above one
  are not implemented in this release.
- The evaluator treats any incomplete decision bar as `decision_bar_incomplete` for the day and any
  missing index decision bar as `index_data_gap`; both are visible skipped results, never filled.
- Volume history and NIFTY EMA history are loaded from prior complete sessions/day-batched; the
  worker never holds a year of candles in memory.
- No browser verification was performed by policy. Verification is lint, typecheck, unit,
  broker-contract and testcontainers integration tests plus `db:verify`.

### Provider-gap policy (2026-11-27)

Provider holes are treated as evidence, never as missing values to fill.

- **Repair before interpreting.** `historical-finalize` force-refetches every short
  `(instrument, date)` pair in its window. A full-history sweep runs monthly (`45 8 1 * *`) and
  from `POST /system/gaps/repair`. It rebuilds coverage first, then pages through short days with
  `GAP_SWEEP_MAX_TARGETS` (5000) and `GAP_SWEEP_MAX_PAGES` (4), returning `nextCursor` when
  truncated. A `provider_omission` is skipped for `GAP_SWEEP_OMISSION_COOLDOWN_DAYS` (30). The
  monthly run passes `attempts: 3`, so an identical refetch can become permanent in one run.
- **Every refresh classifies.** `historical-backfill` now runs the same short-day classification
  after a clean refresh and returns `gapRepair: { attempted, repaired, unrepaired, permanent }`.
  A refresh with failed chunks does not classify, because the hole may simply not have been fetched.
- **Classify the residue.** A refetch that leaves the day short raises `provider_gap` (DQ-027) with
  `attempts`, `identicalRefetch`, `consecutiveIdentical`, `fingerprint` and `classification`.
  Identity compares a hash of the stored minute starts, not only the bar count. Three consecutive
  identical refetches mark it `provider_omission`; a successful refetch clears the row.
- **Actionable vs permanent.** A `provider_omission` and the matching validation rows for the same
  day stay in the ledger but are excluded from `open_critical_issues`; the R4 preflight treats them
  as an exclusion on a required day, never as an unrepairable blocker.
- **Gate on the bars the strategy reads.** R3 now loads the day's final candles before deciding
  eligibility. An index hole before `entryWindowEnd` skips the day with
  `index_insufficient_coverage`; a hole after it is tolerated. An equity hole before
  `entryWindowEnd` skips that instrument with `coverage_partial`; a later hole keeps the day
  eligible but marks the instrument in `unverifiableExitInstruments`, so the evaluator withholds
  any qualifying entry with `exit_window_incomplete`. The diagnostics record
  `toleratedGapMinutes`.
- **No synthesis.** A missing minute is never filled, interpolated or proxied. The run reports
  `coverage.instrumentDays`, `coverage.skipped`, `coverage.evaluablePct` and
  `coverage.skippedByReason` on the job result. The release gate is at least 99% evaluable
  instrument-days with every skipped row carrying a reason; a run below the gate is reviewed, not
  failed automatically, because the first in-range days are legitimately `warmup`.
- **Equity decisions stay conservative.** A provided 5-minute bar is not used to rebuild a missing
  1-minute bar. A short decision bar keeps the instrument-day skipped; a late hole withholds the
  entry rather than assuming an exit path.
- **Quality scans are operator-triggerable.** `POST /system/quality-scan` accepts `full`,
  `instrumentId` and `days`. A full scan starts at `HISTORY_START`, and the worker checks
  cancellation between instruments.
- **Tick mismatches are aggregated.** DQ-011 is written once per instrument-day with
  `misalignedBars`, a tuple sample, `observedGranularity` and `tickSizeSuspected`. A granularity
  smaller than the stored tick is evidence for a reference-master correction, not 20,000 upserts.
- **Corporate-action candidates are index-aware.** DQ-020 compares the stock gap with NIFTY 50.
  An action-like ratio (`0.5`, `0.1`, `2`, …) beyond the index move is critical; a move explained by
  the index is `market_move`, and a stock-specific non-action move is `unexplained_move`. Both stay
  as warnings with the index gap and excess in the payload. The detector evaluates the union of the
  scan window and every date that already carries its finding, so a daily 10-day scan cannot delete
  older evidence. Known `announced`, `confirmed` and `applied` actions suppress the finding.

### Evaluation eligibility and provider exclusions (2026-11-29)

- **Only fully covered instruments are eligible.** `GET /strategies/:id/evaluation-instruments`
  scores every sync-target equity over the selected range: a day is usable only when strict
  coverage is complete, or when the day is a classified `provider_omission`. Any other missing or
  partial day marks the instrument `incomplete` and the run dialog disables it with the unresolved
  count. `POST /evaluation-runs` enforces the same rule with a `422` and per-instrument reasons; an
  empty `instrumentIds` list resolves to every eligible instrument, not every sync target.
- **Exemptions are day-scoped.** Instrument and index omissions are read from `system_issues`
  (`source='ingestion'`, `kind='provider_gap'`, `repair.classification='provider_omission'`),
  matching the existing R4 preflight contract. Unclassified `retry` gaps and every validation
  `gap`/`missing_bar`/`coverage_shortfall` remain resolvable and disqualify the instrument.
- **Excluded, not inferred.** `strategy_evaluation_exclusions` stores one row per removed
  instrument-day with `scope='instrument'` or `scope='market'` (index omission), the issue id and
  repair evidence. Excluded days are absent from `strategy_evaluation_results`, so they do not
  count as instrument-days or skipped days. The run detail page shows the exclusion ledger and the
  job result adds `coverage.excluded`.
- **Range-only scope.** Eligibility checks `fromDate`–`toDate`; the pre-range warm-up sessions stay
  a runtime `warmup` skip as before.

### Open checks

1. NIFTY 50 index coverage for the evaluation range. The gate remains open until a reviewed backfill
   report includes the index; otherwise a real run records `index_*` reasons.
2. Corporate-action import completeness for the selected universe.
3. Historical tick-size changes inside a range are not reconstructed.
4. The below-VWAP rule is only reachable after an earlier decision bar raises cumulative VWAP above
   a later bar that still closes above the opening-range high.
5. Costs, slippage, fills, equity curve and metrics were delivered in R4.
6. `RELIANCE` is stored with tick size `0.1000`, while the observed minute prices include `0.05`
   increments. DQ-011 now records `observedGranularity` and `tickSizeSuspected` instead of one row
   per bar. Confirm the Upstox master value before correcting the instrument row or fixture.

## R4 — shared backtesting and simulated execution (2026-12-05)

### Delivered

- `packages/contracts/backtesting` owns the whole R4 vocabulary: suite/window planning, fill math,
  the NSE cash-intraday cost model, slippage, corporate-action adjustment, equity, metrics,
  promotion gates and API/UI shapes. `packages/backtesting` re-exports it and adds the simulated
  execution port.
- The ORB session loop is extracted into `packages/strategies/opening-range-breakout/session-book.ts`
  and parameterised by an execution port. R3 keeps its default fill-at-limit port; R4 injects the
  next-bar conservative port. The existing R3 golden tests are unchanged and pass.
- The worker `backtest-execution` processor runs `prepare → windows → finalize` on the
  `backtest-execution` queue with concurrency 1. The shared `StrategySessionDataService` is extracted
  from the R3 evaluator, and the replay is day-major: one candle load per trading day, then every
  window containing that day advances.
- The API exposes create/list/summary/detail/windows/trades/intents/equity/metrics/reviews/cancel
  and `GET /backtests/instruments`; create/cancel/review confirmation are admin-only. Swagger
  decorators are explicit.
- The dashboard adds `/backtests` and `/backtests/[id]` with the suite summary, window table,
  equity/drawdown charts, trade and unfilled-intent tables, metric cards, promotion confirmation
  and the pinned-configuration tab.
- The seed creates `cost_model/nse-cash-intraday` v1 and `slippage_model/nse-cash-intraday` v1 and
  binds them to the runnable `orb-15m` version with roles `cost` and `slippage`.
- The mode guard accepts `offline`, `research` and `backtesting`; `paper` and `live` remain refused.
  No order route and no broker write method were added.

### Decisions and deviations

- **Migration split.** The plan specified one `0026_r4_backtesting.sql`. The as-built sequence is
  `0026_r4_backtesting.sql` (runs, windows, trades, intents, equity, metrics, reviews, config/job
  checks), `0027_r4_backtest_artifacts_deletable.sql` (cascade/delete behaviour needed by the
  idempotent `prepare`) and `0028_drop_backtest_run_name.sql` (removes the user-supplied run name;
  the UI derives a label from strategy, mode and dates). `0001`–`0025` were not edited.
- **Run-level metrics pool the base windows.** `BACKTEST_RUN_SUMMARY_WINDOW_TYPES` is
  `development|validation|holdout`. Overlapping walk-forward and stress windows are reported per
  window and are deliberately not summed into the run row.
- **Eleven-window synthetic proof.** The testcontainers suite now creates eleven shortened windows
  (three base, seven contiguous walk-forward, one stress) and asserts all eleven complete and the
  five draft reviews are written. The 11-window preset itself is covered by the contracts planner
  unit test.
- **Real-data proof.** The local database has one-minute history for `RELIANCE` and `NIFTY 50`
  only. The Phase 7 real suite therefore pins `instrumentIds=[RELIANCE]` and runs the full
  2022-01-01 → 2026-09-30 preset. Other sync targets are correctly reported `incomplete` by
  `GET /backtests/instruments`.
- **No browser verification.** Verification is lint, typecheck, unit, integration, broker-contract
  and `db:verify`; visual review remains the operator's.

### Verification performed (Phase 7)

- `pnpm lint` — all 17 projects plus the boundary and contracts-ownership checks pass.
- `pnpm typecheck` — all 17 projects pass.
- `pnpm test` — contracts (213 tests), strategies (44), trading-engine (9), adapters (19),
  backtesting (7), database (6), web (16), configuration (4), observability (8) and tests pass.
- `pnpm --filter @ai-trading/tests test:integration` — 4 files / 23 tests pass, including the
  R4 single run, eleven-window suite, idempotent retry, cancellation and failed-window cases.
- `pnpm --filter @ai-trading/tests test:broker-contracts` — 3 files / 10 tests pass.
- `pnpm db:verify` — 60 logical tables, one materialized view, 63 candle partitions, 15 quote
  partitions, the R4 tables/columns/indexes, both configuration families and bindings, the
  `backtest-execution`/`windows` checks and zero live orders.
- A real suite was created through `POST /api/v1/backtests` (202 + 11 planned windows) and executed
  by the registered worker processor: completed in 74.8 s and again in 72.3 s, peak worker RSS
  ~212 MB summed across the two running workers, 557 trades, 1,137 intents, 1,796 equity points,
  312 metrics and 5 draft reviews. Two independent runs produced identical counts, metrics, net
  P&L (−₹251,025.87) and identical MD5 hashes of the trade, intent, equity and metric rows, which is
  the determinism proof.

### Open checks

1. Historical NIFTY 50 constituent snapshot: source, approval and storage. Until it exists the
   `historical_constituents` gate blocks a passing review without an explicit waiver.
2. Confirm the seeded brokerage, exchange, stamp and GST rates against a real broker contract note.
3. Historical tick-size changes (including the April 2025 revision) are not reconstructed.
4. Bid/ask and spread calibration: R4 uses ticks because no historical quotes exist.
5. Partial fills, participation caps and market impact are not modelled.
6. Holdout discipline depends on the operator; R4 only surfaces prior holdout use.
7. A full 50-equity suite runtime on production-like data remains unmeasured.
8. Daily loss and max drawdown are measured, not enforced; enforcement belongs to R5.
9. NIFTY 50 index coverage for the full suite range is incomplete; those days are `index_*` skips.
10. Cost-model changes must create a new configuration version, never edit a historical one.
11. The Phase 7 local runs were served by long-lived `pnpm dev` worker processes started before the
    latest package rebuild, so `job_runs.started_at` is null for those two backtest jobs while the
    stage events and `finished_at` are present. Run duration was read from
    `backtest_runs.started_at/finished_at`. Restart the worker after a package rebuild to keep the
    job-ledger duration populated.
