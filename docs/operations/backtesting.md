# Backtesting runbook (R4)

R4 is a research capability. It replays one-minute history through the same ORB session book as
R3, simulates fills with a conservative next-bar model, applies a versioned NSE cash-intraday cost
model and writes trades, unfilled intents, equity, metrics and promotion-gate reviews. It never
sends an order and never writes `orders`, `fills` or `positions`.

- Trading modes accepted at startup: `offline`, `research`, `backtesting`. `paper` and `live` are
  refused.
- One run is one artifact: a `single` run has one window; a `suite` run has eleven.
- Every window starts at the run's `initial_capital`. Overlapping windows never share equity.
- Parameters, risk, cost and slippage are pinned at creation. R4 does not search parameters.

## Operator surfaces

| Surface                                                   | What it does                                                                 |
| --------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `/backtests`                                              | Summary cards, filters, run table and the new-run dialog                     |
| `/backtests/[id]`                                         | Header, overview, windows, trades, intents, promotion and configuration tabs |
| `POST /api/v1/backtests`                                  | Create a single or suite run and enqueue `backtest-execution` (admin)        |
| `GET /api/v1/backtests`                                   | List runs with status, mode, strategy and date filters                       |
| `GET /api/v1/backtests/summary`                           | Counts by status and mode                                                    |
| `GET /api/v1/backtests/instruments`                       | Sync-target equities with range coverage readiness                           |
| `GET /api/v1/backtests/:id`                               | Run detail with pinned configs, universe, windows and metrics                |
| `GET /api/v1/backtests/:id/windows`                       | Window rows with status, summary and metrics                                 |
| `GET /api/v1/backtests/:id/trades`                        | Paginated closed trades                                                      |
| `GET /api/v1/backtests/:id/intents`                       | Paginated order intents, including unfilled entries                          |
| `GET /api/v1/backtests/:id/equity`                        | Equity points, optionally for one window                                     |
| `GET /api/v1/backtests/:id/metrics`                       | Metrics as a keyed map plus ordered rows                                     |
| `GET /api/v1/backtests/:id/promotion-reviews`             | Promotion-gate reviews                                                       |
| `PATCH /api/v1/backtests/:id/promotion-reviews/:reviewId` | Confirm `passed`, `failed` or `waived` (admin)                               |
| `POST /api/v1/backtests/:id/cancel`                       | Cancel a queued or running run (admin)                                       |

Audit actions: `backtest.run.created`, `backtest.run.cancelled`,
`backtest.promotion_review.confirmed`.

## Suite anatomy

`BACKTEST_SUITE_VERSION = r4-2026-12`. The suite is a contract constant, not an editable setting.

| Index | Type           | Range                   | Purpose                                      |
| ----- | -------------- | ----------------------- | -------------------------------------------- |
| 0     | `development`  | 2022-01-01 → 2024-12-31 | Development record                           |
| 1     | `validation`   | 2025-01-01 → 2025-12-31 | Validation record                            |
| 2     | `holdout`      | 2026-01-01 → 2026-09-30 | Untouched out-of-sample record               |
| 3–9   | `walk_forward` | 2025-01-01 → 2026-09-30 | Seven contiguous 3-month consistency windows |
| 10    | `stress`       | 2026-01-01 → 2026-09-30 | Holdout at 1.5x adverse ticks                |

A `single` run creates one window. `development`, `validation` and `holdout` must match the preset
exactly; `custom` accepts any range inside the loaded calendar, at most 1,300 calendar days. A
single run never creates a promotion review.

## Configuration pinning

A run pins configuration ids, not just labels:

| Role         | Seeded value          | Notes                                         |
| ------------ | --------------------- | --------------------------------------------- |
| `parameters` | ORB parameter version | Validated against the strategy-version schema |
| `risk`       | Risk configuration    | `riskPerTradePct` drives sizing               |
| `cost`       | `nse-cash-intraday@1` | `cost_model` configuration type               |
| `slippage`   | `nse-cash-intraday@1` | `slippage_model` configuration type           |

The create call resolves each explicit id first, then the strategy-version binding. If a binding is
missing the API returns `422`. A run never re-resolves a rate per historical day. Changing a rate
creates a new configuration version; it never rewrites history.

The universe is stored on the run with `universeBasis=current_constituents`, the resolved
instruments, the NIFTY 50 market instrument and the provider-omission exclusions. A run is labelled,
not silently treated as a historically accurate NIFTY 50.

## Execution model

- All instants are UTC; the session window comes from the exchange calendar in IST.
- A decision bar is a five-minute bar built from five complete, contiguous one-minute bars. The
  signal is known at the bar's exclusive end.
- The first eligible fill bar is the one-minute bar whose `candle_start` equals the signal time.
- Exit monitoring starts on the bar after the fill bar. The fill bar cannot trigger its own stop.
- EOD is the 15:15 IST bar open, or the last bar before 15:15 when that bar is absent.

### Entry

At the decision close `c`, with the instrument's current tick:

1. `adverseTicks = (slippageTicks + spreadTicks) × stressMultiplier` (baseline 2, stress 3).
2. `entryCap = ceilToTick(c + (entryProtectionTicks + adverseTicks) × tick)`.
3. `stop = floorToTick(decisionBar.low − tick)`.
4. Risk sizing uses `entryCap − stop`; cash sizing uses the protection cap plus a conservative
   buy-cost estimate. Quantity is whole shares.
5. The next bar fills at
   `min(entryCap, floorToTick(bar.high), ceilToTick(bar.open + adverseTicks × tick))`.
6. `bar.open > entryCap` cancels the entry with `protection_breach`; the system never chases.
7. An unfilled entry opens no position and does not consume a filled-entry slot. It still counts as
   that stock's one attempt for the session, so it is not retried.

### Exit

| Exit         | Trigger              | Simulated sell price                                                  |
| ------------ | -------------------- | --------------------------------------------------------------------- |
| Stop         | `bar.low <= stop`    | `max(bar.low, min(bar.open, stop) − adverseTicks × tick)`, floored    |
| Target       | `bar.high >= target` | `min(bar.high, max(bar.open, target) − adverseTicks × tick)`, floored |
| EOD          | 15:15 bar            | `max(bar.low, bar.open − adverseTicks × tick)`, floored               |
| EOD fallback | 15:15 absent         | last bar before 15:15, same adverse adjustment                        |

When one bar touches both stop and target, the stop wins. Gaps fill at the adverse-adjusted open,
never at the protective level. A trade row is written only after the exit fill, so `exit_at` is
never null. No exit rests overnight.

## Cost model

`nse-cash-intraday@1` is a versioned configuration payload:

| Component                   | Buy                                  | Sell               |
| --------------------------- | ------------------------------------ | ------------------ |
| Brokerage                   | 0.03% capped at ₹20 per order        | same               |
| STT                         | —                                    | 0.025% of notional |
| Exchange transaction charge | 0.00297%                             | 0.00297%           |
| SEBI charge                 | 0.0001%                              | 0.0001%            |
| Stamp duty                  | 0.003%                               | —                  |
| GST                         | 18% of (brokerage + exchange + SEBI) | same               |
| DP charge                   | —                                    | 0 (intraday)       |

Each component is rounded to paise before GST; GST is computed on the rounded base and rounded
again; the leg total is the sum of rounded components. The per-leg breakdown lives in
`backtest_order_intents.costs`; `backtest_trades.costs_total` is the entry plus exit total.

Worked fixture: buy 100 @ ₹100.00, sell 100 @ ₹101.00 gives buy ₹4.21, sell ₹6.47, total ₹10.68,
gross ₹100.00 and net ₹89.32. `cost-model.utils.test.ts` asserts those exact values.

## Slippage and stress

`nse-cash-intraday@1` is `{ slippageTicks: 1, spreadTicks: 1, stressMultiplier: 1.5 }`.

- Baseline adverse ticks per side = 2.
- Stress adverse ticks per side = 3.
- Slippage is an adverse price movement, never an accounting charge. `slippage_cost` reports the
  notional effect, and intent rows keep the applied tick counts.
- The stress window repeats the holdout range at 1.5x; baseline and stress are directly comparable.

## Data preflight and skips

R4 reuses R3's strict rules. Missing bars are never filled, interpolated or proxied.

- Only sync-target equities with complete coverage, or classified provider omissions, are eligible.
  `GET /backtests/instruments` exposes readiness before creation.
- The NIFTY 50 index must exist; an index hole inside the decision window skips the day for every
  instrument with `index_insufficient_coverage`.
- An equity hole inside its decision window skips that instrument-day with `coverage_partial`.
- A hole only in the exit window withholds the entry with `exit_window_incomplete`; no stop/target
  path is assumed.
- Special sessions are skipped with `special_session`.
- A corporate-action exclusion is recorded per window.
- Every skipped day is counted in the window's bounded `summary.skipsByReason`; there is no free-text
  per-day ledger.

Skip vocabulary: `no_trading_days`, `corporate_action_unadjusted`, `special_session`,
`coverage_missing`, `coverage_partial`, `index_insufficient_coverage`, `index_data_gap`,
`provider_omission`, `exit_window_incomplete`.

## Corporate actions

- `split` and `bonus` with `confirmed`/`applied` status and a usable factor are applied to bars and
  same-slot volume history before the ex-date, across the window and its 45-session warm-up.
- `dividend` does not adjust OHLC and does not exclude the instrument.
- `merger`, `demerger`, `rights`, `symbol_change`, and split/bonus rows without a usable factor
  exclude the instrument from that window with `corporate_action_unadjusted`.
- Index bars are never adjusted.
- Exclusions are stored in `backtest_windows.parameters.instrumentExclusions`.
- The current instrument tick is applied to adjusted history and the run records
  `tickSizeBasis=current`.

## Equity and metrics

- One equity point per trading day per window, including flat days.
- `equity` and `cash` are end-of-day; the strategy is flat at EOD, so `open_pnl` is 0.
- `exposure` is the day's maximum entry notional; `exposure_pct` divides mean exposure by mean
  equity.
- `drawdown_pct = (peak − equity) / peak`, with the peak starting at `initial_capital`.
- Compounding applies inside a window. The next session is sized from the current closed-trade
  equity; a same-day second entry uses the updated equity.
- Missing values are absent, never invented. A no-trade window has `trade_count=0`,
  `net_expectancy=0`, no `profit_factor` and `max_drawdown_pct=0`.

Run-level metrics are a pool of the non-overlapping base windows `development + validation +
holdout`. Overlapping walk-forward and stress windows are reported per window and are not summed
into the run-level metrics.

The metric catalog is the contract in `packages/contracts/backtesting/metrics.constants.ts`:
activity, execution, returns and risk groups cover trade counts, fill rate, slippage cost, gross and
net P&L, costs, expectancy, profit factor, win/loss averages, R multiple, drawdown, positive-day
percentage, return, CAGR, exposure, holding time and trading days.

## Promotion gates

| Gate                       | Applies to   | Rule                                                               |
| -------------------------- | ------------ | ------------------------------------------------------------------ |
| `oos_trade_count`          | holdout      | `trade_count >= 200`; otherwise extend validation                  |
| `net_expectancy`           | holdout      | `> 0` after all costs                                              |
| `profit_factor`            | holdout      | `>= 1.2`                                                           |
| `max_drawdown`             | holdout      | `max_drawdown_pct <= 0.08`                                         |
| `walk_forward_consistency` | walk-forward | `>= 70%` of windows have positive net expectancy                   |
| `slippage_stress`          | stress       | `net_expectancy > 0` at 1.5x adverse ticks                         |
| `historical_constituents`  | holdout      | `blocked` until an approved point-in-time NIFTY 50 snapshot exists |
| `paper_trading`            | paper        | `not_evaluated` until R7                                           |
| `actual_execution`         | live pilot   | `not_evaluated` until R8                                           |

The worker writes one `draft` review per suite window type with a threshold snapshot, gate results
and `recommendedStatus`. The recommendation is `failed` when any applicable gate is failed or
blocked; otherwise `passed`. Nothing auto-promotes.

Confirmation rules:

- `PATCH /backtests/:id/promotion-reviews/:reviewId` requires the admin role.
- `waived` requires a note; a holdout-reusing review requires a note before it can pass.
- `passed` is rejected while an applicable gate is failed or blocked unless that gate has an
  explicit `gateWaivers` entry with a note. A waiver is stored with actor and timestamp and is never
  rendered as a pass.
- `historical_constituents` is the survivorship guardrail. R4 labels every run
  `universeBasis=current_constituents`; an admin must waive the gate deliberately.

### Holdout discipline

R4 cannot prove a human never looked at holdout results. It makes reuse visible: every completed
prior holdout for the same strategy version and parameter hash is listed in `results.holdoutUsage`,
the review records `holdoutReuse`, and the dashboard shows the prior runs. The process rule remains:
do not tune against holdout results.

## Job pipeline

`backtest-execution` runs on the `backtest-execution` queue with concurrency 1. It is
operator-initiated, unscheduled, and is the only R4 job.

| Stage      | Work                                                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `prepare`  | Load pinned configs, resolve the universe, load actions and coverage, delete old artifacts, mark windows queued and the run running |
| `windows`  | Day-major replay: load one trading day once, advance every window containing it, persist the day's trades, intents and equity point |
| `finalize` | Window metrics, run-level pooled metrics, promotion reviews, mark the run completed                                                 |

- Day-major loading means overlapping windows do not re-read the same candles.
- `prepare` deletes and recreates the run's windows and artifacts, so a retried job cannot duplicate
  rows. Unique keys also protect trades, intents, equity points and metrics.
- Cancellation is checked before each day and each window. Completed windows and their artifacts
  stay readable; the current window and the run become `cancelled`.
- A data problem is a skip. An unexpected error fails the window; other windows may complete, but
  the run ends `failed` with the failing window in `backtest_runs.error`.
- Worker attempts are 1. A failed run is recreated, not retried in place.

## Limits and measured performance

Operational caps: `BACKTEST_MAX_DAYS = 1300`, `BACKTEST_MAX_INSTRUMENTS = 200`; the suite is fixed
at the preset. The plan's target is under 60 minutes and under 1.5 GB RSS on the development
machine.

Measured on 2026-12-05 with the local dataset, the suite preset and the single eligible equity
(`RELIANCE`, plus `NIFTY 50`):

| Measure               | Result                                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| End-to-end suite run  | 74.8 s and 72.3 s across two runs (from `backtest_runs` timestamps)                                         |
| Trading days replayed | 1,177                                                                                                       |
| Candle rows touched   | ~455k `RELIANCE` + ~454k index                                                                              |
| Persisted artifacts   | 557 trades, 1,137 intents, 1,796 equity points, 312 metrics, 5 reviews                                      |
| Peak worker RSS       | ~212 MB summed across the two running worker processes                                                      |
| Determinism           | Two independent runs produced identical counts and MD5 hashes of trades, intents, equity points and metrics |

A full 50-equity suite over the same range is ~22–24 million candle rows and has not been measured;
the local database currently holds one-minute history for `RELIANCE` and `NIFTY 50` only.

## Verification performed (Phase 7)

- `pnpm lint` — 17 projects, architecture boundaries and contracts ownership green.
- `pnpm typecheck` — 17 projects green.
- `pnpm test` — contracts, domain, strategies, trading-engine, backtesting, database, adapters,
  configuration, observability, web and the tests project green.
- `pnpm --filter @ai-trading/tests test:integration` — migrations, seed, R3 regression and the R4
  single, eleven-window suite, idempotency, cancellation and failed-window tests green.
- `pnpm --filter @ai-trading/tests test:broker-contracts` — order-safety and session-book contracts
  green.
- `pnpm db:verify` — 60 logical tables, one materialized view, R4 tables/columns/indexes, the two
  configuration families, the job/stage checks and zero live orders.
- A real suite was created through `POST /backtests` and executed by the registered worker
  processor against the local database. No browser verification was performed by policy.

## Known limitations and open checks

1. No point-in-time NIFTY 50 constituent snapshot exists. `historical_constituents` is blocking and
   requires an explicit waiver; the run is labelled `current_constituents`.
2. The seeded cost rates are defaults, not exchange law. Confirm brokerage, exchange, stamp and GST
   against the broker contract note before any live release.
3. Historical tick sizes are not reconstructed. The current instrument tick is applied to history.
4. Slippage is a tick model; there is no historical bid/ask, market-impact or queue-position model.
5. Partial fills, participation caps and random rejection are not modelled.
6. The NIFTY 50 index coverage is incomplete for parts of the suite range. Those days are recorded
   as `index_*` skips and cannot produce a passing promotion review.
7. The local dataset currently supports only `RELIANCE` for a full real suite. The other sync
   targets are reported `incomplete`: most have no in-range history, and a few are short on a
   handful of days.
8. Daily loss and max drawdown are measured, not enforced. Enforcement belongs to R5.
9. Holdout reuse is surfaced, but the no-tuning process rule still depends on the operator.
10. A full 50-equity suite runtime on production-like data remains unmeasured; adjust caps only with
    evidence.
11. The Phase 7 local runs were served by long-lived `pnpm dev` worker processes started before the
    latest package rebuild, so their `job_runs.started_at` is null even though the stage events and
    `finished_at` are present. Use `backtest_runs.started_at/finished_at` for duration, and restart
    the worker after a package rebuild so the job ledger keeps its own duration.

## Handoff to R5 and R7

- R5 should reuse the execution-port idea with a live order-state port, not the simulated port, and
  move daily-loss, drawdown and kill-switch enforcement into the risk engine.
- `backtest_order_intents` is a simulation audit trail, not an order ledger. Do not reuse it as one.
- R7 should reuse the R4 suite runner with paper sessions as the data source and add the
  `paper_trading` gate (at least 30 sessions and 50 completed trades).
- R8 adds the `actual_execution` gate and reconciles live fills and costs against the R4 model.
