import { describe, expect, it } from 'vitest';
import {
  COST_MODEL_NSE_INTRADAY,
  computeCostSet,
  planSuiteWindows,
  simulateEntryFill,
} from './index.js';

describe('@ai-trading/backtesting facade', () => {
  it('exposes the pure Phase 2 engine from the contracts namespace', () => {
    expect(planSuiteWindows()).toHaveLength(11);
    const costs = computeCostSet({
      model: COST_MODEL_NSE_INTRADAY,
      quantity: 100,
      entryPrice: 100,
      exitPrice: 101,
    });
    expect(costs.total).toBe(10.68);
    const fill = simulateEntryFill({
      decisionClose: 100,
      tickSize: 0.05,
      protectionTicks: 1,
      adverseTicks: 2,
      nextBar: { open: 100.05, high: 100.3, low: 100, close: 100.2 },
    });
    expect(fill).toMatchObject({ status: 'filled', fillPrice: 100.15 });
  });
});
