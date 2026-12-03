import type { BacktestMetricDefinition, BacktestMetricKey } from './metrics.types.js';

/**
 * The metric catalog. `backtest_metrics` stores one row per key and window;
 * run-level summary metrics use a null window.
 */
export const BACKTEST_METRIC_DEFINITIONS = [
  {
    key: 'trade_count',
    unit: 'count',
    group: 'activity',
    label: 'Closed trades',
    description: 'Closed round trips.',
  },
  {
    key: 'win_count',
    unit: 'count',
    group: 'activity',
    label: 'Winning trades',
    description: 'Trades with net P&L greater than zero.',
  },
  {
    key: 'loss_count',
    unit: 'count',
    group: 'activity',
    label: 'Losing trades',
    description: 'Trades with net P&L less than zero.',
  },
  {
    key: 'win_rate',
    unit: 'ratio',
    group: 'activity',
    label: 'Win rate',
    description: 'win_count divided by trade_count.',
  },
  {
    key: 'entry_attempts',
    unit: 'count',
    group: 'execution',
    label: 'Entry attempts',
    description: 'Entry intents written.',
  },
  {
    key: 'entry_fills',
    unit: 'count',
    group: 'execution',
    label: 'Entry fills',
    description: 'Entry intents filled.',
  },
  {
    key: 'entry_unfilled',
    unit: 'count',
    group: 'execution',
    label: 'Unfilled entries',
    description: 'Entry intents cancelled or rejected.',
  },
  {
    key: 'fill_rate',
    unit: 'ratio',
    group: 'execution',
    label: 'Fill rate',
    description: 'entry_fills divided by entry_attempts.',
  },
  {
    key: 'slippage_cost',
    unit: 'currency',
    group: 'execution',
    label: 'Slippage cost',
    description: 'Adverse price movement multiplied by quantity.',
  },
  {
    key: 'gross_pnl',
    unit: 'currency',
    group: 'returns',
    label: 'Gross P&L',
    description: 'Sum of (exit minus entry) multiplied by quantity.',
  },
  {
    key: 'total_costs',
    unit: 'currency',
    group: 'returns',
    label: 'Total costs',
    description: 'Sum of entry and exit cost legs.',
  },
  {
    key: 'net_pnl',
    unit: 'currency',
    group: 'returns',
    label: 'Net P&L',
    description: 'gross_pnl minus total_costs.',
  },
  {
    key: 'net_expectancy',
    unit: 'currency',
    group: 'returns',
    label: 'Net expectancy',
    description: 'net_pnl divided by trade_count; 0 when there are no trades.',
  },
  {
    key: 'profit_factor',
    unit: 'ratio',
    group: 'returns',
    label: 'Profit factor',
    description: 'Gross profit divided by absolute gross loss; absent when there is no loss.',
  },
  {
    key: 'average_win',
    unit: 'currency',
    group: 'returns',
    label: 'Average win',
    description: 'Mean net P&L of winning trades.',
  },
  {
    key: 'average_loss',
    unit: 'currency',
    group: 'returns',
    label: 'Average loss',
    description: 'Mean net P&L of losing trades.',
  },
  {
    key: 'average_r_multiple',
    unit: 'ratio',
    group: 'risk',
    label: 'Average R multiple',
    description: 'Mean net_pnl divided by initial price risk.',
  },
  {
    key: 'max_drawdown_pct',
    unit: 'ratio',
    group: 'risk',
    label: 'Max drawdown',
    description: 'Largest peak-to-trough equity decline as a ratio.',
  },
  {
    key: 'max_drawdown_amount',
    unit: 'currency',
    group: 'risk',
    label: 'Max drawdown amount',
    description: 'Largest peak-to-trough equity decline in rupees.',
  },
  {
    key: 'longest_drawdown_days',
    unit: 'days',
    group: 'risk',
    label: 'Longest drawdown',
    description: 'Longest run below a prior equity peak.',
  },
  {
    key: 'positive_day_pct',
    unit: 'ratio',
    group: 'returns',
    label: 'Positive days',
    description: 'Days with net P&L greater than zero divided by trading days.',
  },
  {
    key: 'return_pct',
    unit: 'ratio',
    group: 'returns',
    label: 'Return',
    description: 'ending_equity divided by initial_capital minus 1.',
  },
  {
    key: 'cagr_pct',
    unit: 'ratio',
    group: 'returns',
    label: 'CAGR',
    description: 'Annualised return over the window calendar days.',
  },
  {
    key: 'exposure_pct',
    unit: 'ratio',
    group: 'risk',
    label: 'Exposure',
    description: 'Mean daily exposure divided by mean daily equity.',
  },
  {
    key: 'average_holding_minutes',
    unit: 'minutes',
    group: 'activity',
    label: 'Average holding time',
    description: 'Mean filled entry-to-exit duration in minutes.',
  },
  {
    key: 'trading_days',
    unit: 'count',
    group: 'activity',
    label: 'Trading days',
    description: 'Calendar trading days in the window.',
  },
] as const satisfies readonly BacktestMetricDefinition[];

export const BACKTEST_METRIC_KEYS = BACKTEST_METRIC_DEFINITIONS.map(
  (definition) => definition.key,
) as readonly BacktestMetricKey[];

export const BACKTEST_METRIC_GROUPS = ['activity', 'execution', 'returns', 'risk'] as const;
export const BACKTEST_METRIC_UNITS = ['count', 'ratio', 'currency', 'days', 'minutes'] as const;

/** Run-level summary pools the contiguous base windows, not overlapping stress/walk-forward rows. */
export const BACKTEST_RUN_SUMMARY_WINDOW_TYPES = [
  'development',
  'validation',
  'holdout',
] as const;
