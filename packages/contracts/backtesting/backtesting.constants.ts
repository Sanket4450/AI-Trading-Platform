import type {
  BacktestOrderIntentReasonCode,
  BacktestOrderIntentSide,
  BacktestOrderIntentStatus,
  BacktestOrderIntentType,
  BacktestRunMode,
  BacktestRunStatus,
  BacktestSingleWindowType,
  BacktestSkipReason,
  BacktestUniverseBasis,
  BacktestWindowStatus,
  BacktestWindowType,
} from './backtesting.types.js';

export const BACKTEST_RUN_MODES = ['single', 'suite'] as const satisfies readonly BacktestRunMode[];
export const BACKTEST_RUN_STATUSES = [
  'queued',
  'running',
  'completed',
  'failed',
  'cancelled',
] as const satisfies readonly BacktestRunStatus[];
export const BACKTEST_WINDOW_TYPES = [
  'development',
  'validation',
  'holdout',
  'walk_forward',
  'stress',
  'custom',
] as const satisfies readonly BacktestWindowType[];
/** A `mode='single'` run creates exactly one of these. */
export const BACKTEST_SINGLE_WINDOW_TYPES = [
  'development',
  'validation',
  'holdout',
  'custom',
] as const satisfies readonly BacktestSingleWindowType[];
export const BACKTEST_WINDOW_STATUSES = [
  'queued',
  'running',
  'completed',
  'failed',
  'skipped',
] as const satisfies readonly BacktestWindowStatus[];

/** Fill colour of one window segment in the backtest window timeline. */
export const BACKTEST_WINDOW_STATUS_SEGMENT_CLASSES: Record<BacktestWindowStatus, string> = {
  queued: 'bg-info/35',
  running: 'bg-info/70',
  completed: 'bg-success/70',
  failed: 'bg-destructive/70',
  skipped: 'bg-muted-foreground/30',
};

/** Solid status dot shown inside a window picker pill. */
export const BACKTEST_WINDOW_STATUS_DOT_CLASSES: Record<BacktestWindowStatus, string> = {
  queued: 'bg-muted-foreground',
  running: 'bg-info',
  completed: 'bg-success',
  failed: 'bg-destructive',
  skipped: 'bg-muted-foreground/60',
};

/** Ring around the window the equity chart is currently showing. */
export const BACKTEST_WINDOW_ACTIVE_SEGMENT_CLASSES =
  'ring-primary z-10 opacity-100 ring-2 ring-inset';

export const TERMINAL_BACKTEST_RUN_STATUSES = [
  'completed',
  'failed',
  'cancelled',
] as const satisfies readonly BacktestRunStatus[];
export const TERMINAL_BACKTEST_WINDOW_STATUSES = [
  'completed',
  'failed',
  'skipped',
] as const satisfies readonly BacktestWindowStatus[];

export const BACKTEST_UNIVERSE_BASIS = 'current_constituents' as const satisfies BacktestUniverseBasis;
export const BACKTEST_TICK_SIZE_BASIS = 'current' as const;

export const BACKTEST_ORDER_INTENT_TYPES = [
  'entry',
  'stop',
  'target',
  'eod',
] as const satisfies readonly BacktestOrderIntentType[];
export const BACKTEST_ORDER_INTENT_SIDES = [
  'buy',
  'sell',
] as const satisfies readonly BacktestOrderIntentSide[];
export const BACKTEST_ORDER_INTENT_STATUSES = [
  'filled',
  'unfilled',
  'cancelled',
  'rejected',
] as const satisfies readonly BacktestOrderIntentStatus[];
export const BACKTEST_ORDER_INTENT_REASON_CODES = [
  'filled',
  'protection_breach',
  'no_fill_in_bar',
  'invalid_stop',
  'unsizeable',
  'missing_exit_bar',
] as const satisfies readonly BacktestOrderIntentReasonCode[];

export const BACKTEST_SKIP_REASONS = [
  'no_trading_days',
  'corporate_action_unadjusted',
  'special_session',
  'coverage_missing',
  'coverage_partial',
  'index_insufficient_coverage',
  'index_data_gap',
  'provider_omission',
  'exit_window_incomplete',
] as const satisfies readonly BacktestSkipReason[];

/** R4 never rests an exit order overnight; only these three close a trade. */
export const BACKTEST_EXIT_REASONS = ['stop', 'target', 'eod'] as const;

/** Backtest operators read the protective exit as SL rather than the shared "Stop" label. */
export const BACKTEST_LABEL_OVERRIDES: Record<string, string> = { stop: 'SL' };

export const BACKTEST_AUDIT_ACTIONS = {
  runCreated: 'backtest.run.created',
  runCancelled: 'backtest.run.cancelled',
  promotionReviewConfirmed: 'backtest.promotion_review.confirmed',
} as const;
