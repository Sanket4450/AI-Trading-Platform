import type { BacktestSuitePreset } from './windows.types.js';

export const BACKTEST_SUITE_VERSION = 'r4-2026-12';

export const BACKTEST_SUITE_WINDOWS = [
  { type: 'development', fromDate: '2022-01-01', toDate: '2024-12-31' },
  { type: 'validation', fromDate: '2025-01-01', toDate: '2025-12-31' },
  { type: 'holdout', fromDate: '2026-01-01', toDate: '2026-09-30' },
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

/** The fixed suite preset. It is a contract constant, not an editable setting. */
export const BACKTEST_SUITE_PRESET = {
  version: BACKTEST_SUITE_VERSION,
  baseWindows: BACKTEST_SUITE_WINDOWS,
  walkForward: BACKTEST_WALK_FORWARD,
  stress: BACKTEST_STRESS,
} as const satisfies BacktestSuitePreset;

/** Operational caps, not business rules. */
export const BACKTEST_MAX_DAYS = 1300;
export const BACKTEST_MAX_INSTRUMENTS = 200;
