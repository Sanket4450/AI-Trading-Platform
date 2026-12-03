import { describe, expect, it } from 'vitest';
import {
  COST_MODEL_NSE_INTRADAY,
  COST_MODEL_WORKED_EXAMPLE,
  computeCostLeg,
  computeCostSet,
  costModelLabel,
  estimatedBuyCostRate,
  isCostModelPayload,
} from './index.js';

describe('NSE cash-intraday cost model', () => {
  it('matches the hand-calculated worked example', () => {
    const set = computeCostSet({
      model: COST_MODEL_WORKED_EXAMPLE.model,
      quantity: 100,
      entryPrice: 100,
      exitPrice: 101,
    });
    expect(set.entry).toEqual(COST_MODEL_WORKED_EXAMPLE.expected.entry);
    expect(set.exit).toEqual(COST_MODEL_WORKED_EXAMPLE.expected.exit);
    expect(set.total).toBe(10.68);
    expect(COST_MODEL_WORKED_EXAMPLE.grossPnl).toBe(100);
    expect(COST_MODEL_WORKED_EXAMPLE.netPnl).toBe(89.32);
  });

  it('caps brokerage at twenty rupees per order', () => {
    const leg = computeCostLeg({
      side: 'buy',
      quantity: 1000,
      price: 1000,
      model: COST_MODEL_NSE_INTRADAY,
    });
    expect(leg.brokerage).toBe(20);
  });

  it('splits statutory charges by side', () => {
    const buy = computeCostLeg({
      side: 'buy',
      quantity: 100,
      price: 100,
      model: COST_MODEL_NSE_INTRADAY,
    });
    const sell = computeCostLeg({
      side: 'sell',
      quantity: 100,
      price: 101,
      model: COST_MODEL_NSE_INTRADAY,
    });
    expect(buy.stt).toBe(0);
    expect(buy.stamp).toBe(0.3);
    expect(buy.dp).toBe(0);
    expect(sell.stt).toBe(2.53);
    expect(sell.stamp).toBe(0);
    expect(sell.dp).toBe(0);
  });

  it('rounds every component half-up to paise before GST', () => {
    const sell = computeCostLeg({
      side: 'sell',
      quantity: 100,
      price: 101,
      model: COST_MODEL_NSE_INTRADAY,
    });
    expect(sell.brokerage).toBe(3.03);
    expect(sell.stt).toBe(2.53);
    expect(sell.exchange).toBe(0.3);
    expect(sell.sebi).toBe(0.01);
    expect(sell.gst).toBe(0.6);
    expect(sell.total).toBe(6.47);
  });

  it('estimates the buy rate without the brokerage cap', () => {
    expect(estimatedBuyCostRate(COST_MODEL_NSE_INTRADAY)).toBeCloseTo(0.000420226, 12);
  });

  it('rejects zero quantity and non-positive prices', () => {
    expect(() =>
      computeCostLeg({
        side: 'buy',
        quantity: 0,
        price: 100,
        model: COST_MODEL_NSE_INTRADAY,
      }),
    ).toThrow(/quantity/);
    expect(() =>
      computeCostLeg({
        side: 'sell',
        quantity: 1,
        price: 0,
        model: COST_MODEL_NSE_INTRADAY,
      }),
    ).toThrow(/price/);
  });

  it('keeps the label and payload guard stable', () => {
    expect(costModelLabel(COST_MODEL_NSE_INTRADAY)).toBe('nse-cash-intraday@1');
    expect(isCostModelPayload(COST_MODEL_NSE_INTRADAY)).toBe(true);
    expect(isCostModelPayload({ model: 'nse-cash-intraday' })).toBe(false);
  });
});
