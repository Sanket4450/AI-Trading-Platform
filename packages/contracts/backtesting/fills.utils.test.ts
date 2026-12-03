import { describe, expect, it } from 'vitest';
import {
  COST_MODEL_NSE_INTRADAY,
  ENTRY_FILL_FIXTURES,
  EXIT_FILL_FIXTURES,
  entryLimitPrice,
  entrySlippageCost,
  exitSlippageCost,
  monitorExitBar,
  monitorExitBars,
  simulateEntryFill,
  simulateExitFill,
  sizeEntry,
  targetPriceForFill,
} from './index.js';

function isTickAligned(price: number, tickSize: number): boolean {
  return Math.abs(price / tickSize - Math.round(price / tickSize)) < 1e-9;
}

describe('entry fill algorithm', () => {
  for (const fixture of ENTRY_FILL_FIXTURES) {
    it('matches the reviewed entry fixture', () => {
      const limitPrice = entryLimitPrice(fixture);
      expect(limitPrice).toBe(fixture.expected.limitPrice);
      const fill = simulateEntryFill(fixture);
      expect(fill.status).toBe(fixture.expected.status);
      expect(fill.reasonCode).toBe(fixture.expected.reasonCode);
      expect(fill.fillPrice).toBe(fixture.expected.fillPrice);
      expect(fill.fillPrice === null || isTickAligned(fill.fillPrice, fixture.tickSize)).toBe(
        true,
      );
      expect(fill.fillPrice === null || fill.fillPrice <= limitPrice).toBe(true);
    });
  }

  it('cancels defensively when the bar range cannot contain the fill', () => {
    const fill = simulateEntryFill({
      decisionClose: 100,
      tickSize: 0.05,
      protectionTicks: 1,
      adverseTicks: 2,
      nextBar: { open: 100.01, high: 100.02, low: 100.01, close: 100.02 },
    });
    expect(fill.status).toBe('cancelled');
    expect(fill.reasonCode).toBe('no_fill_in_bar');
  });
});

describe('exit fill algorithm', () => {
  for (const fixture of EXIT_FILL_FIXTURES) {
    it('matches the reviewed exit fixture', () => {
      const fill = simulateExitFill(fixture);
      expect(fill).not.toBeNull();
      expect(fill?.reason).toBe(fixture.expected.reason);
      expect(fill?.price).toBe(fixture.expected.price);
      expect(isTickAligned(fill?.price ?? 0, fixture.tickSize)).toBe(true);
    });
  }

  it('returns null when the bar does not touch the trigger', () => {
    const stop = simulateExitFill({
      exitType: 'stop',
      stopPrice: 98,
      targetPrice: 103.4,
      tickSize: 0.05,
      adverseTicks: 2,
      bar: { open: 99, high: 100, low: 98.5, close: 99 },
    });
    expect(stop).toBeNull();
    const target = simulateExitFill({
      exitType: 'target',
      stopPrice: 98,
      targetPrice: 103.4,
      tickSize: 0.05,
      adverseTicks: 2,
      bar: { open: 99, high: 103.3, low: 98.5, close: 103 },
    });
    expect(target).toBeNull();
  });

  it('keeps stop-first when one bar touches both levels', () => {
    const bar = { open: 100, high: 104, low: 97, close: 100 };
    const exit = monitorExitBar({
      stopPrice: 98,
      targetPrice: 103.4,
      tickSize: 0.05,
      adverseTicks: 2,
      bar,
    });
    expect(exit).toMatchObject({ reason: 'stop' });
  });

  it('returns null for an empty bar sequence and the first trigger otherwise', () => {
    const input = {
      stopPrice: 98,
      targetPrice: 103.4,
      tickSize: 0.05,
      adverseTicks: 2,
    };
    expect(monitorExitBars({ ...input, bars: [] })).toBeNull();
    const exit = monitorExitBars({
      ...input,
      bars: [
        { open: 99, high: 100, low: 98.5, close: 99 },
        { open: 100, high: 103.5, low: 99, close: 103.2 },
      ],
    });
    expect(exit).toMatchObject({ reason: 'target', price: 103.3 });
  });
});

describe('entry sizing', () => {
  it('sizes by the risk budget when it binds before cash', () => {
    const sized = sizeEntry({
      equity: 100_000,
      riskPerTradePct: 0.005,
      entryCap: 100.15,
      stopPrice: 98,
      costModel: COST_MODEL_NSE_INTRADAY,
    });
    expect(sized.rejection).toBeNull();
    expect(sized.quantity).toBe(232);
    expect(sized.byRisk).toBe(232);
    expect(sized.riskBudget).toBe(500);
    expect(sized.riskPerShareAtCap).toBeCloseTo(2.15, 10);
  });

  it('sizes by cash including the estimated buy cost rate', () => {
    const sized = sizeEntry({
      equity: 2000,
      riskPerTradePct: 0.5,
      entryCap: 1000,
      stopPrice: 999,
      costModel: COST_MODEL_NSE_INTRADAY,
    });
    expect(sized.rejection).toBeNull();
    expect(sized.byRisk).toBe(1000);
    expect(sized.byCash).toBe(1);
    expect(sized.quantity).toBe(1);
    expect(sized.estimatedCostRate).toBeGreaterThan(0);
  });

  it('rejects an invalid stop and an unsizeable order', () => {
    const invalid = sizeEntry({
      equity: 100_000,
      riskPerTradePct: 0.005,
      entryCap: 100,
      stopPrice: 100,
      costModel: COST_MODEL_NSE_INTRADAY,
    });
    expect(invalid.rejection).toBe('invalid_stop');
    expect(invalid.quantity).toBe(0);
    const unsizeable = sizeEntry({
      equity: 50,
      riskPerTradePct: 0.5,
      entryCap: 100,
      stopPrice: 99.9,
      costModel: COST_MODEL_NSE_INTRADAY,
    });
    expect(unsizeable.rejection).toBe('unsizeable');
    expect(unsizeable.quantity).toBe(0);
  });

  it('treats zero equity as unsizeable', () => {
    const sized = sizeEntry({
      equity: 0,
      riskPerTradePct: 0.005,
      entryCap: 100,
      stopPrice: 98,
      costModel: COST_MODEL_NSE_INTRADAY,
    });
    expect(sized.quantity).toBe(0);
    expect(sized.rejection).toBe('unsizeable');
  });
});

describe('target at the actual fill', () => {
  it('follows the fill with the configured R multiple and nearest tick', () => {
    expect(
      targetPriceForFill({
        fillPrice: 100.15,
        stopPrice: 98,
        targetRMultiple: 2,
        tickSize: 0.05,
      }),
    ).toBe(104.45);
  });

  it('rejects a fill at or below the stop', () => {
    expect(() =>
      targetPriceForFill({
        fillPrice: 98,
        stopPrice: 98,
        targetRMultiple: 2,
        tickSize: 0.05,
      }),
    ).toThrow(/greater than stopPrice/);
  });
});

describe('slippage cost', () => {
  it('measures the zero-adverse counterfactual on an entry', () => {
    expect(
      entrySlippageCost({
        ...ENTRY_FILL_FIXTURES[0]!,
        fillPrice: 100.15,
        quantity: 100,
      }),
    ).toBe(10);
    expect(
      entrySlippageCost({
        ...ENTRY_FILL_FIXTURES[2]!,
        fillPrice: 100.1,
        quantity: 100,
      }),
    ).toBe(10);
  });

  it('measures the zero-adverse counterfactual on stop and EOD exits', () => {
    expect(
      exitSlippageCost({
        ...EXIT_FILL_FIXTURES[0]!,
        fillPrice: 97.4,
        quantity: 100,
      }),
    ).toBe(10);
    expect(
      exitSlippageCost({
        ...EXIT_FILL_FIXTURES[5]!,
        fillPrice: 100.9,
        quantity: 100,
      }),
    ).toBe(10);
  });

  it('is zero when the trigger never fired or the fill is not adverse', () => {
    expect(
      exitSlippageCost({
        exitType: 'stop',
        stopPrice: 98,
        targetPrice: 103.4,
        tickSize: 0.05,
        adverseTicks: 2,
        bar: { open: 99, high: 100, low: 98.5, close: 99 },
        fillPrice: 99,
        quantity: 100,
      }),
    ).toBe(0);
  });
});
