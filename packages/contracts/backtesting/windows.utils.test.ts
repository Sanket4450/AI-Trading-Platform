import { describe, expect, it } from 'vitest';
import {
  BACKTEST_SUITE_PRESET,
  BACKTEST_SUITE_VERSION,
  placeBacktestWindowTimeline,
  planSingleWindow,
  planSuiteWindows,
  planWalkForwardWindows,
  validateSingleWindow,
  validateWindowRange,
} from './index.js';

describe('backtest suite preset', () => {
  const windows = planSuiteWindows();

  it('plans eleven windows in contract order', () => {
    expect(BACKTEST_SUITE_VERSION).toBe('r4-2026-12');
    expect(windows).toHaveLength(11);
    expect(windows.map((window) => window.type)).toEqual([
      'development',
      'validation',
      'holdout',
      'walk_forward',
      'walk_forward',
      'walk_forward',
      'walk_forward',
      'walk_forward',
      'walk_forward',
      'walk_forward',
      'stress',
    ]);
    expect(windows.map((window) => window.index)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it('keeps the named windows on the preset bounds', () => {
    expect(windows[0]).toMatchObject({
      type: 'development',
      fromDate: '2022-01-01',
      toDate: '2024-12-31',
    });
    expect(windows[1]).toMatchObject({
      type: 'validation',
      fromDate: '2025-01-01',
      toDate: '2025-12-31',
    });
    expect(windows[2]).toMatchObject({
      type: 'holdout',
      fromDate: '2026-01-01',
      toDate: '2026-09-30',
    });
    expect(windows[10]).toMatchObject({
      type: 'stress',
      fromDate: '2026-01-01',
      toDate: '2026-09-30',
      slippageMultiplier: 1.5,
    });
  });

  it('makes walk-forward windows contiguous and non-overlapping', () => {
    const walkForward = windows.filter((window) => window.type === 'walk_forward');
    expect(walkForward).toHaveLength(7);
    expect(walkForward[0]).toMatchObject({ fromDate: '2025-01-01', toDate: '2025-03-31' });
    expect(walkForward.at(-1)).toMatchObject({ fromDate: '2026-07-01', toDate: '2026-09-30' });
    for (let index = 1; index < walkForward.length; index += 1) {
      const previous = new Date(`${walkForward[index - 1]!.toDate}T00:00:00Z`);
      previous.setUTCDate(previous.getUTCDate() + 1);
      expect(previous.toISOString().slice(0, 10)).toBe(walkForward[index]!.fromDate);
    }
  });

  it('rejects overlapping walk-forward presets', () => {
    expect(() =>
      planWalkForwardWindows({
        fromDate: '2025-01-01',
        toDate: '2025-12-31',
        windowMonths: 3,
        stepMonths: 1,
      }),
    ).toThrow(/must not overlap/);
  });

  it('uses the default preset when none is supplied', () => {
    expect(planSuiteWindows(BACKTEST_SUITE_PRESET)).toEqual(windows);
  });
});

describe('window timeline placement', () => {
  const windows = planSuiteWindows().map((window, index) => ({
    ...window,
    id: `w${index}`,
  }));

  it('spans the earliest start to the latest end', () => {
    const span = placeBacktestWindowTimeline(windows);
    expect(span).not.toBeNull();
    expect(span?.fromDate).toBe('2022-01-01');
    expect(span?.toDate).toBe('2026-09-30');
    expect(span?.placements).toHaveLength(windows.length);
  });

  it('anchors the first segment at the left edge and keeps every segment inside the track', () => {
    const span = placeBacktestWindowTimeline(windows);
    expect(span?.placements[0]?.leftPct).toBe(0);
    for (const placement of span?.placements ?? []) {
      expect(placement.widthPct).toBeGreaterThan(0);
      expect(placement.leftPct + placement.widthPct).toBeLessThanOrEqual(100.0001);
    }
  });

  it('returns null when there are no windows', () => {
    expect(placeBacktestWindowTimeline([])).toBeNull();
  });
});

describe('single-window validation', () => {
  it('accepts a one-day range and a range at the day cap', () => {
    expect(validateWindowRange({ fromDate: '2026-01-05', toDate: '2026-01-05' })).toEqual([]);
    expect(
      validateWindowRange({ fromDate: '2022-01-01', toDate: '2022-01-03' }, { maxDays: 3 }),
    ).toEqual([]);
  });

  it('rejects reversed ranges, future dates and oversized ranges', () => {
    expect(validateWindowRange({ fromDate: '2026-01-06', toDate: '2026-01-05' })).toContain(
      'fromDate must be on or before toDate',
    );
    expect(
      validateWindowRange(
        { fromDate: '2026-01-01', toDate: '2026-01-05' },
        { notAfter: '2026-01-04' },
      ),
    ).toContain('toDate must be on or before 2026-01-04');
    expect(
      validateWindowRange({ fromDate: '2022-01-01', toDate: '2026-01-01' }, { maxDays: 10 }),
    ).toContain('range must not exceed 10 calendar days');
  });

  it('rejects malformed dates', () => {
    expect(validateWindowRange({ fromDate: '2026-02-30', toDate: '2026-03-01' })).toContain(
      'fromDate must be an ISO date',
    );
  });

  it('accepts a preset window only on its exact bounds', () => {
    expect(
      validateSingleWindow({
        windowType: 'development',
        fromDate: '2022-01-01',
        toDate: '2024-12-31',
      }),
    ).toEqual([]);
    expect(
      validateSingleWindow({
        windowType: 'development',
        fromDate: '2022-01-02',
        toDate: '2024-12-31',
      }),
    ).toContain('development must match the suite preset range exactly');
  });

  it('plans one custom window including a one-day range', () => {
    expect(
      planSingleWindow({
        windowType: 'custom',
        fromDate: '2026-01-05',
        toDate: '2026-01-05',
      }),
    ).toEqual({
      index: 0,
      type: 'custom',
      fromDate: '2026-01-05',
      toDate: '2026-01-05',
      slippageMultiplier: 1,
    });
  });

  it('plans a preset single window with the same bounds', () => {
    expect(
      planSingleWindow({
        windowType: 'holdout',
        fromDate: '2026-01-01',
        toDate: '2026-09-30',
      }),
    ).toEqual({
      index: 0,
      type: 'holdout',
      fromDate: '2026-01-01',
      toDate: '2026-09-30',
      slippageMultiplier: 1,
    });
  });

  it('rejects custom ranges beyond the day cap', () => {
    expect(() =>
      planSingleWindow({
        windowType: 'custom',
        fromDate: '2022-01-01',
        toDate: '2026-01-01',
      }),
    ).toThrow(/must not exceed/);
  });
});
