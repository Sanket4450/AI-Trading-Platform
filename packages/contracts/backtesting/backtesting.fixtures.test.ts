import { describe, expect, it } from 'vitest';
import {
  COST_MODEL_WORKED_EXAMPLE,
  CORPORATE_ACTION_FIXTURES,
  ENTRY_FILL_FIXTURES,
  EXIT_FILL_FIXTURES,
  NO_TRADE_WINDOW_FIXTURE,
  SLIPPAGE_FIXTURES,
  adverseTicksFor,
} from './index.js';

function isTickAligned(price: number, tickSize: number): boolean {
  return Math.abs(price / tickSize - Math.round(price / tickSize)) < 1e-9;
}

describe('reviewed backtest fixtures', () => {
  it('cost fixture matches the hand-calculated worked example', () => {
    const { expected } = COST_MODEL_WORKED_EXAMPLE;
    expect(expected.entry.total).toBe(4.21);
    expect(expected.exit.total).toBe(6.47);
    expect(expected.total).toBe(10.68);
    expect(COST_MODEL_WORKED_EXAMPLE.grossPnl).toBe(100);
    expect(COST_MODEL_WORKED_EXAMPLE.netPnl).toBe(89.32);
    for (const leg of [expected.entry, expected.exit]) {
      const components =
        leg.brokerage + leg.stt + leg.exchange + leg.sebi + leg.stamp + leg.gst + leg.dp;
      expect(Number(components.toFixed(2))).toBe(leg.total);
    }
  });

  it('slippage fixture stays at two baseline ticks and three stress ticks', () => {
    expect(adverseTicksFor(SLIPPAGE_FIXTURES.model)).toBe(2);
    expect(adverseTicksFor(SLIPPAGE_FIXTURES.model, SLIPPAGE_FIXTURES.stressMultiplier)).toBe(3);
  });

  it('entry fixtures carry whole-tick limits and fills', () => {
    for (const fixture of ENTRY_FILL_FIXTURES) {
      expect(isTickAligned(fixture.expected.limitPrice, fixture.tickSize)).toBe(true);
    }
    for (const fixture of ENTRY_FILL_FIXTURES.filter(
      (entry) => entry.expected.status === 'filled',
    )) {
      const fill = fixture.expected.fillPrice;
      expect(fill).not.toBeNull();
      expect(isTickAligned(fill ?? 0, fixture.tickSize)).toBe(true);
      expect(fill ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(fixture.expected.limitPrice);
    }
    for (const fixture of ENTRY_FILL_FIXTURES.filter(
      (entry) => entry.expected.status === 'cancelled',
    )) {
      expect(fixture.expected.fillPrice).toBeNull();
    }
  });

  it('exit fixtures carry whole-tick prices', () => {
    for (const fixture of EXIT_FILL_FIXTURES) {
      expect(isTickAligned(fixture.expected.price, fixture.tickSize)).toBe(true);
    }
  });

  it('covers each corporate-action treatment', () => {
    const treatments = new Set(CORPORATE_ACTION_FIXTURES.map((fixture) => fixture.expected.treatment));
    expect(treatments).toEqual(new Set(['adjust', 'noop', 'exclude']));
  });

  it('no-trade window expects zero activity and a flat equity curve', () => {
    expect(NO_TRADE_WINDOW_FIXTURE.equity).toEqual([100_000, 100_000, 100_000]);
    expect(NO_TRADE_WINDOW_FIXTURE.expectedMetrics).toMatchObject({
      trade_count: 0,
      net_expectancy: 0,
      max_drawdown_pct: 0,
      return_pct: 0,
      profit_factor: null,
      average_r_multiple: null,
    });
  });
});
