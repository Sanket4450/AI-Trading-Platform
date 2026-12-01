/** Status values, reason codes and signal types shared by the evaluator, worker and API. */
export const EVALUATION_RUN_STATUSES = [
  'queued',
  'running',
  'completed',
  'failed',
  'cancelled',
] as const;

export const EVALUATION_RESULT_STATUSES = ['signal', 'no_signal', 'skipped'] as const;

export const STRATEGY_RUNTIME_STATUSES = [
  'registered',
  'unregistered',
  'invalid_code_ref',
  'implementation_missing',
  'schema_mismatch',
] as const;

export const EVALUATION_REASON_CODES = [
  'no_breakout',
  'below_vwap',
  'market_filter',
  'volume_filter',
  'already_traded',
  'position_open',
  'daily_limit',
  'unsizeable',
  'invalid_stop',
  'invalid_tick',
  'vwap_unavailable',
  'volume_history_insufficient',
  'volume_history_zero',
  'opening_range_incomplete',
  'warmup',
  'decision_bar_incomplete',
  'exit_window_incomplete',
  'coverage_missing',
  'coverage_partial',
  'index_missing',
  'index_insufficient_coverage',
  'index_data_gap',
  'special_session',
  'corporate_action',
  'session_missing',
] as const;

export const RESEARCH_SIGNAL_TYPES = ['entry', 'stop', 'target', 'eod'] as const;
