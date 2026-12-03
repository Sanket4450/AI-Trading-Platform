import {
  BACKTEST_RUN_MODES,
  BACKTEST_RUN_STATUSES,
  BACKTEST_WINDOW_STATUSES,
  BACKTEST_WINDOW_TYPES,
  TERMINAL_BACKTEST_RUN_STATUSES,
  TERMINAL_BACKTEST_WINDOW_STATUSES,
} from './backtesting.constants.js';
import type {
  BacktestRunMode,
  BacktestRunStatus,
  BacktestWindowStatus,
  BacktestWindowType,
} from './backtesting.types.js';

export function isBacktestRunMode(value: string): value is BacktestRunMode {
  return (BACKTEST_RUN_MODES as readonly string[]).includes(value);
}

export function isBacktestRunStatus(value: string): value is BacktestRunStatus {
  return (BACKTEST_RUN_STATUSES as readonly string[]).includes(value);
}

export function isBacktestWindowType(value: string): value is BacktestWindowType {
  return (BACKTEST_WINDOW_TYPES as readonly string[]).includes(value);
}

export function isBacktestWindowStatus(value: string): value is BacktestWindowStatus {
  return (BACKTEST_WINDOW_STATUSES as readonly string[]).includes(value);
}

export function isTerminalBacktestRunStatus(status: BacktestRunStatus): boolean {
  return (TERMINAL_BACKTEST_RUN_STATUSES as readonly string[]).includes(status);
}

export function isTerminalBacktestWindowStatus(status: BacktestWindowStatus): boolean {
  return (TERMINAL_BACKTEST_WINDOW_STATUSES as readonly string[]).includes(status);
}

/** A run is completable only when every window is completed or skipped. */
export function isCompletableWindowStatus(status: BacktestWindowStatus): boolean {
  return status === 'completed' || status === 'skipped';
}

/** Half-up currency rounding, symmetric for negative values. */
export function roundCurrency(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const rounded = sign * (Math.round(Math.abs(value) * 100 + 1e-7) / 100);
  return Number(rounded.toFixed(2));
}

/** Fixed ten-decimal precision for ratios, minutes and derived metric averages. */
export function roundMetricValue(value: number): number {
  return Number(value.toFixed(10));
}

/** Price math keeps more precision than paise; the tick rules already round fills. */
export function roundPriceValue(value: number): number {
  return Number(value.toFixed(10));
}
