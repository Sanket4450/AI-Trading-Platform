import { describe, expect, it } from 'vitest';
import {
  COST_MODEL_NSE_INTRADAY,
  SLIPPAGE_MODEL_NSE_INTRADAY,
  createSimulatedExecutionPort,
} from '@ai-trading/backtesting';
import { runOrbSession } from '@ai-trading/strategies';
import { istInstant } from '@ai-trading/trading-engine';
import { syntheticSession } from './orb-fixture.js';

const SESSION_DATE = '2026-09-01';
const entryBarAt = istInstant(SESSION_DATE, '09:35');

function simulatedPort() {
  return createSimulatedExecutionPort({
    slippageModel: SLIPPAGE_MODEL_NSE_INTRADAY,
    costModel: COST_MODEL_NSE_INTRADAY,
  });
}

describe('R4 session book with the simulated port', () => {
  it('fills on the next bar and exits at the simulated EOD price', () => {
    const context = syntheticSession();
    const decisionStart = istInstant(SESSION_DATE, '09:30');
    const decisionEnd = istInstant(SESSION_DATE, '09:35');
    const bars = context.bars
      .get('aaa')!
      .map((bar) =>
        bar.timestamp.getTime() >= decisionStart.getTime() &&
        bar.timestamp.getTime() < decisionEnd.getTime()
          ? { ...bar, low: 99.5 }
          : bar,
      );
    const evaluation = runOrbSession(
      { ...context, bars: new Map(context.bars).set('aaa', bars) },
      simulatedPort(),
    );

    expect(evaluation.signals.map((signal) => signal.signalType)).toEqual(['entry', 'eod']);
    expect(evaluation.entryExecutions).toHaveLength(1);
    expect(evaluation.exitExecutions).toHaveLength(1);

    const entry = evaluation.entryExecutions[0]!;
    expect(entry.fill).toMatchObject({
      decision: 'filled',
      fillPrice: 101.1,
      candleStart: entryBarAt,
    });
    expect(entry.order.limitPrice).toBe(101.15);
    expect(entry.order.quantity).toBe(entry.fill.quantity);

    const signal = evaluation.signals[0]!;
    expect(signal.entryPrice).toBe(101.1);
    expect(signal.stopPrice).toBe(99.45);
    expect(signal.targetPrice).toBe(103.6);

    const exit = evaluation.exitExecutions[0]!;
    expect(exit.fill.fillPrice).toBe(99.95);
    expect(exit.order.eodUseClose).toBe(false);
  });

  it('records a protection breach without opening a position', () => {
    const context = syntheticSession();
    const bars = context.bars.get('aaa')!;
    const breach = bars.map((bar) =>
      bar.timestamp.getTime() === entryBarAt.getTime()
        ? { ...bar, open: 102, high: 102.5, low: 101.8, close: 102 }
        : bar,
    );
    const evaluation = runOrbSession(
      { ...context, bars: new Map(context.bars).set('aaa', breach) },
      simulatedPort(),
    );

    expect(evaluation.signals).toEqual([]);
    expect(evaluation.entryExecutions).toHaveLength(1);
    expect(evaluation.entryExecutions[0]?.fill).toMatchObject({
      decision: 'cancelled',
      reasonCode: 'protection_breach',
      fillPrice: null,
    });
    expect(evaluation.exitExecutions).toEqual([]);
    expect(evaluation.results[0]?.status).toBe('no_signal');
    expect(evaluation.results[0]?.reasonCode).toBe('protection_breach');
  });
});
