import { BACKTEST_METRIC_DEFINITIONS } from './metrics.constants.js';
import type {
  BacktestMetricDefinition,
  BacktestMetricKey,
  BacktestMetricRow,
  BacktestMetricValues,
} from './metrics.types.js';

const DEFINITIONS_BY_KEY = new Map(
  BACKTEST_METRIC_DEFINITIONS.map((definition) => [definition.key, definition]),
);

export function isBacktestMetricKey(value: string): value is BacktestMetricKey {
  return DEFINITIONS_BY_KEY.has(value as BacktestMetricKey);
}

export function metricDefinition(key: BacktestMetricKey): BacktestMetricDefinition {
  const definition = DEFINITIONS_BY_KEY.get(key);
  if (!definition) throw new Error(`Unknown backtest metric: ${key}`);
  return definition;
}

/** Ordered rows to keyed values, used by the API and the promotion review. */
export function toBacktestMetricValues(
  rows: readonly Pick<BacktestMetricRow, 'key' | 'value'>[],
): BacktestMetricValues {
  const values: BacktestMetricValues = {};
  for (const row of rows) values[row.key] = row.value;
  return values;
}
