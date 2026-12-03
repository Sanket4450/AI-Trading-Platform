import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type {
  StrategyEntryFill,
  StrategyEntryOrder,
  StrategyExecutionFillSet,
  StrategyExecutionPort,
  StrategyExitFill,
  StrategyExitOrder,
} from '@ai-trading/contracts/trading-engine';
import { evaluateOrbSession, runOrbSession, R3_DEFAULT_EXECUTION_PORT } from '../index.js';
import { breakoutPlan, buildContext, TEST_DATE } from '../test/orb-fixtures.js';

function hash(evaluation: { signals: unknown; results: unknown }): string {
  return createHash('sha256')
    .update(JSON.stringify({ signals: evaluation.signals, results: evaluation.results }))
    .digest('hex')
    .slice(0, 16);
}

/**
 * Frozen before the session-book extraction. These hashes cover the complete R3
 * signal and result payloads, so any behavioural drift fails the regression.
 */
const R3_GOLDEN: Array<[string, () => unknown, string]> = [
  [
    'target',
    () =>
      evaluateOrbSession(
        buildContext({
          plans: [
            breakoutPlan({
              id: 'aaa',
              symbol: 'AAA',
              overrides: {
                '09:35': { open: 101.1, high: 102, low: 101, close: 101.5, volume: 1000 },
              },
            }),
          ],
        }),
      ),
    '2e9127724adb3f9d',
  ],
  [
    'no-breakout',
    () =>
      evaluateOrbSession(
        buildContext({ plans: [breakoutPlan({ id: 'aaa', symbol: 'AAA', decisions: {} })] }),
      ),
    'fd8865af8cea709b',
  ],
  [
    'market-down',
    () =>
      evaluateOrbSession(
        buildContext({ plans: [breakoutPlan({ id: 'aaa', symbol: 'AAA' })], indexTrend: 'down' }),
      ),
    '364ef3ea40dfe015',
  ],
  [
    'volume-filter',
    () =>
      evaluateOrbSession(
        buildContext({
          plans: [
            breakoutPlan({
              id: 'aaa',
              symbol: 'AAA',
              decisions: { '09:30': { close: 101, high: 101.05, low: 100.95, volume: 1000 } },
            }),
          ],
        }),
      ),
    'eb6c598d25deb570',
  ],
  [
    'stop-both',
    () =>
      evaluateOrbSession(
        buildContext({
          plans: [
            breakoutPlan({
              id: 'aaa',
              symbol: 'AAA',
              overrides: { '09:35': { open: 101, high: 103, low: 99, close: 100, volume: 1000 } },
            }),
          ],
        }),
      ),
    'c0801122f4ae971b',
  ],
  [
    'eod',
    () =>
      evaluateOrbSession(
        buildContext({
          plans: [
            breakoutPlan({
              id: 'aaa',
              symbol: 'AAA',
              decisions: { '09:30': { close: 101, high: 101.05, low: 99, volume: 5000 } },
            }),
          ],
        }),
      ),
    '71890837ebe3cb67',
  ],
  [
    'position-open',
    () =>
      evaluateOrbSession(
        buildContext({
          plans: [
            breakoutPlan({
              id: 'aaa',
              symbol: 'AAA',
              decisions: { '09:30': { close: 101, high: 101.05, low: 100.95, volume: 6000 } },
            }),
            breakoutPlan({
              id: 'bbb',
              symbol: 'BBB',
              decisions: { '09:30': { close: 101, high: 101.05, low: 100.95, volume: 5000 } },
            }),
          ],
        }),
      ),
    '09f85fd161e58d07',
  ],
  [
    'second-entry',
    () =>
      evaluateOrbSession(
        buildContext({
          plans: [
            breakoutPlan({
              id: 'aaa',
              symbol: 'AAA',
              overrides: {
                '09:35': { open: 101.1, high: 102, low: 101, close: 101.5, volume: 1000 },
              },
            }),
            breakoutPlan({
              id: 'bbb',
              symbol: 'BBB',
              decisions: { '09:40': { close: 101, high: 101.05, low: 100.95, volume: 5000 } },
            }),
          ],
        }),
      ),
    '1caade621f8fa4c5',
  ],
  [
    'unsizeable',
    () =>
      evaluateOrbSession(
        buildContext({ plans: [breakoutPlan({ id: 'aaa', symbol: 'AAA' })], initialCapital: 100 }),
      ),
    'add47c645e65edee',
  ],
  [
    'invalid-tick',
    () =>
      evaluateOrbSession(
        buildContext({ plans: [breakoutPlan({ id: 'aaa', symbol: 'AAA', tickSize: 0 })] }),
      ),
    '249174fa931544bd',
  ],
  [
    'special-session',
    () => {
      const context = buildContext({ plans: [breakoutPlan({ id: 'aaa', symbol: 'AAA' })] });
      return evaluateOrbSession({
        ...context,
        session: {
          ...context.session,
          open: new Date(`${TEST_DATE}T03:20:00.000Z`),
          close: new Date(`${TEST_DATE}T04:30:00.000Z`),
        },
      });
    },
    '68e90141ca31e472',
  ],
  [
    'missing-opening-bar',
    () => {
      const context = buildContext({ plans: [breakoutPlan({ id: 'aaa', symbol: 'AAA' })] });
      const bars = new Map(context.bars);
      bars.set(
        'aaa',
        (context.bars.get('aaa') ?? []).filter(
          (bar) => bar.timestamp.toISOString() !== `${TEST_DATE}T03:46:00.000Z`,
        ),
      );
      return evaluateOrbSession({ ...context, bars });
    },
    'd16e74e4e2ba4bd5',
  ],
  [
    'no-index',
    () =>
      evaluateOrbSession(
        buildContext({ plans: [breakoutPlan({ id: 'aaa', symbol: 'AAA' })], withIndex: false }),
      ),
    '518dfe44036d952d',
  ],
  [
    'exit-unverifiable',
    () => {
      const context = buildContext({ plans: [breakoutPlan({ id: 'aaa', symbol: 'AAA' })] });
      return evaluateOrbSession({ ...context, unverifiableExitInstruments: ['aaa'] });
    },
    '69b3208e4615b48f',
  ],
  [
    '14-10-accepted',
    () =>
      evaluateOrbSession(
        buildContext({
          plans: [
            breakoutPlan({
              id: 'aaa',
              symbol: 'AAA',
              decisions: { '14:10': { close: 101, high: 101.05, low: 100.95, volume: 5000 } },
            }),
          ],
        }),
      ),
    '30d314b442b4e579',
  ],
  [
    '14-15-rejected',
    () =>
      evaluateOrbSession(
        buildContext({
          plans: [
            breakoutPlan({
              id: 'aaa',
              symbol: 'AAA',
              decisions: { '14:15': { close: 101, high: 101.05, low: 100.95, volume: 5000 } },
            }),
          ],
        }),
      ),
    'fd8865af8cea709b',
  ],
];

describe('ORB session book R3 regression', () => {
  it('keeps the reference port free of adverse pricing and accounting', () => {
    expect(R3_DEFAULT_EXECUTION_PORT.pricing).toEqual({
      adverseTicks: 0,
      estimatedBuyCostRate: 0,
    });
  });

  for (const [name, run, expected] of R3_GOLDEN) {
    it(`keeps the ${name} payload byte-identical`, () => {
      expect(hash(run() as { signals: unknown; results: unknown })).toBe(expected);
    });
  }
});

function fakePort(
  behaviour: {
    cancelEntry?: boolean;
    netPnl?: number;
    exitPrice?: number;
  } = {},
): StrategyExecutionPort {
  return {
    pricing: { adverseTicks: 0, estimatedBuyCostRate: 0 },
    enter(order: StrategyEntryOrder): StrategyEntryFill {
      return {
        decision: behaviour.cancelEntry ? 'cancelled' : 'filled',
        instrumentId: order.instrumentId,
        signalAt: order.signalAt,
        candleStart: order.signalAt,
        quantity: order.quantity,
        limitPrice: order.limitPrice,
        fillPrice: behaviour.cancelEntry ? null : order.limitPrice,
        reasonCode: behaviour.cancelEntry ? 'protection_breach' : 'filled',
        slippageTicks: 0,
        spreadTicks: 0,
        stopPrice: order.stopPrice,
        targetPrice: null,
      };
    },
    markExit(order: StrategyExitOrder): StrategyExitFill | null {
      return {
        instrumentId: order.instrumentId,
        exitType: order.exitType,
        candleStart: order.candleStart,
        quantity: order.quantity,
        fillPrice: behaviour.exitPrice ?? order.targetPrice,
        reasonCode: 'filled',
        slippageTicks: 0,
        spreadTicks: 0,
      };
    },
    eod(order: StrategyExitOrder): StrategyExitFill | null {
      return {
        instrumentId: order.instrumentId,
        exitType: 'eod',
        candleStart: order.candleStart,
        quantity: order.quantity,
        fillPrice: order.bar.open,
        reasonCode: 'filled',
        slippageTicks: 0,
        spreadTicks: 0,
      };
    },
    netPnl(_fills: StrategyExecutionFillSet): number | null {
      return behaviour.netPnl ?? null;
    },
  };
}

describe('ORB session book execution feedback', () => {
  it('records a cancelled entry, opens no position, and never retries the stock', () => {
    const plan = breakoutPlan({
      id: 'aaa',
      symbol: 'AAA',
      decisions: {
        '09:30': { close: 101, high: 101.05, low: 100.95, volume: 5000 },
        '09:40': { close: 101, high: 101.05, low: 100.95, volume: 5000 },
      },
    });
    const evaluation = runOrbSession(
      buildContext({ plans: [plan] }),
      fakePort({ cancelEntry: true }),
    );

    expect(evaluation.signals).toEqual([]);
    expect(evaluation.entryExecutions).toHaveLength(1);
    expect(evaluation.entryExecutions[0]?.fill).toMatchObject({
      decision: 'cancelled',
      reasonCode: 'protection_breach',
      fillPrice: null,
    });
    expect(evaluation.results[0]?.status).toBe('no_signal');
    expect(evaluation.results[0]?.reasonCode).toBe('protection_breach');
    expect(evaluation.exitExecutions).toEqual([]);
  });

  it('monitors exits from the minute after the fill bar', () => {
    const plan = breakoutPlan({
      id: 'aaa',
      symbol: 'AAA',
      decisions: { '09:30': { close: 101, high: 101.05, low: 100.95, volume: 5000 } },
      overrides: {
        '09:35': { high: 103 },
        '09:36': { open: 101.2, high: 103, low: 101.2, close: 101.5 },
      },
    });
    const evaluation = runOrbSession(buildContext({ plans: [plan] }), fakePort());

    const exit = evaluation.exitExecutions[0];
    expect(exit?.order.candleStart.toISOString()).toBe(
      new Date(`${TEST_DATE}T04:06:00.000Z`).toISOString(),
    );
    expect(evaluation.signals.map((signal) => signal.signalType)).toEqual(['entry', 'target']);
  });

  it('sizes a later same-day entry from the updated closed-trade equity', () => {
    const plans = [
      breakoutPlan({
        id: 'aaa',
        symbol: 'AAA',
        decisions: { '09:30': { close: 101, high: 101.05, low: 100.95, volume: 6000 } },
        overrides: {
          '09:35': { high: 102 },
          '09:36': { open: 101.2, high: 103, low: 101.2, close: 101.5 },
        },
      }),
      breakoutPlan({
        id: 'bbb',
        symbol: 'BBB',
        decisions: { '09:40': { close: 101, high: 101.05, low: 100.95, volume: 5000 } },
      }),
    ];
    const evaluation = runOrbSession(buildContext({ plans }), fakePort({ netPnl: -1000 }));
    const second = evaluation.entryExecutions.find(
      (execution) => execution.order.instrumentId === 'bbb',
    );

    expect(second?.fill.fillPrice).not.toBeNull();
    expect(second?.fill.quantity).toBe(9886);
    expect(second?.order.quantity).toBe(9886);
    const bbb = evaluation.signals.find((signal) => signal.instrumentId === 'bbb');
    expect(bbb?.evidence.sizing?.equity).toBe(999000);
  });
});
