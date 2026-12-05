import type {
  BacktestDateRange,
  BacktestSingleWindowType,
  BacktestWindowType,
} from './backtesting.types.js';

export type BacktestSuiteBaseWindowType = Exclude<
  BacktestWindowType,
  'walk_forward' | 'stress' | 'custom'
>;

export interface BacktestSuiteBaseWindow extends BacktestDateRange {
  readonly type: BacktestSuiteBaseWindowType;
}

export interface BacktestWalkForwardPreset extends BacktestDateRange {
  readonly windowMonths: number;
  readonly stepMonths: number;
}

export interface BacktestStressPreset {
  readonly baseWindow: BacktestSuiteBaseWindowType;
  readonly slippageMultiplier: number;
}

export interface BacktestSuitePreset {
  readonly version: string;
  readonly baseWindows: readonly BacktestSuiteBaseWindow[];
  readonly walkForward: BacktestWalkForwardPreset;
  readonly stress: BacktestStressPreset;
}

/** One planned `backtest_windows` row before it is persisted. */
export interface BacktestWindowPlan extends BacktestDateRange {
  readonly index: number;
  readonly type: BacktestWindowType;
  readonly slippageMultiplier: number;
}

export interface BacktestSingleWindowInput extends BacktestDateRange {
  readonly windowType: BacktestSingleWindowType;
}

export interface BacktestWindowValidationOptions {
  readonly maxDays?: number;
  readonly notAfter?: string;
}

export interface BacktestSingleWindowValidationOptions extends BacktestWindowValidationOptions {
  readonly preset?: BacktestSuitePreset;
}

/** A window positioned as a percentage of the shared date span for the window timeline. */
export interface BacktestWindowTimelinePlacement {
  readonly id: string;
  readonly leftPct: number;
  readonly widthPct: number;
}

export interface BacktestWindowTimelineSpan {
  readonly fromDate: string;
  readonly toDate: string;
  readonly placements: readonly BacktestWindowTimelinePlacement[];
}
