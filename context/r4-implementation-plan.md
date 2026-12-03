# R4 implementation plan — shared backtesting and simulated execution

**Status:** planned, not started
**Date:** 2026-12-02
**Release:** R4 — shared backtesting engine and simulated execution
**Trading mode:** `backtesting` only. R4 simulates fills; it never sends an order.
**Plan of record for:** `context/latest-task.md`

> Written against the as-built R1/R2/R3 repository, not against the original R1/R2 proposals.
> Where they disagree, the code and `context/current-implementation.md` win. The HTML files in
> `context/` remain the design record.

## 0. Decisions taken for this plan

| # | Question | Decision |
| - | -------- | -------- |
| D1 | What belongs inside R4? | **The full research validation suite.** Engine, simulated fills, costs, slippage, equity, metrics, development/validation/holdout windows, walk-forward consistency windows, a 1.5x slippage stress window, promotion-review records and the operator dashboard. Paper and live-pilot reviews stay in R7/R8. |
| D2 | How do parameters behave in walk-forward? | **Fixed pinned parameters.** Every window uses the same pinned parameter/risk configuration. R4 does not search or auto-select parameters. |
| D3 | What is the fill model? | **Next-bar conservative.** A signal is known at the five-minute bar close. The entry is a protected limit checked against the next one-minute bar. A gap beyond protection cancels the entry; the system never chases. Stops and targets are evaluated on one-minute bars with stop-first. EOD exits at 15:15 IST. |
| D4 | What is the baseline adverse-price model? | **1 tick of slippage plus 1 tick of spread per side**, configurable, with the stress window at 1.5x the total. |
| D5 | Which cost model? | **A versioned NSE cash-intraday model** stored in `configuration_versions`: brokerage 0.03% capped at ₹20 per order, STT 0.025% on sell, exchange 0.00297%, SEBI 0.0001%, stamp 0.003% on buy, GST 18% on brokerage+exchange+SEBI. No DP charge for intraday. |
| D6 | How does equity behave? | **Compounding inside a window.** Risk sizing uses the current closed-trade equity. Daily loss and max drawdown are measured and reported but do not block entries; enforcement stays in R5. |
| D7 | How are corporate actions handled? | **Apply stored adjustment factors.** Splits and bonuses with valid factors are adjusted across the window and its warm-up. Actions without a usable factor, and merger/demerger/rights/symbol-change events, exclude the instrument from that window with an explicit reason. |
| D8 | How is the current-constituent universe treated? | **Label and gate promotion.** Every run records `universeBasis=current_constituents`. A missing point-in-time NIFTY 50 constituent snapshot is a blocking promotion gate until one exists; an admin may explicitly waive it with a note. |
| D9 | How are promotion gates applied? | **Auto-compute, operator confirms.** The worker writes a draft `strategy_promotion_reviews` row with every gate result and a recommendation. An admin confirms `passed`/`failed`/`waived` with a note. No gate auto-promotes. |
| D10 | How is a suite represented? | **One run, many windows.** A suite run creates development, validation, holdout, walk-forward and stress rows in `backtest_windows`. Every window is an independent equity path starting at the run's `initial_capital`, so overlapping windows never contaminate each other. |
| D11 | Does R4 write `signals` rows? | **No.** R3 evaluation rows are research output, not a replay log. R4 stores `backtest_trades`, `backtest_order_intents`, `backtest_equity_curve` and `backtest_metrics`. |
| D12 | Are there partial fills, random rejections or parameter searches? | **No.** One fill per intent, deterministic rejection only when the protection cap or the bar range makes a fill impossible, and no parameter optimisation. |
| D13 | What does the mode guard allow? | **`offline`, `research`, `backtesting`.** `paper` and `live` remain refused at API and worker startup. No order route and no broker write method is added. |

---

## 1. Overview and scope

### 1.1 What R4 delivers

1. **A pure backtesting engine** in `packages/backtesting`: window planning, corporate-action
   adjustment, simulated execution, cost and slippage models, equity construction, metrics and
   promotion-gate evaluation. It receives plain data and returns plain data. It imports no
   database, queue, NestJS or Next.js code.
2. **One shared strategy session book.** The ORB session loop is extracted from the R3 evaluator
   and parameterised by a pure execution port. R3 keeps its existing fills as the default port;
   R4 passes the simulated port. There is one set of ORB rules, not a backtest copy.
3. **A worker pipeline.** The reserved `backtest-execution` queue gets a registered processor with
   stages `prepare`, `windows` and `finalize`. It loads data once per trading day, advances every
   window that contains that day, and persists trades, intents, equity, metrics and reviews.
4. **A first-class run ledger.** `backtest_runs` and `backtest_windows` carry the pinned strategy,
   parameter, risk, cost and slippage configuration, the universe snapshot, the suite version and
   per-window status and summary.
5. **An operator API.** Create/list/detail/cancel backtest runs, read windows, trades, intents,
   equity, metrics and promotion reviews, and confirm or waive a review.
6. **An operator dashboard.** `/backtests` and `/backtests/[id]` with the suite summary, window
   table, equity and drawdown charts, trade ledger, unfilled-intent ledger, metric cards and the
   promotion panel.
7. **A versioned cost and slippage model.** Seeded configuration versions and strategy-version
   bindings, so changing a rate creates a new version rather than rewriting history.
8. **A promotion-review workflow.** Every R4-applicable gate in `context/backtesting.md` is
   computed; paper and live-execution gates are recorded as not evaluated until R7/R8.

### 1.2 What R4 explicitly does not deliver

- No order, modify or cancel route; no broker write method; no fills, positions or live costs.
- No live or paper market-data feed, no strategy activation for live trading and no kill switch.
- No parameter optimisation, grid search or automatic strategy selection.
- No partial fills, queue-position modelling, market-impact model or historical bid/ask
  reconstruction. The available data is one-minute OHLCV.
- No historical NIFTY 50 constituent ingestion; the limitation is recorded and gates promotion.
- No historical tick-size reconstruction; the current instrument tick is applied to history and
  recorded as a known limitation.
- No R3 instrument-day result ledger duplication. R4 keeps trade/intent evidence and bounded
  per-window skip summaries.
- No scheduled backtests. Runs are operator-initiated.
- No browser-based verification. Verification is `pnpm lint`, typecheck, tests and `db:verify`.

### 1.3 Release gate

R4 starts only when R3 is signed off. A real suite run additionally needs:

- complete or classified-omission coverage for the selected equities over the suite range; and
- complete NIFTY 50 index coverage for the decision window on every evaluated day.

The engine and synthetic tests can be built before the real-data gate closes. A real suite run
that hits missing index data records `index_*` skips and cannot produce a promotion review that
recommends `passed`.

### 1.4 Definition of a delivered R4

A suite run over `2022-01-01`–`2026-09-30` completes with pinned configuration, produces
development/validation/holdout, walk-forward and stress windows, persists every simulated fill
and unfilled intent, writes equity and metrics, and writes gate reviews. The same input produces
byte-identical trades, intents, equity points and metrics. No order path exists.

---

## 2. Architecture fit

### 2.1 Package responsibilities

| Package | R4 responsibility | Internal dependencies |
| ------- | ----------------- | --------------------- |
| `packages/contracts` | Every new type, constant and pure utility: backtest vocabulary, window presets, cost model, slippage model, fill math, metric math, promotion gates, API/UI shapes | `domain` |
| `packages/trading-engine` | Re-exports the contracts namespace; keeps indicator and time math | `contracts` |
| `packages/strategies` | ORB rules plus the extracted pure session book; accepts an optional execution port | `contracts` |
| `packages/backtesting` | Window planner, corporate-action adjustment, simulated execution port, cost/slippage application, equity and metrics, gate evaluation | `contracts`, `domain`, `trading-engine`, `risk-engine`, `execution-engine` |
| `packages/database` | Schema, migration `0026`, repositories for runs/windows/trades/intents/equity/metrics/reviews, seed and verify | `configuration`, `domain` |
| `apps/api` | Validation, run creation, job enqueue, read APIs, cancel, review confirmation, Swagger, audit | packages |
| `apps/worker` | `backtest-execution` processor, shared session-data loader, day-major replay, persistence, cancellation | packages |
| `apps/web` | Backtest list/detail, window tabs, charts, trade and intent tables, promotion panel | API over HTTP |

Boundary changes:

- `packages/backtesting` gains `contracts` in `scripts/check-boundaries.mjs`.
- `packages/backtesting` still does not import `strategies`; the worker passes the execution port
  into the strategy session book, so the dependency arrow stays one-way.
- The worker and API add workspace dependencies on `@ai-trading/backtesting` and
  `@ai-trading/contracts/backtesting` as needed.
- `strategies` still depends only on `contracts`; no database, queue or framework import.

### 2.2 Data flow

```text
operator → POST /backtests
         → API resolves strategy version, parameter/risk/cost/slippage configs
         → API validates dates, universe coverage and active-run conflict
         → API creates job_runs + backtest_runs + planned backtest_windows (one transaction)
         → API enqueues `backtest-execution` on `backtest-execution`
         → worker loads one trading day at a time (bars, index history, volume history,
           coverage, corporate actions)
         → worker asks the ORB session book to run each window that contains the day
         → the book calls the simulated execution port for entries/exits
         → worker persists trades, intents, equity points and window summaries
         → worker finalises window metrics, run metrics and promotion reviews
         → API reads runs/windows/trades/equity/metrics/reviews
         → dashboard renders the suite
```

### 2.3 Why the execution port instead of a second ORB implementation

R3's evaluator already contains the portfolio sequencing that R4 needs: one open position, two
entries per day, one entry per stock, candidate ranking and stop/target/EOD monitoring. Copying
that loop into `packages/backtesting` would create two ORB implementations that drift.

R4 extracts the loop into a pure **session book** and injects a pure **execution port**:

| Port | R3 default | R4 simulated |
| ---- | ---------- | ------------ |
| `enter(candidate)` | Fill at the R3 protected price | Check the next one-minute bar, apply adverse ticks, return filled/unfilled |
| `markExit(position, bar)` | Stop first, then target, at the touched price | Apply adverse ticks, cap at the bar range, return the fill |
| `eod(position, bar)` | 15:15 open or last bar close | Apply adverse ticks |
| `netPnl(fillSet)` | `null` (no accounting) | Entry/exit costs and gross P&L for intraday compounding |
| Feedback | Always fills | An unfilled entry does not open a position and does not consume a filled-entry slot |

The strategy rules remain the only place that decides *whether* to trade. The execution port only
decides *whether and at what price* a simulated order filled.

### 2.4 Why a suite is one run with many windows

`backtest_windows` already models development, validation, holdout, walk-forward and stress. One
run gives the operator one idempotent artifact, one job, one cancellation target and one promotion
review set. Every window starts from `initial_capital`:

- overlapping walk-forward windows cannot double-count equity;
- holdout results are not contaminated by development profits;
- stress results are comparable with baseline results;
- the promotion gate can evaluate a named window without joining runs.

Compounding still applies inside each window: each closed trade updates that window's equity, and
the next session is sized from it.

### 2.5 Dependency direction and contracts ownership

All new declarations live under `packages/contracts/backtesting/`:

```text
packages/contracts/backtesting/
├── index.ts
├── backtesting.constants.ts
├── backtesting.types.ts
├── backtesting.utils.ts
├── cost-model.constants.ts
├── cost-model.types.ts
├── cost-model.utils.ts
├── metrics.constants.ts
├── metrics.types.ts
├── metrics.utils.ts
├── promotion.constants.ts
├── promotion.types.ts
├── promotion.utils.ts
├── slippage.constants.ts
├── slippage.types.ts
├── slippage.utils.ts
├── windows.constants.ts
├── windows.types.ts
└── windows.utils.ts
```

Add the `./backtesting` subpath to `packages/contracts/package.json` and to its `tsup` build and
`tsconfig.dts` entries. The package barrels `@ai-trading/backtesting` and
`@ai-trading/trading-engine` re-export the contracts namespace where their existing consumers
expect it. The session execution-port interface lives in `contracts/trading-engine` because
`strategies` consumes it; the R3 default implementation stays in `strategies` and the simulated
implementation lives in `backtesting`. No `.types.ts`, `.constants.ts` or `.utils.ts` file is
created outside `contracts`.

---

## 3. Run model and window plan

### 3.1 Suite preset

The suite preset is a contract constant, not an editable setting:

```ts
export const BACKTEST_SUITE_VERSION = 'r4-2026-12';

export const BACKTEST_SUITE_WINDOWS = [
  { type: 'development', fromDate: '2022-01-01', toDate: '2024-12-31' },
  { type: 'validation',  fromDate: '2025-01-01', toDate: '2025-12-31' },
  { type: 'holdout',     fromDate: '2026-01-01', toDate: '2026-09-30' },
] as const;

export const BACKTEST_WALK_FORWARD = {
  fromDate: '2025-01-01',
  toDate: '2026-09-30',
  windowMonths: 3,
  stepMonths: 3,
} as const;

export const BACKTEST_STRESS = {
  baseWindow: 'holdout',
  slippageMultiplier: 1.5,
} as const;
```

A suite run therefore contains eleven windows:

| Index | Type | Range | Purpose |
| ----- | ---- | ----- | ------- |
| 0 | `development` | 2022-01-01 → 2024-12-31 | Development record |
| 1 | `validation` | 2025-01-01 → 2025-12-31 | Validation record |
| 2 | `holdout` | 2026-01-01 → 2026-09-30 | Untouched out-of-sample record |
| 3–9 | `walk_forward` | 2025-01-01 → 2026-09-30, seven contiguous 3-month windows | Consistency record |
| 10 | `stress` | 2026-01-01 → 2026-09-30 | 1.5x slippage/spread |

The walk-forward windows are contiguous and non-overlapping. They cover validation plus holdout,
not the development period, so the 70% consistency gate is not inflated by in-sample years.

### 3.2 Single and custom runs

A `mode='single'` run creates one window:

- `development`, `validation` or `holdout` must match the preset range exactly;
- `custom` accepts any range inside the data bounds, with `fromDate <= toDate` and at most
  `BACKTEST_MAX_DAYS` calendar days.

A single run never creates a promotion review. It is a research/probing run. Only a `suite` run
creates the complete gate set.

### 3.3 Window status and lifecycle

| Object | Allowed statuses | Terminal |
| ------ | ---------------- | -------- |
| `backtest_runs` | `queued`, `running`, `completed`, `failed`, `cancelled` | last three |
| `backtest_windows` | `queued`, `running`, `completed`, `failed`, `skipped` | last three |

Rules:

- A run is `running` once the worker enters `prepare`.
- A window is `running` when its first day starts.
- A window is `completed` when every trading day in its range has been advanced.
- A window is `skipped` when its range contains no trading days or every instrument is excluded by
  corporate-action treatment. The reason is stored in `backtest_windows.error`.
- A window is `failed` when an unexpected error aborts it. Other windows may still complete, but
  the run ends `failed` with the failing window linked in `backtest_runs.error`.
- A run is `completed` only when every window is `completed` or `skipped`, and at least one window
  completed. A suite with a skipped holdout cannot produce a passing promotion recommendation.
- Cancellation between days marks the current window and run `cancelled`; completed windows and
  their artifacts stay readable.

### 3.4 Active-run rule and idempotency

- One partial unique index permits one active (`queued`/`running`) run per strategy version. A
  second create returns `409`.
- `prepare` deletes all artifacts for the run (`windows`, `trades`, `intents`, `equity`, `metrics`,
  `reviews`) and recreates the planned windows. A retried worker therefore cannot duplicate rows.
- Trades have a unique key on `(backtest_run_id, window_id, instrument_id, entry_at)`.
- Intent rows have a unique key on
  `(backtest_run_id, window_id, instrument_id, intent_type, requested_at)`.
- Equity points have a unique key on `(backtest_run_id, window_id, curve_date)`.
- Window metrics have a partial unique key on `(backtest_run_id, window_id, metric_key)`; run-level
  metrics use the null-window partial key.

---

## 4. Execution model

### 4.1 Time model

- All instants are UTC; comparisons use the IST session window from the calendar.
- The decision bar is a complete five-minute bar built from five complete, contiguous one-minute
  bars.
- The signal is known at the decision bar's exclusive end (`signalAt`).
- The first eligible fill bar is the one-minute bar whose `candle_start` equals `signalAt`.
- Exit monitoring starts on the first one-minute bar after the fill bar. The fill bar's high/low
  cannot trigger the stop or target because part of that bar occurred before the fill.
- EOD is the 15:15 IST one-minute bar open, or the last available bar strictly before 15:15 when
  that bar is absent.
- The session decision window, opening range and index EMA rules are unchanged from R3.

### 4.2 Entry order, protection and sizing

At the decision bar close `c`:

1. `tick` is the instrument's current tick size.
2. `adverseTicks = (slippageTicks + spreadTicks) × stressMultiplier`.
3. `entryCap = ceilToTick(c + (entryProtectionTicks + adverseTicks) × tick, tick)`.
4. `stop = floorToTick(decisionBar.low − tick, tick)`.
5. `riskPerShareAtCap = entryCap − stop`. If `<= 0`, the attempt is rejected with `invalid_stop`.
6. `riskBudget = currentEquity × riskPerTradePct`.
7. `byRisk = floor(riskBudget / riskPerShareAtCap)`.
8. `estimatedCostRate` is the sum of the ad-valorem buy rates plus GST on them, computed without
   the per-order brokerage cap, so the cash estimate is conservative for small orders.
9. `byCash = floor(currentEquity / (entryCap × (1 + estimatedCostRate)))`.
10. `quantity = min(byRisk, byCash)`. If `< 1`, the attempt is rejected with `unsizeable`.
11. The entry intent is written with `limit_price = entryCap` and the submitted quantity.

`currentEquity` is the window's closed-trade equity at the start of the session. The worker passes
it through `StrategySessionContext.initialCapital` for that day. The session book also updates a
local equity value after each closed trade when the execution port returns a net P&L, so a second
same-day entry sizes from the updated equity. R3's default port returns no P&L and therefore keeps
R3's fixed-session-capital behaviour unchanged.

Sizing uses the protection cap, not the eventual fill, so the quantity is known when the order is
placed and cannot use the fill price as look-ahead. Because the fill is at or below the cap, the
realised price risk is at or below the 0.5% budget. Costs are applied on top and reduce equity.

At the fill, `riskPerShare = fill − stop` and `target = nearestTick(fill + targetRMultiple ×
riskPerShare, tick)`. The target therefore follows the actual fill rather than the R3 reference
price. The stop never moves.

### 4.3 Entry fill algorithm

Given the decision bar close `c`, `entryCap`, `adverseTicks`, `tick`, and the next one-minute bar
`b`:

```text
if b.open > entryCap:
    cancelled("protection_breach")          # never chase
else:
    raw = b.open + adverseTicks × tick
    fill = min(entryCap, floorToTick(b.high, tick), ceilToTick(raw, tick))
    if fill > b.high or fill < b.low:
        cancelled("no_fill_in_bar")         # defensive; should not occur
    else:
        filled(fill)
```

- The cap includes the expected adverse ticks plus the strategy's protection ticks. The
  protection buffer is therefore not consumed by the baseline model.
- The entry price rounds **up** to the tick (adverse to a buyer), capped by the protected limit and
  the bar high.
- Exit prices round **down** to the tick (adverse to a seller), capped by the bar low/high as
  described in §4.4.
- There is no queue position, partial fill or random rejection. An unfilled entry is recorded with
  a deterministic reason.
- An unfilled entry does not open a position and does not count toward the two filled entries per
  day. It does count as that stock's one entry attempt for the session, so the system never retries
  the same stock after a cancellation.

### 4.4 Exit fills

Exit monitoring uses one-minute bars from the fill bar's successor:

| Exit | Trigger | Simulated sell price |
| ---- | ------- | -------------------- |
| Stop | `bar.low <= stop` | `max(bar.low, min(bar.open, stop) − adverseTicks × tick)`, floored to tick |
| Target | `bar.high >= target` | `min(bar.high, max(bar.open, target) − adverseTicks × tick)`, floored to tick |
| EOD | 15:15 bar exists | `max(bar.low, bar.open − adverseTicks × tick)`, floored to tick |
| EOD fallback | 15:15 bar absent | last bar before 15:15 close, same adverse adjustment |

- When a single bar touches both stop and target, **stop wins**. This preserves R3's conservative
  and deterministic rule.
- A gap below the stop fills at the adverse-adjusted open, not at the stop. A gap above the target
  fills at the adverse-adjusted open, not at the target.
- If the exit bar is missing entirely, the worker uses the last available bar before 15:15 with the
  same adverse adjustment and records `missing_exit_bar` evidence. If no bar exists after the
  fill, the trade is voided, the entry intent is cancelled and the window summary records the skip.
  R3's exit-window preflight normally prevents this.
- No exit order is left resting overnight. The strategy is intraday.

### 4.5 Corporate actions

`packages/backtesting` builds a per-instrument adjustment calendar from `corporate_actions`:

- `split` and `bonus` with status `confirmed` or `applied` and a usable
  `price_adjustment_factor` / `volume_adjustment_factor` are applied to every bar and same-slot
  volume-history sample before the ex-date inside the window and its warm-up.
- `dividend` does not adjust OHLC; it is recorded but does not exclude the instrument.
- `merger`, `demerger`, `rights` and `symbol_change` cannot be reconstructed from OHLC alone. The
  instrument is excluded from the window with `corporate_action_unadjusted` when the event falls
  inside the window or its 45-session warm-up.
- A split or bonus with a missing or `1` factor is treated as unadjustable and excludes the
  instrument from the window on the same basis.
- Index bars are never adjusted.
- Exclusions are recorded in `backtest_windows.parameters.instrumentExclusions` with the action
  type, ex-date and factor evidence.

The current instrument tick is applied to adjusted history. R4 records `tickSizeBasis=current` in
the run parameters; historical tick-size reconstruction remains an open check.

### 4.6 Determinism

- Candidate ordering is volume ratio descending, then symbol ascending, as in R3.
- Signal ordering is signal time, then symbol, then signal type.
- No randomness, no wall-clock reads inside the pure engine, and no map iteration order that
  depends on insertion timing.
- Money is rounded through the fixed rules in §5.2, not left to floating-point display.
- The same bars, calendar, actions and pinned configuration must produce the same rows.

---

## 5. Cost model and slippage

### 5.1 Seeded NSE cash-intraday model

`COST_MODEL_NSE_INTRADAY` lives in `packages/contracts/backtesting/cost-model.constants.ts`:

| Component | Buy | Sell |
| --------- | --- | ---- |
| Brokerage | 0.03% of notional, capped at ₹20 per order | same |
| STT | — | 0.025% of notional |
| Exchange transaction charge | 0.00297% | 0.00297% |
| SEBI charge | 0.0001% | 0.0001% |
| Stamp duty | 0.003% | — |
| GST | 18% of (brokerage + exchange + SEBI) | same |
| DP charge | — | — (intraday) |

The model is a versioned configuration payload:

```json
{
  "model": "nse-cash-intraday",
  "version": 1,
  "brokeragePct": 0.0003,
  "brokerageCapPerOrder": 20,
  "sttSellPct": 0.00025,
  "exchangePct": 0.0000297,
  "sebiPct": 0.000001,
  "stampBuyPct": 0.00003,
  "gstPct": 0.18,
  "dpChargePerSell": 0
}
```

### 5.2 Computation order and rounding

For each fill leg:

1. Compute each component on the leg notional.
2. Round each component to paise (two decimals, half-up) before summing.
3. Compute GST on the sum of the **rounded** brokerage, exchange and SEBI components, then round
   GST to paise.
4. Sum the rounded components into `total`.

This order is a contract and is covered by a hand-calculated fixture. It prevents a one-paisa
drift between the worker, API and tests. `costs_total` on a trade is the sum of the entry and exit
leg totals. The per-leg breakdown is stored in `backtest_order_intents.costs`.

### 5.3 Slippage model

`SLIPPAGE_MODEL_NSE_INTRADAY` is another versioned configuration:

```json
{
  "model": "nse-cash-intraday",
  "version": 1,
  "slippageTicks": 1,
  "spreadTicks": 1,
  "stressMultiplier": 1.5
}
```

- Baseline adverse ticks per side = `slippageTicks + spreadTicks = 2`.
- Stress adverse ticks per side = `2 × 1.5 = 3`.
- The values are configurable; a new version changes future runs only.
- Slippage is applied to entry, stop, target and EOD fills as an adverse price movement. It is not
  added as an accounting charge.

### 5.4 Pinning

- The seed creates `cost_model/nse-cash-intraday` v1 and
  `slippage_model/nse-cash-intraday` v1.
- The runnable `orb-15m` version binds them with roles `cost` and `slippage`.
- A run pins `cost_model_configuration_version_id` and
  `slippage_model_configuration_version_id`. `backtest_runs.cost_model_version` and
  `slippage_model_version` keep the human-readable `nse-cash-intraday@1` label.
- An explicit config version may be supplied at create time; otherwise the strategy binding is
  used. If neither is effective, the API returns `422`.
- A run never re-resolves a cost or slippage rate per historical day.

### 5.5 Worked example

Buy 100 shares at ₹100.00, sell 100 shares at ₹101.00:

| Leg | Brokerage | STT | Exchange | SEBI | Stamp | GST | Total |
| --- | --------- | --- | -------- | ---- | ----- | --- | ----- |
| Buy | 3.00 | — | 0.30 | 0.01 | 0.30 | 0.60 | 4.21 |
| Sell | 3.03 | 2.53 | 0.30 | 0.01 | — | 0.60 | 6.47 |
| Total | | | | | | | **10.68** |

Gross P&L is ₹100.00; net P&L is ₹89.32. The unit test asserts these exact values.

---

## 6. Metrics, equity and promotion

### 6.1 Equity curve

- One row per trading day per window, including days with no trade.
- `equity` is the end-of-day equity after all exits. The strategy is flat at EOD.
- `cash` equals equity on flat days; on a trade day it is the post-exit cash.
- `open_pnl` is `0` at the end of the day by construction; the column is kept for contract
  compatibility and future intraday curves.
- `exposure` is the maximum entry notional of the day in rupees. The `exposure_pct` metric divides
  the mean daily exposure by the mean daily equity. A flat day stores `0`.
- `drawdown_pct` is `(peak − equity) / peak`, where the peak starts at the window's
  `initial_capital` and only rises on new equity highs.
- A window's `initial_capital` is the run's `initial_capital`; it does not inherit the previous
  window's ending equity.
- Compounding applies inside the window. Each closed trade updates the window's equity, the next
  session is sized from it, and a same-day second entry sizes from the updated value when the R4
  execution port returns net P&L.

### 6.2 Metric catalog

Every metric is a row in `backtest_metrics` with `metric_key`, `metric_value`, `metric_unit` and
`metric_group`. Window metrics carry `window_id`; run-level summary metrics carry `null`.

| Key | Unit | Group | Definition |
| --- | ---- | ----- | ---------- |
| `trade_count` | count | activity | Closed round trips |
| `win_count` | count | activity | Trades with net P&L > 0 |
| `loss_count` | count | activity | Trades with net P&L < 0 |
| `win_rate` | ratio | activity | `win_count / trade_count` |
| `entry_attempts` | count | execution | Entry intents written |
| `entry_fills` | count | execution | Entry intents filled |
| `entry_unfilled` | count | execution | Entry intents cancelled or rejected |
| `fill_rate` | ratio | execution | `entry_fills / entry_attempts` |
| `slippage_cost` | currency | execution | Sum of adverse price movement × quantity |
| `gross_pnl` | currency | returns | Sum of `(exit − entry) × quantity` |
| `total_costs` | currency | returns | Sum of entry and exit cost legs |
| `net_pnl` | currency | returns | `gross_pnl − total_costs` |
| `net_expectancy` | currency | returns | `net_pnl / trade_count`; `0` when no trades |
| `profit_factor` | ratio | returns | Gross profit / absolute gross loss; `null` when no losses |
| `average_win` | currency | returns | Mean net P&L of winners |
| `average_loss` | currency | returns | Mean net P&L of losers |
| `average_r_multiple` | ratio | risk | Mean `net_pnl / (quantity × (entry − stop))` |
| `max_drawdown_pct` | ratio | risk | Largest peak-to-trough equity decline |
| `max_drawdown_amount` | currency | risk | Largest peak-to-trough equity decline |
| `longest_drawdown_days` | days | risk | Longest run below a prior peak |
| `positive_day_pct` | ratio | returns | Days with net P&L > 0 / trading days |
| `return_pct` | ratio | returns | `ending_equity / initial_capital − 1` |
| `cagr_pct` | ratio | returns | Annualised return over the window's calendar days |
| `exposure_pct` | ratio | risk | Mean daily exposure / mean daily equity |
| `average_holding_minutes` | minutes | activity | Mean filled entry-to-exit duration |
| `trading_days` | count | activity | Calendar trading days in the window |

Missing values are not invented. If `trade_count = 0`, `profit_factor` and `average_r_multiple`
are absent; the promotion gate treats an absent value as a failure. The API returns metrics as a
keyed map plus the ordered rows.

### 6.3 Promotion gates

Thresholds are contract constants, matching `context/backtesting.md`:

```ts
export const PROMOTION_THRESHOLDS = {
  minClosedTrades: 200,
  minProfitFactor: 1.2,
  maxDrawdownPct: 0.08,
  minWalkForwardPositivePct: 0.7,
  stressSlippageMultiplier: 1.5,
} as const;
```

| Gate key | Applies to | Rule |
| -------- | ---------- | ---- |
| `oos_trade_count` | holdout | `trade_count >= 200`; otherwise extend validation |
| `net_expectancy` | holdout | `> 0` after all costs |
| `profit_factor` | holdout | `>= 1.2` |
| `max_drawdown` | holdout | `max_drawdown_pct <= 0.08` |
| `walk_forward_consistency` | walk-forward | `>= 70%` of windows have `net_expectancy > 0` |
| `slippage_stress` | stress | `net_expectancy > 0` at 1.5x adverse ticks |
| `historical_constituents` | holdout | Pass only with an approved point-in-time NIFTY 50 constituent snapshot; R4 has none, so this is `blocked` |
| `paper_trading` | paper | `not_evaluated` until R7 |
| `actual_execution` | live pilot | `not_evaluated` until R8 |

`historical_constituents` is the explicit survivorship guardrail from the R2 plan. R4 labels the
run as `universeBasis=current_constituents` and cannot claim a historically accurate NIFTY 50.
An admin may waive the gate with a written note.

Each gate result carries `status` = `passed`, `failed`, `blocked` or `not_evaluated`, plus
`applicable`, `threshold`, `observed` and an explanatory note. `blocked` means the evidence needed
to decide the gate does not exist yet; it is treated as a failure unless explicitly waived.

### 6.4 Review workflow

1. The worker writes one `strategy_promotion_reviews` row per suite window type:
   `development`, `validation`, `holdout`, `walk_forward`, `stress`.
2. `status` starts `draft`. `thresholds` stores the threshold snapshot. `results` stores
   `{ version, suiteVersion, gates[], metrics, windowIds, gateWaivers[], holdoutUsage }`.
3. `results.recommendedStatus` is `failed` when any applicable gate is failed or blocked;
   otherwise `passed`.
4. `PATCH /backtests/:id/promotion-reviews/:reviewId` (admin) sets
   `passed`/`failed`/`waived`, writes `reviewed_by`, `reviewed_at` and a required note for
   `waived`. The body may also carry `gateWaivers: [{ gateKey, note }]`; each waiver is stored in
   `results.gateWaivers` with the actor and timestamp.
5. The API rejects `passed` while an applicable gate is `failed` or `blocked` without a matching
   gate waiver. The operator must either fix the result or explicitly waive the blocking gate with
   a note. `waived` at the review level means the whole review is set aside, not that the strategy
   passed.
6. `paper_trading` and `actual_execution` are `not_evaluated` and do not block an R4 research
   review; they block any future live-promotion decision.
7. A waived gate is always visible on the detail page and in the audit trail; it is never rendered
   as a pass.

### 6.5 Holdout discipline

R4 cannot prove that a human never looked at holdout results. It can make reuse visible:

- Every holdout run is audited and listed in the new run's `holdoutUsage`.
- If the same strategy version and parameter hash already have a completed holdout window, the
  review records `holdoutReuse=true` and requires a non-empty confirmation note before an admin
  can mark the review `passed` or `waived`.
- The dashboard shows the prior holdout runs and their timestamps.
- The gate itself is a warning, not an automatic failure. The process rule remains: do not tune
  against holdout results.

### 6.6 Universe bias gate

`universeBasis=current_constituents` is stored on the run and shown in the detail header. The
`historical_constituents` gate is `blocked` because no point-in-time series exists. Until a
reviewed snapshot is added, no R4 review can recommend `passed` without a waiver. The waiver is
recorded, not hidden.

---

## 7. Data model changes

### 7.1 `backtest_runs`

Keep the existing columns and add:

| Column | Type | Purpose |
| ------ | ---- | ------- |
| `risk_configuration_version_id` | uuid FK → `configuration_versions` | Pinned risk config |
| `cost_model_configuration_version_id` | uuid FK → `configuration_versions` | Pinned cost model |
| `slippage_model_configuration_version_id` | uuid FK → `configuration_versions` | Pinned slippage model |
| `parameter_hash` | char(64) | Pinned parameter payload hash |
| `universe` | jsonb NOT NULL DEFAULT `'{}'` | Market and resolved-instrument snapshot, coverage basis |
| `mode` | varchar(20) NOT NULL DEFAULT `'single'` | `single` or `suite` |
| `suite_version` | varchar(30) | `r4-2026-12` for suite runs, null for custom |

Constraints and indexes:

- `dataset_to > dataset_from`, `initial_capital > 0` and status checks remain.
- `chk_backtest_runs_mode` checks `single|suite`.
- `chk_backtest_runs_universe` checks `jsonb_typeof(universe) = 'object'`.
- A partial unique index on `(strategy_version_id)` where status in `('queued','running')`.
- Indexes for `(strategy_version_id, created_at DESC)`, `(status)` and `(dataset_from, dataset_to)`
  already exist from `0003`; keep them.

`cost_model_version` and `slippage_model_version` remain the human-readable labels and are not
dropped.

### 7.2 `backtest_windows`

Add:

| Column | Type | Purpose |
| ------ | ---- | ------- |
| `started_at` | timestamptz | Window execution start |
| `finished_at` | timestamptz | Window execution end |
| `error` | jsonb | `{code, message, day?}` for a failed or skipped window |
| `summary` | jsonb NOT NULL DEFAULT `'{}'` | Bounded counts: trading days, evaluated days, skipped-by-reason, exclusions |

Change the `window_type` check to include `custom`. Keep the existing
`development|validation|holdout|walk_forward|stress` values.

`parameters` stores `{suiteVersion, slippageMultiplier, costModelVersion, slippageModelVersion,
instrumentExclusions[]}`. The exclusion list is bounded by the universe size.

### 7.3 `backtest_trades`

The table is reserved and empty. The migration asserts zero rows before altering.

- Make `window_id` `NOT NULL` and change its FK to `ON DELETE CASCADE`.
- Make `exit_at` `NOT NULL`; a trade row is only written after the exit fill.
- Add `costs` jsonb NOT NULL DEFAULT `'{}'` with the entry/exit cost breakdown.
- Add `entry_slippage_ticks` and `exit_slippage_ticks` numeric(10,4) for execution evidence.
- Keep `gross_pnl`, `costs_total`, `initial_stop`, `target`, `exit_reason` and
  `signal_snapshot`. Do not re-add derived `net_pnl` or `r_multiple`; they belong in metrics.
- The unique key is `(backtest_run_id, window_id, instrument_id, entry_at)`.

### 7.4 `backtest_order_intents` (new table)

One row per simulated order attempt. This is the audit trail for unfilled and cancelled entries.

| Column | Type | Notes |
| ------ | ---- | ----- |
| `id` | uuid PK | |
| `backtest_run_id` | uuid FK → `backtest_runs` ON DELETE CASCADE | |
| `window_id` | uuid FK → `backtest_windows` ON DELETE CASCADE | |
| `instrument_id` | uuid FK → `instruments` | |
| `trade_id` | uuid FK → `backtest_trades` ON DELETE SET NULL | Set for a filled exit intent |
| `intent_type` | varchar(10) | `entry`, `stop`, `target`, `eod` |
| `side` | varchar(4) | `buy`, `sell` |
| `requested_at` | timestamptz | Signal time for an entry; fill time for a resting exit |
| `candle_start` | timestamptz | Decision or trigger bar |
| `limit_price` | numeric(20,4) | Protection cap for an entry |
| `quantity` | numeric(20,4) | Submitted whole-share quantity |
| `status` | varchar(20) | `filled`, `unfilled`, `cancelled`, `rejected` |
| `reason_code` | varchar(40) | `protection_breach`, `no_fill_in_bar`, `invalid_stop`, `unsizeable`, `filled`, `missing_exit_bar` |
| `resolved_at` | timestamptz | Fill or cancellation time |
| `fill_price` | numeric(20,4) | Null when unfilled |
| `slippage_ticks` | numeric(10,4) | Applied adverse ticks |
| `spread_ticks` | numeric(10,4) | Applied spread ticks |
| `costs` | jsonb NOT NULL DEFAULT `'{}'` | Per-leg cost breakdown |
| `evidence` | jsonb NOT NULL DEFAULT `'{}'` | Bounded decision evidence |
| `created_at` | timestamptz NOT NULL DEFAULT now() | |

Checks: intent type, side, status and reason vocabularies; `fill_price > 0` when filled;
`quantity > 0`; `fill_price is null` when not filled. Indexes on
`(backtest_run_id, window_id, requested_at)`, `(backtest_run_id, status)` and
`(backtest_run_id, instrument_id)`.

This table adds one logical table: the verify count moves from **59 to 60**.

### 7.5 `backtest_equity_curve`

- Add `window_id` uuid NOT NULL FK → `backtest_windows` ON DELETE CASCADE.
- Replace `uq_backtest_equity_point` with a unique index on
  `(backtest_run_id, window_id, curve_date)`.
- Keep `equity`, `cash`, `open_pnl`, `drawdown_pct` and `exposure`.
- The table is reserved and empty; the migration asserts zero rows first.

### 7.6 `backtest_metrics`

- Add `window_id` uuid nullable FK → `backtest_windows` ON DELETE CASCADE.
- Drop the existing unique index on `(backtest_run_id, metric_key)`.
- Create `uq_backtest_metrics_window_key` on `(backtest_run_id, window_id, metric_key)` where
  `window_id IS NOT NULL`.
- Create `uq_backtest_metrics_run_key` on `(backtest_run_id, metric_key)` where `window_id IS NULL`.
- Add an index on `(backtest_run_id, window_id, metric_group)`.

### 7.7 `strategy_promotion_reviews`

- Add a partial unique index on
  `(strategy_version_id, backtest_run_id, review_type)` where `backtest_run_id IS NOT NULL`.
- `thresholds` stores the threshold snapshot and `results` stores gates, metrics and window ids.
- `reviewed_by` and `reviewed_at` are set only by the confirmation endpoint.
- No new status values; `draft|passed|failed|waived` are sufficient.

### 7.8 Configuration types and bindings

Migration `0026` extends two checks:

- `configuration_versions.config_type` gains `cost_model` and `slippage_model`.
- `strategy_config_bindings.role` gains `cost` and `slippage`.

No new configuration table is needed. `CONFIGURATION_TYPES` gains `cost_model` and
`slippage_model`, and `BINDING_ROLES` gains `cost` and `slippage`, in
`packages/contracts/configuration/configuration.constants.ts`. The JSON schemas live beside
`riskConfigurationSchema` in `packages/contracts/configuration/schemas.constants.ts`; the model
rates, defaults and pure math live in `packages/contracts/backtesting/cost-model.*` and
`packages/contracts/backtesting/slippage.*`. The API validates payloads with the existing
JSON-schema validator, and the configuration list/detail UI learns the two new type labels.

### 7.9 Job definition and database checks

- Add `backtest-execution` to the `JobName` union and `JOB_DEFINITIONS`:
  `queueName: QUEUES.backtestExecution`, `jobType: 'research'`, stages
  `prepare`, `windows` (quantified), `finalize`.
- Migration `0026` recreates `chk_job_runs_name` with `backtest-execution`.
- Migration `0026` recreates `chk_job_run_events_stage` with the new `windows` stage key.
- The queue already exists in `QUEUES`; no queue constant changes.

### 7.10 Migration `0026_r4_backtesting.sql`

Forward-only. The file contains, in order:

1. Guard blocks asserting `backtest_trades` and `backtest_equity_curve` are empty before
   destructive alterations.
2. Extension of the configuration-type and binding-role checks.
3. New `backtest_runs` columns, checks and the active-run partial unique index.
4. New `backtest_windows` columns and the `custom` window type.
5. Tightening and extension of `backtest_trades`.
6. Creation of `backtest_order_intents` and its indexes.
7. `backtest_equity_curve.window_id` and the replacement unique index.
8. `backtest_metrics.window_id` and the replacement unique indexes.
9. The promotion-review unique index.
10. The `job_runs` and `job_run_events` check replacements.

`0001`–`0025` are never edited. A future generated migration starts at `0027`.

### 7.11 Seed and mode changes

`packages/database/seed.ts` adds, idempotently:

- `configuration_versions` row for `cost_model/nse-cash-intraday` v1;
- `configuration_versions` row for `slippage_model/nse-cash-intraday` v1;
- bindings for roles `cost` and `slippage` on the runnable `orb-15m` version;
- no auto-created backtest run.

The system configuration schema gains `backtesting` in the `tradingMode` enum. `researchModes` in
`@ai-trading/contracts/configuration` becomes `offline|research|backtesting`, and
`assertResearchMode` keeps its name but accepts the third mode and names all three in its error.
The seed continues to default to the runtime `TRADING_MODE`; a research installation is unchanged.
The API startup account-mode check in `SystemControlService.onModuleInit` allows `offline`,
`research` and `backtesting`; it still rejects any active account in `paper` or `live`.

### 7.12 `verify.ts` changes

`pnpm db:verify` must assert:

- 60 logical tables and one materialized view;
- `backtest_order_intents` exists with its indexes;
- `backtest_equity_curve.window_id`, `backtest_metrics.window_id`,
  `backtest_trades.window_id NOT NULL`, `backtest_trades.costs`, the new run columns and the
  active-run unique index;
- `cost_model/nse-cash-intraday` v1 and `slippage_model/nse-cash-intraday` v1 exist, are bound to
  the runnable version and have valid payload hashes;
- the `job_runs` name check includes `backtest-execution`;
- the `job_run_events` stage check includes `windows`;
- the existing R1–R3 invariants still hold, including exactly one runnable `orb-15m` version and
  zero live orders.

---

## 8. Backtest pipeline

### 8.1 API creation flow

`POST /backtests` validates in this order:

1. Strategy version exists and belongs to the strategy; `resolveStrategyRuntime` is `registered`.
2. The pinned parameter config is explicit or effective; its payload validates against the
   version schema.
3. The risk config is effective; it validates against `riskConfigurationSchema`.
4. The cost and slippage configs are explicit or effective; they validate against their schemas.
5. `mode='suite'` uses the fixed suite bounds; `mode='single'` validates dates inside the data
   bounds, `fromDate <= toDate`, `toDate <= today` and the day cap.
6. The universe resolves to sync-target equities with complete coverage or classified provider
   omissions; the NIFTY 50 index exists and has decision-window coverage. R3's readiness rules are
   reused, not re-implemented.
7. No active run exists for the strategy version.
8. One active account in `offline|research|backtesting` exists. This is a separate query from R3's
   evaluation-account query so R3 behaviour does not change.
9. Create `job_runs`, `backtest_runs` and the planned `backtest_windows` in one transaction.
10. Enqueue `backtest-execution` with `{jobRunId, backtestRunId}`. If the queue add fails, delete
    the run and job and return `503`.
11. Record the audit row and return the run detail.

### 8.2 Job definition

```ts
'backtest-execution': {
  queueName: QUEUES.backtestExecution,
  jobType: 'research',
  stages: [stage('prepare'), stage('windows', true), stage('finalize')],
}
```

The job is operator-initiated, unscheduled and runs with concurrency 1. It is created only through
`POST /backtests`.

### 8.3 Worker stages

| Stage | Work | Events |
| ----- | ---- | ------ |
| `prepare` | Load run and pinned configs, validate runtime and schemas, resolve universe, load actions and coverage, delete old artifacts, mark windows queued, mark run running | `entered`, `warning` with universe size and suite version, `completed` |
| `windows` | Day-major replay across all windows | `progress` per completed day with window id, trading date, fills and unfilled count; `completed` with window/day totals |
| `finalize` | Compute window metrics, run-level summary, equity checks, promotion reviews, mark run completed | `completed` with trade/cost/net/gate counts |

Failure behaviour mirrors R3: mark the run `failed`, write `{code, message, windowId?, tradingDate?}`
to `backtest_runs.error`, complete the current stage as failed, and rethrow.

### 8.4 Day-major replay

The naive implementation would loop windows and reload the same candles for overlapping ranges.
R4 avoids that:

1. Build the union of trading dates across all windows.
2. For each date in ascending order, load the session context once:
   - calendar row and normal-session check;
   - coverage rows for the universe and index;
   - provider omissions for the date;
   - final one-minute candles for the universe and index;
   - index history for the EMA lookback;
   - same-slot volume history for the preceding complete sessions;
   - corporate actions in the window plus the 45-session warm-up.
3. Apply corporate-action adjustments and determine instrument exclusions for each window.
4. Run the ORB session book once per window that contains the date, with that window's equity and
   execution model.
5. Persist the day's trades, intents and equity point. Batch inserts per day; do not hold the full
   suite in memory.

The shared loader is extracted from `StrategyEvaluationService` into a worker-level
`StrategySessionDataService`. R3 evaluation and R4 backtesting both use it. R3's behaviour is
protected by its existing unit/integration tests and a golden-signal fixture before the refactor.

### 8.5 Data preflight

R4 reuses R3's strict rules:

- Sync-target equities only.
- The index must have every decision-window minute; otherwise the day is skipped for every
  instrument with `index_insufficient_coverage`.
- A classified provider omission excludes the instrument-day; an index omission excludes the whole
  day.
- A missing minute inside the instrument decision window skips the instrument-day with
  `coverage_partial`.
- A missing minute only in the exit window withholds an entry with `exit_window_incomplete`; R4
  never assumes a stop/target path.
- A special session is skipped with `special_session`.
- A corporate-action exclusion is recorded per window.

R4 does **not** implement the R2 proposal's `partial + volume_reconciled` acceptance. The daily
oracle that supported it was removed in `0011`, and the as-built strict-coverage rule is the source
of truth. Missing bars are never filled.

### 8.6 Persistence

Per day, in one transaction where practical:

- insert filled entry/exit intents and unfilled entry intents;
- insert completed trades;
- insert the window's equity point;
- update the window summary counters.

At window end:

- compute metrics and insert `backtest_metrics` rows for the window;
- update the window status and `finished_at`;
- write the window's `summary`.

At run end:

- compute run-level summary metrics;
- create the five promotion reviews with gate results;
- mark the run completed.

### 8.7 Cancellation, retry and failure

- Before each day and before each window, check the job run's cancellation flag.
- On cancellation, mark the current window and run `cancelled`, keep completed artifacts, and
  return a cancellation result.
- Worker attempts are 1; a failed run is visible and must be recreated, matching R3. There is no
  in-place retry endpoint.
- A retried job (manual requeue) is safe because `prepare` deletes and recreates artifacts.
- A single instrument-day data problem is a skip, not a run failure. An unexpected database or
  programming error fails the window and the run.

### 8.8 Performance envelope

- Suite range: 2022-01-01 → 2026-09-30, about 1,175 unique trading days.
- Universe: 50 equities plus the index.
- Rows touched: roughly 22–24 million one-minute candles per full pass.
- Day-major loading means one candle read per date, not one per overlapping window.
- Target: a full suite completes in under 60 minutes on the development machine with concurrency
  1, and the worker process stays under 1.5 GB RSS.
- Operational caps: `BACKTEST_MAX_DAYS = 1300`, `BACKTEST_MAX_INSTRUMENTS = 200`, suite fixed at
  the preset. These are caps, not business rules.

---

## 9. API surface

All routes are under `/api/v1`, require a session and use `@ApiSessionAuth()`. Admin is required
for create, cancel and review confirmation, matching R3's evaluation permissions.

| Method | Path | Purpose | Response |
| ------ | ---- | ------- | -------- |
| `POST` | `/backtests` | Create a single or suite run and enqueue it | `BacktestRunDetail` |
| `GET` | `/backtests` | List runs with status/mode/strategy/date filters | paginated `BacktestRun[]` |
| `GET` | `/backtests/summary` | Counts by status and mode | `BacktestSummary` |
| `GET` | `/backtests/:id` | Run detail with configs, universe, windows and summary | `BacktestRunDetail` |
| `GET` | `/backtests/:id/windows` | Window rows with status, summary and metrics | `BacktestWindow[]` |
| `GET` | `/backtests/:id/trades` | Paginated closed trades | `BacktestTrade[]` |
| `GET` | `/backtests/:id/intents` | Paginated order intents, filtered by status/type | `BacktestOrderIntent[]` |
| `GET` | `/backtests/:id/equity` | Equity points, optionally per window | `BacktestEquityPoint[]` |
| `GET` | `/backtests/:id/metrics` | Metrics, optionally per window | `BacktestMetric[]` |
| `GET` | `/backtests/:id/promotion-reviews` | Gate reviews | `PromotionReview[]` |
| `PATCH` | `/backtests/:id/promotion-reviews/:reviewId` | Confirm pass/fail/waive, optionally waiving named gates | `PromotionReview` |
| `POST` | `/backtests/:id/cancel` | Cancel a queued/running run | `BacktestRunDetail` |

DTO rules:

- `mode`: `suite|single`.
- `strategyVersionId` required UUID.
- `configurationVersionId`, `riskConfigurationVersionId`,
  `costModelConfigurationVersionId`, `slippageModelConfigurationVersionId` optional UUIDs.
- `initialCapital` required number, minimum `0.01`.
- `instrumentIds` optional, max 200 UUIDs.
- `fromDate`/`toDate` required for `single`, forbidden for `suite`.
- `windowType` required for `single`: `development|validation|holdout|custom`.
- `name` optional, max 160; the server derives a name when absent.
- `note` optional, max 2000.
- `stressSlippageMultiplier` optional for custom single runs, default `1`; suite stress is fixed at
  `1.5`.
- The promotion confirmation DTO carries `status`, `note` and optional
  `gateWaivers: [{ gateKey, note }]`.

Swagger:

- Every request DTO gets `@ApiProperty`/`@ApiPropertyOptional`.
- Every response gets a DTO with `@ApiOkResponse`/`@ApiCreatedResponse`.
- Path and query params get `@ApiParam`/`@ApiQuery`.
- The Swagger CLI plugin remains unconfigured; decorators are explicit.

Audit actions: `backtest.run.created`, `backtest.run.cancelled`,
`backtest.promotion_review.confirmed`.

---

## 10. Dashboard

### 10.1 Routes

| Route | Composition |
| ----- | ----------- |
| `/backtests` | Summary cards, filters, paginated run table, "New backtest" dialog |
| `/backtests/[id]` | Header, tabs, window table, charts, trade/intent tables, promotion panel |

Add `Backtests` to the research navigation group in
`packages/contracts/navigation/navigation.constants.ts`.

### 10.2 List page

- Status cards: queued/running/completed/failed.
- Table columns: name, strategy/version, mode, dataset, status, windows completed, created at.
- Filters: status, mode, strategy version, date range.
- New-run dialog: strategy version, mode, preset/custom range, initial capital, instrument subset,
  parameter/risk/cost/slippage config versions, note.
- The dialog reuses the R3 evaluation dialog patterns: server-rendered options, disabled submit
  while pending, inline 422 errors.

### 10.3 Detail page

Header:

- name, status badge, mode, suite version, dataset, initial capital, created/finished times;
- strategy version, parameter/risk/cost/slippage config chips;
- `universeBasis=current_constituents` warning;
- job-run link and cancel action.

Tabs:

1. **Overview** — metric cards for the holdout and validation windows, equity chart, drawdown
   chart, net P&L after costs, fill rate, slippage cost.
2. **Windows** — eleven-row table: type, range, status, trades, net expectancy, profit factor, max
   drawdown, stress multiplier.
3. **Trades** — paginated table: window, symbol, entry/exit, quantity, entry/exit price, gross P&L,
   costs, stop, target, exit reason.
4. **Intents** — paginated table focused on unfilled/rejected entries: symbol, time, limit,
   quantity, status, reason, slippage ticks.
5. **Promotion** — gate table with threshold, observed, pass/fail/blocked, recommendation; confirm
   dialog for pass/fail/waive; note required for waive and for reused holdout.
6. **Configuration** — pinned config payload hashes, universe snapshot, exclusions, cost/slippage
   models.

Charts use the existing `recharts` dependency. No new chart library.

### 10.4 UX consistency checklist

- Reuse the existing page shell, cards, badges, data tables, dialogs, empty states and pagination.
- Reuse the existing API proxy and browser client; the session token stays HttpOnly.
- Subscribe to the existing job socket for status changes; the HTTP response remains authoritative
  on first render.
- Format IST dates, INR amounts and percentages through the existing format helpers.
- No browser verification by policy; visual review is the operator's.

---

## 11. Testing and verification

### 11.1 Unit tests

`packages/contracts/backtesting` and `packages/backtesting`:

- Window planner: suite yields eleven windows; walk-forward is contiguous; custom rejects invalid
  ranges.
- Cost model: the worked example; brokerage cap; buy/sell component split; paise rounding; zero
  quantity rejected.
- Slippage: baseline two ticks, stress three ticks, tick alignment.
- Entry fill: normal fill, protection breach, bar-high cap, no look-ahead.
- Exit fill: stop, target, stop-first, gap-down stop, gap-up target, EOD, EOD fallback, missing bar.
- Sizing: by-risk, by-cash, costs in cash constraint, unsizeable, invalid stop.
- Corporate actions: split adjustment, bonus volume adjustment, unadjustable exclusion, dividend
  no-op.
- Equity: compounding, daily point on flat days, drawdown from initial capital.
- Metrics: no-trade window, all-win profit factor null, drawdown, CAGR, expectancy, fill rate.
- Gates: each threshold boundary, blocked constituent gate, not-evaluated R7/R8 gates.
- Determinism: two runs over the same fixture produce identical outputs.

### 11.2 R3 regression tests

Before the session-book refactor is accepted:

- Run the existing ORB golden tests unchanged.
- Assert the R3 default execution port reproduces the current signals, prices, limits, reasons and
  diagnostics for every fixture.
- Assert `strategy-evaluation` integration still produces the same rows.

### 11.3 Integration tests

`tests/integration` (testcontainers):

- Migrate from empty and seed; assert 60 tables, the new columns/indexes/table, the two configs and
  bindings.
- Insert a synthetic 1-minute dataset for two equities and the NIFTY index across 25 sessions,
  including:
  - one breakout/target day,
  - one gap-above-protection day (unfilled entry),
  - one stop day,
  - one EOD day,
  - one split day with a valid factor,
  - one merger day that excludes the instrument.
- Create a single run through the repository, execute the worker service with a stub tracker, and
  assert trades, intents, equity and metrics.
- Create a suite run with shortened test presets injected through the contract constants, and
  assert window rows and promotion reviews.
- Re-run the same run and assert no duplicate rows.
- Cancel between days and assert `cancelled` plus readable partial artifacts.
- Assert a failed window marks the run failed and preserves the other windows.

### 11.4 API tests

- Create validation: invalid strategy/version, invalid config, invalid dates, future date, too many
  days, no coverage, active-run conflict, queue failure rollback.
- RBAC: non-admin create/cancel/confirm rejected; admin allowed.
- Pagination and filters for runs, trades and intents.
- Promotion confirmation: `passed` rejected while a gate is failed/blocked; waive requires a note;
  holdout reuse requires a note.
- Audit rows are written.
- Swagger metadata compiles through the Nest build.

### 11.5 Contract tests

- The strategy package still imports only `contracts` and exposes the same ORB contract.
- The API still does not import order, position or trading modules.
- The Upstox adapter still has no order, modify or cancel method.
- The placeholder order controllers still expose no routes.
- `assertResearchMode` accepts `offline`, `research` and `backtesting` and rejects `paper`/`live`.
- `packages/backtesting` imports no database, queue or framework code.

### 11.6 Verification gates

- `pnpm lint` — includes the architecture boundary check and the contracts ownership check; the
  final `Contracts ownership OK ...` line must appear.
- `pnpm typecheck` for the touched projects.
- `pnpm test` for `contracts`, `backtesting`, `strategies`, `trading-engine`, `database`, `api`,
  `worker`, `web` and `tests`.
- `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:verify` from empty and from a seeded R3 database.
- `pnpm --filter @ai-trading/tests test:integration` with Docker running.
- `pnpm --filter @ai-trading/tests test:broker-contracts`.
- No `pnpm build` on completion unless requested or a build failure is being diagnosed.
- No browser verification and no Playwright run unless explicitly requested.

### 11.7 Documentation updates

- `docs/operations/backtesting.md` — new runbook: suite, cost model, fill rules, gate workflow,
  cancellation and known limitations.
- `docs/operations/job-ledger.md` — `backtest-execution`, stages, concurrency and cancellation.
- `docs/operations/implementation-notes.md` — R4 decisions and deviations.
- `docs/operations/schema-column-audit.md` — new table and columns.
- `docs/strategies/opening-range-breakout.md` — R4 execution assumptions and the R3-to-R4 handoff.
- `context/current-implementation.md` — R4 delivered, 60 tables, new job/routes.
- `context/deployment-order.md`, `context/high-level-architecture.md`,
  `context/design-patterns.md` — R4 status.
- `AGENTS.md` — the "current release is R3" sentence, after delivery.
- `README.md` — quick-start mention of the backtest surface.

---

## 12. Work plan

Each phase ends with a green targeted check. Full gates run at the end.

### Phase 0 — Freeze contracts and fixtures

- Add `packages/contracts/backtesting` types, constants and pure helpers.
- Extend `CONFIGURATION_TYPES` and `BINDING_ROLES` and add the cost/slippage configuration
  schemas.
- Add the suite preset, walk-forward rule, cost model, slippage model, metric keys and gate
  thresholds.
- Add synthetic fixtures: normal fill, protection breach, stop/target/EOD, split, unadjustable
  action, no-trade window.
- Add the execution-port types to `contracts/trading-engine`.
- Acceptance: contracts typecheck; fixture expectations reviewed; no `.types.ts` outside
  `contracts`.

### Phase 1 — Schema, seed and verification

- Write `0026_r4_backtesting.sql`.
- Add the cost/slippage configs and bindings to the seed.
- Update `verify.ts` to 60 tables and the new objects.
- Update the job definition and database checks.
- Acceptance: migrate/seed/verify from empty and from a seeded R3 database.

### Phase 2 — Pure engine

- Implement window planning, corporate-action adjustment, fill math, cost/slippage application,
  equity, metrics and gate evaluation in `packages/backtesting`.
- Unit-test every rule and the worked cost example.
- Acceptance: pure tests green; no database/queue import.

### Phase 3 — Session book and R3 regression

- Extract the ORB session loop into `packages/strategies/opening-range-breakout/session-book.ts`.
- Add the R3 default execution port and prove byte-identical R3 signals.
- Add the simulated port in `packages/backtesting`.
- Acceptance: R3 golden and integration tests unchanged.

### Phase 4 — Worker pipeline

- Implement `BacktestExecutionService` and register the module and processor.
- Extract the shared `StrategySessionDataService` from the R3 worker.
- Implement day-major replay, persistence, cancellation and failure handling.
- Acceptance: integration tests for single and suite runs, idempotency and cancellation.

### Phase 5 — API

- Activate `BacktestsModule` in `AppModule`.
- Implement create/list/summary/detail/windows/trades/intents/equity/metrics/reviews/cancel.
- Add DTOs, Swagger, RBAC, audit and pagination.
- Acceptance: API tests green; Swagger compiles.

### Phase 6 — Dashboard

- Add navigation and `/backtests` routes.
- Implement list, new-run dialog, detail tabs, charts and promotion confirmation.
- Reuse R1/R2/R3 components and the realtime job stream.
- Acceptance: typecheck and web unit tests; no browser verification by policy.

### Phase 7 — Proof and handover

- Run a synthetic full suite and a real-data suite when the coverage gate is closed.
- Measure runtime and memory against the §8.8 envelope.
- Run the full lint/typecheck/test/integration/broker-contract suite.
- Update all docs in §11.7.
- Acceptance: §14 is satisfied and the handoff notes list every open check.

---

## 13. Risks and guardrails

| Risk | Guardrail |
| ---- | --------- |
| Two ORB implementations drift | One session book; R3 golden tests must stay identical after the extraction |
| Look-ahead in fills | Signals at bar close only; entry checks the next one-minute bar; exits start after the fill bar; no future-bar reads |
| Overstated fills | Protection cap, gap cancellation, adverse ticks, bar-range cap, no partial fills |
| Understated costs | Versioned statutory model, paise rounding, stress window at 1.5x, worked fixture |
| Survivorship bias | `universeBasis=current_constituents` label and a blocking `historical_constituents` gate |
| Holdout reuse | Audit, `holdoutUsage`, warning and required acknowledgement note |
| Overfitting | Fixed pinned parameters; no parameter search in R4 |
| Corporate-action distortion | Adjustment factors applied to history; unadjustable events exclude the instrument |
| Data gaps | Strict coverage, provider-omission exclusions, no filled bars, exit-window withholding |
| Duplicate or partial runs | Active-run unique index, artifact delete/insert in `prepare`, unique trade/intent/equity keys |
| Runaway runtime | Day-major loading, caps of 1,300 days and 200 instruments, one worker concurrency |
| Mode creep | `paper`/`live` refused; no order route; broker-contract tests unchanged |
| Schema bloat | Only R4-owned columns; derived values stay in metrics, not stored columns |
| Silent failure | Window and run errors are persisted; the UI shows completed and failed windows separately |

---

## 14. Acceptance / definition of done

R4 is done when all of the following are true:

1. `POST /backtests` creates a suite run with pinned parameter, risk, cost and slippage
   configuration and enqueues `backtest-execution`.
2. The suite creates development, validation, holdout, seven walk-forward and one stress window,
   each starting at `initial_capital`.
3. Every window produces trades, entry/exit/unfilled intents, a daily equity curve, metrics, and a
   bounded summary with skip reasons.
4. The holdout, walk-forward and stress gates are computed from stored metrics, and the promotion
   review is written as `draft` with a recommendation.
5. An admin can confirm `passed`/`failed`/`waived`; `waived` and reused holdout require a note; a
   failed or blocked gate prevents `passed`.
6. The cost model matches the worked example exactly; slippage and stress are observable in the
   intent rows and the `slippage_cost` metric.
7. Entry gaps beyond protection produce `cancelled` intents and no trades; stop-first, gap exits
   and EOD exits match the fixtures.
8. Corporate-action adjustments and exclusions are recorded and visible on the detail page.
9. The same input produces identical rows on a re-run; a second active run is rejected.
10. Cancellation leaves completed artifacts readable and marks the run `cancelled`.
11. The API has no order, position or trading route; the adapter has no write method; the mode
    guard refuses `paper` and `live`.
12. `pnpm lint` passes with the `Contracts ownership OK` line, typecheck and tests pass,
    `db:verify` passes with 60 tables, and no browser verification is claimed.

---

## Appendix A — Cost model reference

| Component | Rate | Side | Notes |
| --------- | ---- | ---- | ----- |
| Brokerage | 0.03% | both | ₹20 cap per order |
| STT | 0.025% | sell | Intraday cash equity |
| Exchange transaction charge | 0.00297% | both | NSE cash |
| SEBI charge | 0.0001% | both | ₹10 per crore |
| Stamp duty | 0.003% | buy | Intraday |
| GST | 18% | both | On brokerage + exchange + SEBI |
| DP charge | 0 | sell | Intraday only |

The rates are seeded defaults, not exchange law. Confirm them against the broker's contract note
before any live release. A change creates a new configuration version.

## Appendix B — Fill examples

**Normal entry.** Decision close 100.00, tick 0.05, protection 1, adverse 2. Cap =
100.00 + 3 × 0.05 = 100.15. Next bar opens 100.05, high 100.30. Fill =
min(100.15, 100.30, 100.15) = 100.15.

**Protection breach.** Next bar opens 100.20 > 100.15. The intent is `cancelled` with
`protection_breach`; no position opens.

**Gap-down stop.** Entry 100.15, stop 98.00, adverse 2 ticks. Next bar opens 97.50. Fill =
max(bar.low, min(97.50, 98.00) − 0.10) = 97.40, floored to tick.

**Both touched.** One bar has low ≤ stop and high ≥ target. The stop fills; the target does not.

**EOD.** The 15:15 bar opens 101.00; adverse 2 ticks. Fill = max(bar.low, 101.00 − 0.10) = 100.90.

## Appendix C — Metric edge cases

- No trades: `trade_count=0`, `net_expectancy=0`, `profit_factor` absent, `max_drawdown_pct=0`,
  `return_pct=0`.
- All winners: `profit_factor` absent (no gross loss); the gate fails on a missing value rather
  than reporting infinity.
- Breakeven trade: counted as a loss for `loss_count` only when net P&L < 0; a zero is neither a
  win nor a loss, and `win_rate + loss_rate` can be below 1.
- Drawdown starts at `initial_capital`; a first-day loss draws down from capital, not from the
  first day's close.
- CAGR uses calendar days, not trading days.

## Appendix D — Promotion review `results` shape

```json
{
  "version": 1,
  "suiteVersion": "r4-2026-12",
  "recommendedStatus": "failed",
  "gates": [
    {
      "key": "oos_trade_count",
      "label": "Out-of-sample closed trades",
      "applicable": true,
      "threshold": 200,
      "observed": 184,
      "status": "failed",
      "note": "Extend validation before promotion."
    }
  ],
  "metrics": {
    "trade_count": 184,
    "net_expectancy": 42.18,
    "profit_factor": 1.24,
    "max_drawdown_pct": 0.061
  },
  "windowIds": ["..."],
  "gateWaivers": [
    {
      "gateKey": "historical_constituents",
      "note": "Current-constituent pool accepted for this research cycle.",
      "waivedBy": "user-id",
      "waivedAt": "2026-12-02T10:00:00.000Z"
    }
  ],
  "holdoutUsage": {
    "priorHoldoutRuns": 0,
    "reused": false
  }
}
```

## Appendix E — Handoff to R5 and R7

**R5 (live signals, risk, orders):**

- Reuse the execution-port idea with a live order-state port, not the simulated port.
- Move daily loss, max drawdown and kill-switch enforcement into the risk engine.
- Add `risk_decisions`, orders, fills and positions. R4's `backtest_order_intents` is not an order
  ledger and must not be reused as one.
- Add historical tick-size and corporate-action completeness checks before live promotion.

**R7 (paper validation and readiness):**

- Reuse the R4 suite runner with paper sessions as the data source.
- Add the `paper_trading` promotion gate.
- Require at least 30 sessions and 50 completed trades, extending when short.
- Keep the R4 holdout and walk-forward records as the research baseline.

**R8 (controlled live):**

- Add the `actual_execution` gate and reconciliation evidence.
- Compare live fills and costs against the R4 simulated model and record the drift.

## Appendix F — Open checks

1. Historical NIFTY 50 constituent snapshot: source, approval process and storage. Until it exists,
   the `historical_constituents` gate blocks a passing review.
2. Real cost rates: confirm brokerage plan, exchange charges, stamp duty and GST against the
   broker contract note.
3. Historical tick-size changes, including the April 2025 revision: decide whether a tick-size
   history is needed before R7.
4. Bid/ask and spread calibration: R4 uses ticks because no historical quotes exist; R5/R6 can
   calibrate from live quotes.
5. Partial fills and participation caps: not modelled in R4; decide before larger position sizes.
6. Holdout discipline: R4 surfaces reuse; the process rule still depends on the operator.
7. Suite runtime on the production-like dataset: measure in Phase 7 and adjust caps if needed.
8. Daily loss and max drawdown enforcement: measured in R4, enforced in R5.
9. NIFTY 50 index coverage for the full suite range; without it, holdout gates cannot be evaluated.
10. Cost model persistence across future rate changes: each change is a new configuration version,
    never an edit.
