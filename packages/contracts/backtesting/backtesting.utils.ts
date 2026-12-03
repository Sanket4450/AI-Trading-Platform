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
