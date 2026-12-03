import { describe, expect, it } from 'vitest';
import { buildEquityCurve } from './index.js';

describe('equity curve', () => {
  it('writes one flat point on every trading day with no trades', () => {
    const result = buildEquityCurve({
      windowId: 'w1',
      initialCapital: 100_000,
      tradingDays: ['2026-01-01', '2026-01-02', '2026-01-05'],
      trades: [],
    });
    expect(result.points).toHaveLength(3);
    expect(result.points.map((point) => point.equity)).toEqual([100_000, 100_000, 100_000]);
    expect(result.points.map((point) => point.cash)).toEqual([100_000, 100_000, 100_000]);
    expect(result.points.map((point) => point.exposure)).toEqual([0, 0, 0]);
    expect(result.points.map((point) => point.openPnl)).toEqual([0, 0, 0]);
    expect(result.endingEquity).toBe(100_000);
    expect(result.maxDrawdownPct).toBe(0);
    expect(result.maxDrawdownAmount).toBe(0);
    expect(result.longestDrawdownDays).toBe(0);
  });

  it('compounds closed trades and marks the daily peak', () => {
    const result = buildEquityCurve({
      windowId: 'w1',
      initialCapital: 100_000,
      tradingDays: ['2026-01-01', '2026-01-02', '2026-01-05'],
      trades: [
        { entryDate: '2026-01-01', exitDate: '2026-01-01', netPnl: 1000, entryNotional: 50_000 },
        { entryDate: '2026-01-02', exitDate: '2026-01-02', netPnl: -500, entryNotional: 40_000 },
        { entryDate: '2026-01-05', exitDate: '2026-01-05', netPnl: 2000, entryNotional: 60_000 },
      ],
    });
    expect(result.points.map((point) => point.equity)).toEqual([101_000, 100_500, 102_500]);
    expect(result.points.map((point) => point.exposure)).toEqual([50_000, 40_000, 60_000]);
    expect(result.endingEquity).toBe(102_500);
    expect(result.maxDrawdownAmount).toBe(500);
    expect(result.maxDrawdownPct).toBeCloseTo(500 / 101_000, 8);
    expect(result.longestDrawdownDays).toBe(1);
  });

  it('draws down from initial capital on a first-day loss', () => {
    const result = buildEquityCurve({
      windowId: 'w1',
      initialCapital: 100_000,
      tradingDays: ['2026-01-01'],
      trades: [
        { entryDate: '2026-01-01', exitDate: '2026-01-01', netPnl: -1000, entryNotional: 10_000 },
      ],
    });
    expect(result.points[0]).toMatchObject({ equity: 99_000, drawdownPct: 0.01 });
    expect(result.maxDrawdownAmount).toBe(1000);
    expect(result.longestDrawdownDays).toBe(1);
  });

  it('sums same-day P&L but keeps the maximum entry notional', () => {
    const result = buildEquityCurve({
      windowId: 'w1',
      initialCapital: 100_000,
      tradingDays: ['2026-01-01'],
      trades: [
        { entryDate: '2026-01-01', exitDate: '2026-01-01', netPnl: 100, entryNotional: 20_000 },
        { entryDate: '2026-01-01', exitDate: '2026-01-01', netPnl: 200, entryNotional: 30_000 },
      ],
    });
    expect(result.points[0]).toMatchObject({ equity: 100_300, exposure: 30_000 });
  });

  it('records exposure on the entry day and P&L on the exit day', () => {
    const result = buildEquityCurve({
      windowId: 'w1',
      initialCapital: 100_000,
      tradingDays: ['2026-01-02', '2026-01-05'],
      trades: [
        { entryDate: '2026-01-02', exitDate: '2026-01-05', netPnl: 100, entryNotional: 5000 },
      ],
    });
    expect(result.points[0]).toMatchObject({ equity: 100_000, exposure: 5000 });
    expect(result.points[1]).toMatchObject({ equity: 100_100, exposure: 0 });
  });

  it('rejects unsorted days, duplicates and trades outside the window', () => {
    expect(() =>
      buildEquityCurve({
        windowId: 'w1',
        initialCapital: 100_000,
        tradingDays: ['2026-01-02', '2026-01-01'],
        trades: [],
      }),
    ).toThrow(/strictly ascending/);
    expect(() =>
      buildEquityCurve({
        windowId: 'w1',
        initialCapital: 100_000,
        tradingDays: ['2026-01-01', '2026-01-01'],
        trades: [],
      }),
    ).toThrow(/strictly ascending/);
    expect(() =>
      buildEquityCurve({
        windowId: 'w1',
        initialCapital: 100_000,
        tradingDays: ['2026-01-01'],
        trades: [
          {
            entryDate: '2026-01-02',
            exitDate: '2026-01-02',
            netPnl: 1,
            entryNotional: 1,
          },
        ],
      }),
    ).toThrow(/trading days/);
  });
});
