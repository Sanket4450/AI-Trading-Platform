# R2 operations runbook

R2 turns the R1 cockpit into a research data platform. It ingests Upstox V3 1-minute history,
proves completeness with strict coverage, and still cannot place an order.

## Prerequisites

- Node.js 24, pnpm 11.28.8.
- PostgreSQL 17+ reachable through `DATABASE_URL`.
- Redis Stack for BullMQ and the global provider budget.
- `TRADING_MODE=research` or `offline`. `backtesting`, `paper` and `live` are refused at startup.
- `CONFIG_ENCRYPTION_KEY` for credential storage.
- Optional `UPSTOX_API_KEY` and `UPSTOX_ACCESS_TOKEN` for live ingestion. Without them provider jobs
  complete as `succeeded` with `result.skipped=true`.

## First setup

```bash
pnpm install
cp .env.example .env
# Set DATABASE_URL, SEED_OPERATOR_EMAIL, SEED_OPERATOR_PASSWORD, CONFIG_ENCRYPTION_KEY.
pnpm docker:up
pnpm db:migrate
pnpm db:seed
pnpm db:verify
```

`pnpm db:seed` flags the 51 seeded instruments as `is_sync_target`, creates a 2022–2027 NSE calendar
fixture, corrected tick sizes and one `instrument_data_status` row per target. The fixture is
provisional where marked; reconcile it with NSE circulars before relying on it for promotion.

## Daily operation

| IST time | Days         | Job                         | Purpose                                                        |
| -------- | ------------ | --------------------------- | -------------------------------------------------------------- |
| 08:00    | Mon–Fri      | `instrument-sync`           | Refresh the BOD master, mappings and tick sizes.               |
| 08:05    | Mon–Fri      | `calendar-sync`             | Reconcile the current year with Upstox holidays and timings.   |
| 08:15    | Mon–Fri      | `historical-finalize`       | Finalize every incomplete session in the last 10 trading days. |
| 08:30    | Mon–Fri      | `ingestion-reconcile`       | Recover stale runs — heartbeat-expired and queue-abandoned — and refresh their status. |
| 16:00    | Mon–Fri      | `intraday-sync`             | Capture the current session; the last bar stays non-final.     |
| 16:15    | Mon–Fri      | `coverage-recompute`        | Recompute strict coverage and project instrument status.       |
| 16:30    | Mon–Fri      | `quality-scan`              | Scan the last 10 trading days.                                 |
| 18:00    | Mon–Fri      | `refresh-materialized-view` | Rebuild the daily projection once.                             |
| 09:00    | Saturday     | `quality-scan` (full)       | Full integrity scan.                                           |
| 08:00    | 1st of month | `ensure-partitions`         | Create future candle and quote partitions; purge call ledger.   |

Every market-data schedule checks the reviewed calendar first. `WORKER_SCHEDULES_ENABLED=false`
disables all schedules for maintenance.

### Reading the provider call ledger

Each job page lists every outbound request the run made under **External API calls**: operation,
outcome, status, latency and start time. The eye action opens the exact call with the rebuilt
request URL, path/query/body values and, for failures only, the provider error payload.

**API calls** in the sidebar is the same table across every run, with service/outcome filters,
free-text search on operation, service, instrument symbol and job name, and keyset pagination.

- Outcomes are the retry vocabulary: `throttled`, `timeout`, `network_error` and `server_error` are
  retryable; `auth_error`, `client_error` and `contract_error` need a fix, not a retry.
- Successful response bodies are never stored. If a call succeeded and the data is wrong, look at
  the instrument coverage or the raw payload table instead.
- `ensure-partitions` deletes calls older than 90 days on the 1st of each month, so the oldest
  rows can be up to ~120 days old.

`instrument_day_coverage` is a rebuildable cache. To clear it and recompute every sync target from
2022-01-01 to the latest completed session, queue `coverage-rebuild`:

```bash
curl -X POST http://localhost:8000/api/v1/system/coverage/rebuild -b cookies.txt
```

The endpoint returns the queued job run; watch it on `/jobs`. It deletes no candles and edits no
system issues.

The 08:30 reconciliation sweep can be run on demand (admin only) when a job looks stuck:

```bash
curl -X POST http://localhost:8000/api/v1/system/ingestion/reconcile -b cookies.txt
```

It recovers runs whose heartbeat expired and runs whose queue entry is gone, records each recovery
as a `stale_job` issue and refreshes the affected instrument status. A run still waiting in the
queue is left alone, so a long backlog is never marked failed.

## Token procedure

1. Generate the access token in the Upstox developer portal.
2. Put it in `.env` as `UPSTOX_ACCESS_TOKEN`. Never commit `.env`.
3. Restart the worker so the new environment is loaded.
4. Retry failed chunks from the backfill detail page. Completed chunks are skipped.
5. A 401 fails fast with a token message; the system does not retry a token storm.
6. A 429 pauses the global Redis budget, honours `Retry-After` and retries with jitter.

R2 does not store the token in `broker_credentials`; that remains an R6 concern.

## Initial backfill

The catalog is the entry point.

1. Open `/instruments`.
2. Select one row or a set, choose `missing only`, and press **Preview**.
3. Confirm the resolved instrument count, blocked mappings, sessions, requests and skipped months.
4. Press **Confirm and launch**. A second request for an active instrument returns the existing run.
5. Watch rows move through Queued, Fetching, Verifying and then their data status.
6. Open `/instruments` for per-instrument coverage and its month grid; open a row for runs, issues
   and the coverage day detail.
7. Open `/jobs` and select the plan row for instrument progress, then export or record the
   acceptance evidence from its instrument table.

The first full run is roughly 2,958 monthly requests for 51 instruments. The provider budget, not
network latency, dominates: at 1,600 requests per 30 minutes the floor is about 45 minutes.

## Provider gaps

A short instrument-day is not automatically a permanent hole. The finalize job force-refetches every
short pair in its lookback window; a full-history sweep runs on the first of each month at 08:45 IST
and can be queued from `POST /system/gaps/repair` (admin). An operator refresh (`missing_only` or
`force`) runs the same classification after a clean fetch and returns
`gapRepair: { attempted, repaired, unrepaired, permanent }`. The sweep behaves as follows:

1. Every stored `(instrument, date)` with `stored_bars < expected_bars` is force-refetched, index
   first.
2. A refetch that heals the day clears the gap and recomputes coverage.
3. An identical refetch that leaves the day short raises a `provider_gap` issue with
   `{ attempts, identicalRefetch, consecutiveIdentical, classification }`.
4. After `GAP_REPAIR_PERMANENT_ATTEMPTS` (default 3) consecutive identical refetches it is
   `provider_omission`. The issue stays as evidence but is excluded from the actionable critical
   count and from the R4 preflight on a required day; it is a visible exclusion, not a deadlock.
5. Missing minutes are never filled or interpolated. R3/R4 skip an affected instrument-day, or the
   whole day when the index decision window is short, and record the reason.

The full sweep rebuilds coverage first, so a day with no coverage row is not invisible. It processes
up to `GAP_SWEEP_MAX_PAGES` (default 4) pages of `GAP_SWEEP_MAX_TARGETS` (default 5000) and skips a
`provider_omission` for `GAP_SWEEP_OMISSION_COOLDOWN_DAYS` (default 30). If the result reports
`truncatedAt`, pass its `nextCursor` back as `afterTradingDate`/`afterInstrumentId`. The monthly run
uses `attempts: 3`, so one run can reach `provider_omission`; an operator can do the same with
`POST /system/gaps/repair` and `{ "attempts": 3 }`. When continuing from `nextCursor`, pass
`{ "afterTradingDate": "...", "afterInstrumentId": "...", "rebuildCoverage": false }`.

An operator refresh with failed chunks does not classify gaps: the missing data may not have been
fetched yet, so a failed chunk must stay a retry rather than becoming permanent evidence.

## Schedule health

`ingestion-reconcile` raises `DQ-028` / `schedule_stale` when `quality-scan`,
`historical-finalize` or `coverage-recompute` has no finished run inside its freshness window.
Defaults are 78 hours for `quality-scan` and 80 hours for the other two, so a normal weekend does not
alert. The warning clears automatically when the job next finishes.

## Resume and recovery

- **Worker killed mid-backfill**: run `ingestion-reconcile` from the scheduler or trigger a
  `coverage-recompute` from the instrument page.
  Jobs older than 15 minutes are marked failed; launch a new missing-month fetch from the catalog.
  Months that strict coverage already marks complete are skipped.
- **Stuck Queued or Fetching badge**: the badge is a projection of the latest
  `historical-backfill` run. If nothing is in flight, **Cancel fetch** is idempotent: it re-derives
  the row and returns `status: "not_running"` instead of failing, so the row leaves the stalled
  state on the first click. The catalog's `activeJobId` is the live truth behind the button.
- **Redis unavailable**: queue and limiter fail. Start Redis, restart the worker and retry queued or
  failed jobs. No database state is lost.
- **Database unavailable**: restore PostgreSQL and restart the worker. In-flight batches roll back;
  resume from coverage and job status.
- **Provider schema change**: stop the plan, keep the raw payload, update the contract fixture and
  parser, then replay from raw.
- **Bad calendar fixture**: correct the reviewed fixture in a new migration or seed change, rerun
  calendar sync and coverage. Do not edit historical rows blindly.
- **Unexpected corporate action**: import the reviewed action, confirm the factors, rerun validation
  and the backtest preflight. A corporate-action mismatch is critical only when the implied factor
  is action-like and exceeds the index move; a market or non-action move is a warning. The detector
  also re-evaluates every date that already carries a mismatch row, so a daily scan cannot silently
  delete older evidence.

## Verification

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm db:verify
```

`pnpm db:verify` expects 60 logical tables, the R2/R3/R4 tables and indexes, 51 sync targets with
status rows and primary mappings, a 2022–2027 calendar, valid tick sizes, exactly one runnable
`orb-15m` version active and bound (including the cost/slippage configuration), and zero orders.

Strict coverage is the only completeness verdict. `instrument_day_coverage` stores one row per
instrument per expected trading day with `expected_bars` and `stored_bars`; missing minutes are
`expected_bars - stored_bars`. Days the instrument was not expected to trade have no row, and a day
that is missing minutes stays `partial` until the gap is repaired.

The integration suite uses testcontainers PostgreSQL and a fixture provider. It never needs a live
Upstox token.
