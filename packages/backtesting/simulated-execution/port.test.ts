import { describe, expect, it } from 'vitest';
import type { Bar } from '@ai-trading/contracts/domain';
import {
  COST_MODEL_NSE_INTRADAY,
  SLIPPAGE_MODEL_NSE_INTRADAY,
} from '@ai-trading/contracts/backtesting';
import type { StrategyEntryOrder, StrategyExitOrder } from '@ai-trading/contracts/trading-engine';
import { createSimulatedExecutionPort } from './port.js';

const tick = 0.05;

function bar(prices: { open: number; high: number; low: number; close: number }): Bar {
  return {
    instrument: 'AAA',
    timeframe: '1m',
    timestamp: new Date('2026-01-05T04:05:00.000Z'),
    volume: 1000,
    ...prices,
  };
}

function entryOrder(overrides: Partial<StrategyEntryOrder> = {}): StrategyEntryOrder {
  return {
    instrumentId: 'aaa',
    signalAt: new Date('2026-01-05T04:05:00.000Z'),
    decisionBarStart: new Date('2026-01-05T04:00:00.000Z'),
    decisionBarClose: 100,
    decisionBarLow: 99.5,
    stopPrice: 99.45,
    quantity: 100,
    limitPrice: 100.15,
    tickSize: tick,
    nextBar: bar({ open: 100.05, high: 100.3, low: 100, close: 100.2 }),
    ...overrides,
  };
}

function exitOrder(
  exitType: StrategyExitOrder['exitType'],
  prices: { open: number; high: number; low: number; close: number },
  overrides: Partial<StrategyExitOrder> = {},
): StrategyExitOrder {
  return {
    instrumentId: 'aaa',
    exitType,
    entryAt: new Date('2026-01-05T04:05:00.000Z'),
    entryPrice: 100.15,
    stopPrice: 98,
    targetPrice: 103.4,
    quantity: 100,
    tickSize: tick,
    candleStart: new Date('2026-01-05T04:06:00.000Z'),
    bar: bar(prices),
    ...overrides,
  };
}

function port(adverseMultiplier?: number) {
  return createSimulatedExecutionPort({
    slippageModel: SLIPPAGE_MODEL_NSE_INTRADAY,
    costModel: COST_MODEL_NSE_INTRADAY,
    ...(adverseMultiplier === undefined ? {} : { adverseMultiplier }),
  });
}

describe('simulated execution port', () => {
  it('exposes baseline and stress adverse ticks', () => {
    expect(port().pricing.adverseTicks).toBe(2);
    expect(port(1.5).pricing.adverseTicks).toBe(3);
    expect(port().pricing.estimatedBuyCostRate).toBeGreaterThan(0);

    const stress = port(1.5).enter(entryOrder());
    expect(stress.slippageTicks).toBe(1.5);
    expect(stress.spreadTicks).toBe(1.5);
  });

  it('fills at the protection cap on the next bar', () => {
    const fill = port().enter(entryOrder());
    expect(fill).toMatchObject({
      decision: 'filled',
      fillPrice: 100.15,
      reasonCode: 'filled',
      candleStart: new Date('2026-01-05T04:05:00.000Z'),
      slippageTicks: 1,
      spreadTicks: 1,
    });
  });

  it('cancels a protection breach and a missing next bar', () => {
    const breach = port().enter(
      entryOrder({ nextBar: bar({ open: 100.2, high: 100.4, low: 100.1, close: 100.3 }) }),
    );
    expect(breach).toMatchObject({
      decision: 'cancelled',
      fillPrice: null,
      reasonCode: 'protection_breach',
    });

    const missing = port().enter(entryOrder({ nextBar: null }));
    expect(missing).toMatchObject({
      decision: 'cancelled',
      fillPrice: null,
      reasonCode: 'no_fill_in_bar',
    });
  });

  it('applies adverse ticks to stop and target fills', () => {
    const stop = port().markExit(exitOrder('stop', { open: 97.5, high: 99, low: 97.4, close: 98 }));
    expect(stop?.fillPrice).toBe(97.4);

    const target = port().markExit(
      exitOrder('target', { open: 103.5, high: 103.6, low: 103, close: 103.5 }),
    );
    expect(target?.fillPrice).toBe(103.4);
  });

  it('uses the EOD open and the fallback close', () => {
    const eod = port().eod(exitOrder('eod', { open: 101, high: 101.2, low: 100.5, close: 100.9 }));
    expect(eod?.fillPrice).toBe(100.9);

    const fallback = port().eod(
      exitOrder(
        'eod',
        { open: 101, high: 101.2, low: 100.5, close: 100.95 },
        { eodUseClose: true },
      ),
    );
    expect(fallback?.fillPrice).toBe(100.85);
  });

  it('reports net P&L after the statutory cost model', () => {
    const order = entryOrder();
    const entry = { ...port().enter(order), fillPrice: 100 };
    const exit = {
      ...port().markExit(
        exitOrder('target', { open: 103.5, high: 103.6, low: 103, close: 103.5 }),
      )!,
      fillPrice: 101,
    };
    expect(port().netPnl({ entry, exit })).toBe(89.32);
  });
});
