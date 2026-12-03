import type { BacktestEquityPoint } from './backtesting.types.js';
import {
  roundCurrency,
  roundMetricValue,
} from './backtesting.utils.js';
import type { EquityCurveInput, EquityCurveResult } from './equity.types.js';
import { compareIsoDates, isIsoDate } from './windows.utils.js';

/**
 * One flat-at-EOD point per trading day. The peak starts at initial capital, so a
 * first-day loss draws down from capital rather than from the first close.
 */
export function buildEquityCurve(input: EquityCurveInput): EquityCurveResult {
  if (!Number.isFinite(input.initialCapital) || input.initialCapital <= 0) {
    throw new RangeError('initialCapital must be a positive finite number');
  }
  validateTradingDays(input.tradingDays);

  const dayIndex = new Map(input.tradingDays.map((day, index) => [day, index]));
  const netByExitDate = new Map<string, number>();
  const maxNotionalByEntryDate = new Map<string, number>();

  for (const trade of input.trades) {
    if (!Number.isFinite(trade.netPnl)) {
      throw new RangeError('trade netPnl must be finite');
    }
    if (!Number.isFinite(trade.entryNotional) || trade.entryNotional < 0) {
      throw new RangeError('trade entryNotional must be a non-negative finite number');
    }
    if (!dayIndex.has(trade.entryDate) || !dayIndex.has(trade.exitDate)) {
      throw new RangeError('trade dates must belong to the window trading days');
    }
    netByExitDate.set(
      trade.exitDate,
      (netByExitDate.get(trade.exitDate) ?? 0) + trade.netPnl,
    );
    maxNotionalByEntryDate.set(
      trade.entryDate,
      Math.max(maxNotionalByEntryDate.get(trade.entryDate) ?? 0, trade.entryNotional),
    );
  }

  const points: BacktestEquityPoint[] = [];
  let equity = roundCurrency(input.initialCapital);
  let peak = equity;
  let maxDrawdownPct = 0;
  let maxDrawdownAmount = 0;
  let drawdownRun = 0;
  let longestDrawdownDays = 0;

  for (const day of input.tradingDays) {
    equity = roundCurrency(equity + (netByExitDate.get(day) ?? 0));
    if (equity > peak) peak = equity;
    const drawdownAmount = roundCurrency(peak - equity);
    const drawdownPct =
      peak > 0 ? roundMetricValue((peak - equity) / peak) : 0;
    if (drawdownAmount > 0) {
      drawdownRun += 1;
      longestDrawdownDays = Math.max(longestDrawdownDays, drawdownRun);
    } else {
      drawdownRun = 0;
    }
    maxDrawdownPct = Math.max(maxDrawdownPct, drawdownPct);
    maxDrawdownAmount = Math.max(maxDrawdownAmount, drawdownAmount);
    points.push({
      windowId: input.windowId,
      curveDate: day,
      equity,
      cash: equity,
      openPnl: 0,
      drawdownPct,
      exposure: roundCurrency(maxNotionalByEntryDate.get(day) ?? 0),
    });
  }

  return {
    points,
    endingEquity: equity,
    maxDrawdownPct: roundMetricValue(maxDrawdownPct),
    maxDrawdownAmount: roundCurrency(maxDrawdownAmount),
    longestDrawdownDays,
  };
}

function validateTradingDays(tradingDays: readonly string[]): void {
  for (const [index, day] of tradingDays.entries()) {
    if (!isIsoDate(day)) throw new TypeError(`Invalid trading day: ${day}`);
    if (index > 0 && compareIsoDates(tradingDays[index - 1]!, day) >= 0) {
      throw new RangeError('tradingDays must be strictly ascending and unique');
    }
  }
}
