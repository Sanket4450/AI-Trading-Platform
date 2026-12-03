export type BacktestMetricUnit = 'count' | 'ratio' | 'currency' | 'days' | 'minutes';
export type BacktestMetricGroup = 'activity' | 'execution' | 'returns' | 'risk';

export type BacktestMetricKey =
  | 'trade_count'
  | 'win_count'
  | 'loss_count'
  | 'win_rate'
  | 'entry_attempts'
  | 'entry_fills'
  | 'entry_unfilled'
  | 'fill_rate'
  | 'slippage_cost'
  | 'gross_pnl'
  | 'total_costs'
  | 'net_pnl'
  | 'net_expectancy'
  | 'profit_factor'
  | 'average_win'
  | 'average_loss'
  | 'average_r_multiple'
  | 'max_drawdown_pct'
  | 'max_drawdown_amount'
  | 'longest_drawdown_days'
  | 'positive_day_pct'
  | 'return_pct'
  | 'cagr_pct'
  | 'exposure_pct'
  | 'average_holding_minutes'
  | 'trading_days';

export interface BacktestMetricDefinition {
  readonly key: BacktestMetricKey;
  readonly unit: BacktestMetricUnit;
  readonly group: BacktestMetricGroup;
  readonly label: string;
  readonly description: string;
}

/** A stored metric row. `value` is null only when the metric is absent by definition. */
export interface BacktestMetricRow {
  readonly windowId: string | null;
  readonly key: BacktestMetricKey;
  readonly value: number | null;
  readonly unit: BacktestMetricUnit;
  readonly group: BacktestMetricGroup;
}

/** Keyed view returned beside the ordered metric rows. */
export type BacktestMetricValues = Partial<Record<BacktestMetricKey, number | null>>;
