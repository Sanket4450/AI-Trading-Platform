import { describe, expect, it } from 'vitest';
import {
  NO_TRADE_WINDOW_FIXTURE,
  backtestMetricRows,
  buildEquityCurve,
  computeBacktestMetrics,
  computeRunSummaryMetrics,
  poolRunSummaryWindows,
  toBacktestMetricValues,
  type BacktestMetricsTrade,
  type BacktestMetricsInput,
} from './index.js';

function trade(overrides: Partial<BacktestMetricsTrade> = {}): BacktestMetricsTrade {
  return {
    netPnl: 100,
    grossPnl: 110,
    costsTotal: 10,
    quantity: 100,
    entryPrice: 100,
    stopPrice: 98,
    entryAt: '2026-01-01T03:45:00.000Z',
    exitAt: '2026-01-01T04:15:00.000Z',
    slippageCost: 10,
    ...overrides,
  };
}

function input(
  overrides: Partial<BacktestMetricsInput> & {
    tradingDays: readonly string[];
    trades: readonly BacktestMetricsTrade[];
  },
): BacktestMetricsInput {
  const initialCapital = overrides.initialCapital ?? 100_000;
  const equity = buildEquityCurve({
    windowId: 'w1',
    initialCapital,
    tradingDays: overrides.tradingDays,
    trades: overrides.trades.map((item) => ({
      entryDate: item.entryAt.slice(0, 10),
      exitDate: item.exitAt.slice(0, 10),
      netPnl: item.netPnl,
      entryNotional: item.entryPrice * item.quantity,
    })),
  });
  return {
    ...overrides,
    initialCapital,
    window: overrides.window ?? {
      fromDate: overrides.tradingDays[0]!,
      toDate: overrides.tradingDays.at(-1)!,
    },
    tradingDays: overrides.tradingDays,
    equity,
    trades: overrides.trades,
    entryAttempts: overrides.entryAttempts ?? 0,
    entryFills: overrides.entryFills ?? 0,
    entryUnfilled: overrides.entryUnfilled ?? 0,
  };
}

describe('backtest metrics', () => {
  it('matches the reviewed no-trade window fixture', () => {
    const metrics = computeBacktestMetrics(
      input({
        initialCapital: NO_TRADE_WINDOW_FIXTURE.initialCapital,
        tradingDays: ['2026-01-01', '2026-01-02', '2026-01-05'],
        trades: [],
      }),
    );
    expect(metrics).toMatchObject(NO_TRADE_WINDOW_FIXTURE.expectedMetrics);
    expect(metrics).toMatchObject({
      entry_attempts: 0,
      entry_fills: 0,
      entry_unfilled: 0,
      fill_rate: 0,
      slippage_cost: 0,
      gross_pnl: 0,
      total_costs: 0,
      net_pnl: 0,
      average_win: null,
      average_loss: null,
      positive_day_pct: 0,
      exposure_pct: 0,
      average_holding_minutes: 0,
    });
  });

  it('leaves profit factor absent when every trade wins', () => {
    const metrics = computeBacktestMetrics(
      input({
        tradingDays: ['2026-01-01'],
        trades: [trade(), trade({ netPnl: 50, grossPnl: 60, costsTotal: 10 })],
      }),
    );
    expect(metrics.win_count).toBe(2);
    expect(metrics.loss_count).toBe(0);
    expect(metrics.win_rate).toBe(1);
    expect(metrics.profit_factor).toBeNull();
    expect(metrics.average_win).toBe(75);
    expect(metrics.average_loss).toBeNull();
    expect(metrics.net_expectancy).toBe(75);
    expect(metrics.average_r_multiple).toBe(0.375);
  });

  it('computes profit factor from net winners and losers', () => {
    const metrics = computeBacktestMetrics(
      input({
        tradingDays: ['2026-01-01'],
        trades: [trade(), trade({ netPnl: -40, grossPnl: -30 })],
      }),
    );
    expect(metrics.trade_count).toBe(2);
    expect(metrics.win_count).toBe(1);
    expect(metrics.loss_count).toBe(1);
    expect(metrics.win_rate).toBe(0.5);
    expect(metrics.profit_factor).toBe(2.5);
    expect(metrics.average_win).toBe(100);
    expect(metrics.average_loss).toBe(-40);
    expect(metrics.net_pnl).toBe(60);
    expect(metrics.net_expectancy).toBe(30);
    expect(metrics.slippage_cost).toBe(20);
  });

  it('treats a breakeven trade as neither a win nor a loss', () => {
    const metrics = computeBacktestMetrics(
      input({
        tradingDays: ['2026-01-01'],
        trades: [trade({ netPnl: 0, grossPnl: 10, costsTotal: 10 })],
      }),
    );
    expect(metrics.win_count).toBe(0);
    expect(metrics.loss_count).toBe(0);
    expect(metrics.win_rate).toBe(0);
    expect(metrics.profit_factor).toBeNull();
    expect(metrics.average_r_multiple).toBe(0);
  });

  it('computes CAGR over the window calendar days', () => {
    const metrics = computeBacktestMetrics(
      input({
        initialCapital: 100_000,
        tradingDays: ['2025-01-01', '2025-12-31'],
        trades: [
          trade({
            netPnl: 10_000,
            grossPnl: 10_010,
            costsTotal: 10,
            entryAt: '2025-12-31T03:45:00.000Z',
            exitAt: '2025-12-31T04:15:00.000Z',
          }),
        ],
      }),
    );
    expect(metrics.return_pct).toBe(0.1);
    expect(metrics.cagr_pct).toBe(0.1);
    expect(metrics.positive_day_pct).toBe(0.5);
  });

  it('reports drawdown from the equity path', () => {
    const metrics = computeBacktestMetrics(
      input({
        tradingDays: ['2026-01-01', '2026-01-02', '2026-01-05'],
        trades: [
          trade({
            netPnl: -1000,
            grossPnl: -990,
            entryAt: '2026-01-01T03:45:00.000Z',
            exitAt: '2026-01-01T04:15:00.000Z',
          }),
          trade({
            netPnl: 500,
            grossPnl: 510,
            entryAt: '2026-01-02T03:45:00.000Z',
            exitAt: '2026-01-02T04:15:00.000Z',
          }),
          trade({
            netPnl: -200,
            grossPnl: -190,
            entryAt: '2026-01-05T03:45:00.000Z',
            exitAt: '2026-01-05T04:15:00.000Z',
          }),
        ],
      }),
    );
    expect(metrics.max_drawdown_amount).toBe(1000);
    expect(metrics.max_drawdown_pct).toBe(0.01);
    expect(metrics.longest_drawdown_days).toBe(3);
    expect(metrics.net_pnl).toBe(-700);
  });

  it('computes fill rate, holding time and average R', () => {
    const metrics = computeBacktestMetrics(
      input({
        tradingDays: ['2026-01-01'],
        trades: [
          trade({
            netPnl: 200,
            grossPnl: 210,
            quantity: 100,
            entryPrice: 100,
            stopPrice: 98,
            entryAt: '2026-01-01T03:45:00.000Z',
            exitAt: '2026-01-01T04:15:00.000Z',
          }),
          trade({
            netPnl: -100,
            grossPnl: -90,
            quantity: 50,
            entryPrice: 100,
            stopPrice: 98,
            entryAt: '2026-01-01T03:45:00.000Z',
            exitAt: '2026-01-01T05:15:00.000Z',
          }),
        ],
        entryAttempts: 4,
        entryFills: 3,
        entryUnfilled: 1,
      }),
    );
    expect(metrics.fill_rate).toBe(0.75);
    expect(metrics.entry_unfilled).toBe(1);
    expect(metrics.average_holding_minutes).toBe(60);
    expect(metrics.average_r_multiple).toBe(0);
  });

  it('omits average R when no trade carries a usable stop', () => {
    const metrics = computeBacktestMetrics(
      input({
        tradingDays: ['2026-01-01'],
        trades: [trade({ stopPrice: null })],
      }),
    );
    expect(metrics.average_r_multiple).toBeNull();
  });

  it('rejects inconsistent equity coverage and invalid trades', () => {
    const base = input({ tradingDays: ['2026-01-01'], trades: [trade()] });
    expect(() =>
      computeBacktestMetrics({
        ...base,
        tradingDays: ['2026-01-01', '2026-01-02'],
      }),
    ).toThrow(/every trading day/);
    expect(() =>
      computeBacktestMetrics({
        ...base,
        entryAttempts: -1,
      }),
    ).toThrow(/entryAttempts/);
    expect(() =>
      computeBacktestMetrics({
        ...base,
        trades: [trade({ exitAt: '2026-01-01T03:00:00.000Z' })],
      }),
    ).toThrow(/timestamps/);
  });

  it('is deterministic for the same input', () => {
    const computed = input({ tradingDays: ['2026-01-01'], trades: [trade()] });
    expect(computeBacktestMetrics(computed)).toEqual(computeBacktestMetrics(computed));
  });
});

describe('metric rows and run summary pooling', () => {
  it('maps keyed values to ordered rows and skips absent values', () => {
    const rows = backtestMetricRows(
      { trade_count: 2, net_pnl: 10, profit_factor: null },
      null,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ key: 'trade_count', unit: 'count', group: 'activity' });
    expect(rows[1]).toMatchObject({ key: 'net_pnl', unit: 'currency', group: 'returns' });
    expect(toBacktestMetricValues(rows)).toEqual({ trade_count: 2, net_pnl: 10 });
  });

  it('pools only development, validation and holdout windows', () => {
    const pool = poolRunSummaryWindows([
      {
        windowType: 'development',
        tradingDays: ['2026-01-01', '2026-01-02'],
        trades: [trade()],
        entryAttempts: 2,
        entryFills: 1,
        entryUnfilled: 1,
      },
      {
        windowType: 'validation',
        tradingDays: ['2026-01-05'],
        trades: [trade({ entryAt: '2026-01-05T03:45:00.000Z', exitAt: '2026-01-05T04:15:00.000Z' })],
        entryAttempts: 1,
        entryFills: 1,
        entryUnfilled: 0,
      },
      {
        windowType: 'holdout',
        tradingDays: ['2026-01-06'],
        trades: [],
        entryAttempts: 0,
        entryFills: 0,
        entryUnfilled: 0,
      },
      {
        windowType: 'walk_forward',
        tradingDays: ['2026-01-05'],
        trades: [trade()],
        entryAttempts: 5,
        entryFills: 5,
        entryUnfilled: 0,
      },
      {
        windowType: 'stress',
        tradingDays: ['2026-01-06'],
        trades: [trade()],
        entryAttempts: 5,
        entryFills: 5,
        entryUnfilled: 0,
      },
    ]);
    expect(pool.tradingDays).toEqual(['2026-01-01', '2026-01-02', '2026-01-05', '2026-01-06']);
    expect(pool.trades).toHaveLength(2);
    expect(pool.entryAttempts).toBe(3);
    expect(pool.entryFills).toBe(2);
    expect(pool.entryUnfilled).toBe(1);

    const summary = computeRunSummaryMetrics({
      initialCapital: 100_000,
      window: { fromDate: '2026-01-01', toDate: '2026-01-06' },
      pool,
    });
    expect(summary.trade_count).toBe(2);
    expect(summary.trading_days).toBe(4);
    expect(summary.entry_attempts).toBe(3);
    expect(summary.net_pnl).toBe(200);
  });

  it('rejects overlapping base windows', () => {
    expect(() =>
      poolRunSummaryWindows([
        {
          windowType: 'development',
          tradingDays: ['2026-01-01'],
          trades: [],
          entryAttempts: 0,
          entryFills: 0,
          entryUnfilled: 0,
        },
        {
          windowType: 'holdout',
          tradingDays: ['2026-01-01'],
          trades: [],
          entryAttempts: 0,
          entryFills: 0,
          entryUnfilled: 0,
        },
      ]),
    ).toThrow(/must not overlap/);
  });
});
