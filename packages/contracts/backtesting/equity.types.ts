import type { BacktestEquityPoint } from './backtesting.types.js';

/** One closed trade mapped onto the equity path by its entry and exit dates. */
export interface EquityTradePnl {
  readonly entryDate: string;
  readonly exitDate: string;
  readonly netPnl: number;
  readonly entryNotional: number;
}

export interface EquityCurveInput {
  readonly windowId: string;
  readonly initialCapital: number;
  readonly tradingDays: readonly string[];
  readonly trades: readonly EquityTradePnl[];
}

export interface EquityCurveResult {
  readonly points: readonly BacktestEquityPoint[];
  readonly endingEquity: number;
  readonly maxDrawdownPct: number;
  readonly maxDrawdownAmount: number;
  readonly longestDrawdownDays: number;
}
