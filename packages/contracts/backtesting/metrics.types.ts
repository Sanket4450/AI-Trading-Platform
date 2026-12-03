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

/** One closed round trip handed to the metric calculator. */
export interface BacktestMetricsTrade {
  readonly netPnl: number;
  readonly grossPnl: number;
  readonly costsTotal: number;
  readonly quantity: number;
  readonly entryPrice: number;
  readonly stopPrice: number | null;
  readonly entryAt: string;
  readonly exitAt: string;
  readonly slippageCost: number;
}

/** Structural subset of the persisted equity curve that metrics read. */
export interface BacktestMetricsEquityPoint {
  readonly curveDate: string;
  readonly equity: number;
  readonly exposure: number;
}

export interface BacktestMetricsEquitySummary {
  readonly points: readonly BacktestMetricsEquityPoint[];
  readonly endingEquity: number;
  readonly maxDrawdownPct: number;
  readonly maxDrawdownAmount: number;
  readonly longestDrawdownDays: number;
}

export interface BacktestMetricsInput {
  readonly initialCapital: number;
  readonly window: { readonly fromDate: string; readonly toDate: string };
  readonly tradingDays: readonly string[];
  readonly equity: BacktestMetricsEquitySummary;
  readonly trades: readonly BacktestMetricsTrade[];
  readonly entryAttempts: number;
  readonly entryFills: number;
  readonly entryUnfilled: number;
}

export type BacktestSummaryWindowType =
  | 'development'
  | 'validation'
  | 'holdout'
  | 'walk_forward'
  | 'stress'
  | 'custom';

/** Per-window input to the run-level summary. Only the base windows are pooled. */
export interface BacktestRunSummaryWindow {
  readonly windowType: BacktestSummaryWindowType;
  readonly tradingDays: readonly string[];
  readonly trades: readonly BacktestMetricsTrade[];
  readonly entryAttempts: number;
  readonly entryFills: number;
  readonly entryUnfilled: number;
}

export interface BacktestRunSummaryPool {
  readonly tradingDays: readonly string[];
  readonly trades: readonly BacktestMetricsTrade[];
  readonly entryAttempts: number;
  readonly entryFills: number;
  readonly entryUnfilled: number;
}

export interface BacktestRunSummaryInput {
  readonly initialCapital: number;
  readonly window: { readonly fromDate: string; readonly toDate: string };
  readonly pool: BacktestRunSummaryPool;
}
