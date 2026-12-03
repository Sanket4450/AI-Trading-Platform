import {
  roundCurrency,
  roundMetricValue,
} from './backtesting.utils.js';
import { buildEquityCurve } from './equity.utils.js';
import { BACKTEST_METRIC_DEFINITIONS, BACKTEST_RUN_SUMMARY_WINDOW_TYPES } from './metrics.constants.js';
import type {
  BacktestMetricDefinition,
  BacktestMetricKey,
  BacktestMetricRow,
  BacktestMetricValues,
  BacktestMetricsInput,
  BacktestMetricsTrade,
  BacktestRunSummaryInput,
  BacktestRunSummaryPool,
  BacktestRunSummaryWindow,
} from './metrics.types.js';
import { calendarDaysInclusive, compareIsoDates } from './windows.utils.js';

const DEFINITIONS_BY_KEY = new Map(
  BACKTEST_METRIC_DEFINITIONS.map((definition) => [definition.key, definition]),
);

export function isBacktestMetricKey(value: string): value is BacktestMetricKey {
  return DEFINITIONS_BY_KEY.has(value as BacktestMetricKey);
}

export function metricDefinition(key: BacktestMetricKey): BacktestMetricDefinition {
  const definition = DEFINITIONS_BY_KEY.get(key);
  if (!definition) throw new Error(`Unknown backtest metric: ${key}`);
  return definition;
}

/** Ordered rows to keyed values, used by the API and the promotion review. */
export function toBacktestMetricValues(
  rows: readonly Pick<BacktestMetricRow, 'key' | 'value'>[],
): BacktestMetricValues {
  const values: BacktestMetricValues = {};
  for (const row of rows) values[row.key] = row.value;
  return values;
}

/** Ordered, nullable rows for one window or for the run-level summary (`windowId` null). */
export function backtestMetricRows(
  values: BacktestMetricValues,
  windowId: string | null,
): BacktestMetricRow[] {
  const rows: BacktestMetricRow[] = [];
  for (const definition of BACKTEST_METRIC_DEFINITIONS) {
    const value = values[definition.key];
    if (value === undefined || value === null) continue;
    rows.push({
      windowId,
      key: definition.key,
      value,
      unit: definition.unit,
      group: definition.group,
    });
  }
  return rows;
}

/** All 26 catalog metrics for one window, or for a pooled run summary. */
export function computeBacktestMetrics(input: BacktestMetricsInput): BacktestMetricValues {
  validateInput(input);

  const trades = input.trades;
  const tradeCount = trades.length;
  const winTrades = trades.filter((trade) => trade.netPnl > 0);
  const lossTrades = trades.filter((trade) => trade.netPnl < 0);
  const winCount = winTrades.length;
  const lossCount = lossTrades.length;
  const grossPnl = roundCurrency(sum(trades, (trade) => trade.grossPnl));
  const totalCosts = roundCurrency(sum(trades, (trade) => trade.costsTotal));
  const netPnl = roundCurrency(grossPnl - totalCosts);
  const grossProfit = sum(winTrades, (trade) => trade.netPnl);
  const grossLoss = sum(lossTrades, (trade) => trade.netPnl);
  const rValues = trades
    .map((trade) => {
      if (trade.stopPrice === null) return null;
      const risk = trade.quantity * (trade.entryPrice - trade.stopPrice);
      if (!(risk > 0)) return null;
      return trade.netPnl / risk;
    })
    .filter((value): value is number => value !== null);

  const points = input.equity.points;
  const meanExposure = points.length > 0 ? sum(points, (point) => point.exposure) / points.length : 0;
  const meanEquity = points.length > 0 ? sum(points, (point) => point.equity) / points.length : 0;
  const positiveDays = countPositiveDays(input.initialCapital, points);
  const holdingMinutes = trades.map(
    (trade) => (Date.parse(trade.exitAt) - Date.parse(trade.entryAt)) / 60_000,
  );

  return {
    trade_count: tradeCount,
    win_count: winCount,
    loss_count: lossCount,
    win_rate: tradeCount > 0 ? roundMetricValue(winCount / tradeCount) : 0,
    entry_attempts: input.entryAttempts,
    entry_fills: input.entryFills,
    entry_unfilled: input.entryUnfilled,
    fill_rate:
      input.entryAttempts > 0
        ? roundMetricValue(input.entryFills / input.entryAttempts)
        : 0,
    slippage_cost: roundCurrency(sum(trades, (trade) => trade.slippageCost)),
    gross_pnl: grossPnl,
    total_costs: totalCosts,
    net_pnl: netPnl,
    net_expectancy: tradeCount > 0 ? roundMetricValue(netPnl / tradeCount) : 0,
    profit_factor:
      lossTrades.length > 0
        ? roundMetricValue(grossProfit / Math.abs(grossLoss))
        : null,
    average_win: winCount > 0 ? roundMetricValue(grossProfit / winCount) : null,
    average_loss: lossCount > 0 ? roundMetricValue(grossLoss / lossCount) : null,
    average_r_multiple:
      rValues.length > 0 ? roundMetricValue(rValues.reduce((a, b) => a + b, 0) / rValues.length) : null,
    max_drawdown_pct: input.equity.maxDrawdownPct,
    max_drawdown_amount: input.equity.maxDrawdownAmount,
    longest_drawdown_days: input.equity.longestDrawdownDays,
    positive_day_pct:
      points.length > 0 ? roundMetricValue(positiveDays / points.length) : 0,
    return_pct: roundMetricValue(input.equity.endingEquity / input.initialCapital - 1),
    cagr_pct: cagr(
      input.equity.endingEquity,
      input.initialCapital,
      calendarDaysInclusive(input.window),
    ),
    exposure_pct:
      meanEquity > 0 ? roundMetricValue(meanExposure / meanEquity) : null,
    average_holding_minutes:
      tradeCount > 0
        ? roundMetricValue(
            holdingMinutes.reduce((total, minutes) => total + minutes, 0) / tradeCount,
          )
        : 0,
    trading_days: input.tradingDays.length,
  };
}

/**
 * Pool the contiguous base windows (development, validation, holdout) for a run-level
 * summary. Walk-forward, stress and custom windows overlap and never enter the pool.
 */
export function poolRunSummaryWindows(
  windows: readonly BacktestRunSummaryWindow[],
): BacktestRunSummaryPool {
  const included = new Set<string>(BACKTEST_RUN_SUMMARY_WINDOW_TYPES);
  const dates = new Set<string>();
  const trades: BacktestMetricsTrade[] = [];
  let entryAttempts = 0;
  let entryFills = 0;
  let entryUnfilled = 0;

  for (const window of windows) {
    if (!included.has(window.windowType)) continue;
    for (const day of window.tradingDays) {
      if (dates.has(day)) {
        throw new RangeError('base window trading days must not overlap');
      }
      dates.add(day);
    }
    for (const trade of window.trades) trades.push(trade);
    entryAttempts += window.entryAttempts;
    entryFills += window.entryFills;
    entryUnfilled += window.entryUnfilled;
  }

  return {
    tradingDays: [...dates].sort(compareIsoDates),
    trades,
    entryAttempts,
    entryFills,
    entryUnfilled,
  };
}

/** Metrics for the pooled base-window summary written on the run row. */
export function computeRunSummaryMetrics(input: BacktestRunSummaryInput): BacktestMetricValues {
  const equity = buildEquityCurve({
    windowId: 'run-summary',
    initialCapital: input.initialCapital,
    tradingDays: input.pool.tradingDays,
    trades: input.pool.trades.map((trade) => ({
      entryDate: trade.entryAt.slice(0, 10),
      exitDate: trade.exitAt.slice(0, 10),
      netPnl: trade.netPnl,
      entryNotional: trade.entryPrice * trade.quantity,
    })),
  });
  return computeBacktestMetrics({
    initialCapital: input.initialCapital,
    window: input.window,
    tradingDays: input.pool.tradingDays,
    equity,
    trades: input.pool.trades,
    entryAttempts: input.pool.entryAttempts,
    entryFills: input.pool.entryFills,
    entryUnfilled: input.pool.entryUnfilled,
  });
}

function cagr(endingEquity: number, initialCapital: number, calendarDays: number): number | null {
  if (calendarDays <= 0 || endingEquity <= 0 || initialCapital <= 0) return null;
  if (endingEquity === initialCapital) return 0;
  return roundMetricValue((endingEquity / initialCapital) ** (365 / calendarDays) - 1);
}

function countPositiveDays(
  initialCapital: number,
  points: readonly { readonly equity: number }[],
): number {
  let previous = roundCurrency(initialCapital);
  let positive = 0;
  for (const point of points) {
    if (point.equity > previous) positive += 1;
    previous = point.equity;
  }
  return positive;
}

function sum<T>(items: readonly T[], select: (item: T) => number): number {
  let total = 0;
  for (const item of items) total += select(item);
  return total;
}

function validateInput(input: BacktestMetricsInput): void {
  if (!Number.isFinite(input.initialCapital) || input.initialCapital <= 0) {
    throw new RangeError('initialCapital must be a positive finite number');
  }
  if (input.equity.points.length !== input.tradingDays.length) {
    throw new RangeError('equity points must cover every trading day');
  }
  input.equity.points.forEach((point, index) => {
    if (point.curveDate !== input.tradingDays[index]) {
      throw new RangeError('equity point dates must match tradingDays');
    }
  });
  assertCount(input.entryAttempts, 'entryAttempts');
  assertCount(input.entryFills, 'entryFills');
  assertCount(input.entryUnfilled, 'entryUnfilled');

  for (const trade of input.trades) {
    for (const [name, value] of [
      ['netPnl', trade.netPnl],
      ['grossPnl', trade.grossPnl],
      ['costsTotal', trade.costsTotal],
      ['slippageCost', trade.slippageCost],
    ] as const) {
      if (!Number.isFinite(value)) throw new RangeError(`trade ${name} must be finite`);
    }
    if (!(trade.quantity > 0) || !Number.isFinite(trade.quantity)) {
      throw new RangeError('trade quantity must be a positive finite number');
    }
    if (!(trade.entryPrice > 0) || !Number.isFinite(trade.entryPrice)) {
      throw new RangeError('trade entryPrice must be a positive finite number');
    }
    if (trade.stopPrice !== null && !(trade.stopPrice > 0)) {
      throw new RangeError('trade stopPrice must be positive or null');
    }
    if (trade.slippageCost < 0) {
      throw new RangeError('trade slippageCost must not be negative');
    }
    const entryAt = Date.parse(trade.entryAt);
    const exitAt = Date.parse(trade.exitAt);
    if (Number.isNaN(entryAt) || Number.isNaN(exitAt) || exitAt < entryAt) {
      throw new RangeError('trade timestamps must be valid and exitAt must not precede entryAt');
    }
  }
}

function assertCount(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer`);
  }
}
