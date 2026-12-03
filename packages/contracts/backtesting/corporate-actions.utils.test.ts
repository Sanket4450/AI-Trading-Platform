import { describe, expect, it } from 'vitest';
import type { Bar } from '../domain/index.js';
import {
  CORPORATE_ACTION_FIXTURES,
  adjustBarForCorporateActions,
  adjustVolumeSampleForCorporateActions,
  assessCorporateActions,
  classifyCorporateAction,
  corporateActionFactorsAt,
  isEffectiveCorporateActionStatus,
} from './index.js';

const window = { fromDate: '2025-01-01', toDate: '2025-12-31' };

function bar(overrides: Partial<Bar> = {}): Bar {
  return {
    instrument: 'INFY',
    timeframe: '1m',
    timestamp: new Date('2025-06-01T03:45:00.000Z'),
    open: 100,
    high: 102,
    low: 99,
    close: 101,
    volume: 1000,
    ...overrides,
  };
}

describe('corporate-action classification', () => {
  for (const fixture of CORPORATE_ACTION_FIXTURES) {
    it('matches the reviewed corporate-action fixture', () => {
      const decision = classifyCorporateAction(fixture);
      expect(decision.treatment).toBe(fixture.expected.treatment);
      expect(decision.reason).toBe(fixture.expected.reason);
    });
  }

  it('ignores announced actions until they are effective', () => {
    const decision = classifyCorporateAction({
      actionType: 'split',
      status: 'announced',
      priceAdjustmentFactor: '0.5',
      volumeAdjustmentFactor: '2',
    });
    expect(decision).toEqual({ treatment: 'noop', reason: null });
    expect(isEffectiveCorporateActionStatus('announced')).toBe(false);
    expect(isEffectiveCorporateActionStatus('confirmed')).toBe(true);
    expect(isEffectiveCorporateActionStatus('applied')).toBe(true);
  });
});

describe('corporate-action assessment', () => {
  it('builds an adjustment for a confirmed split', () => {
    const result = assessCorporateActions({
      actions: [
        {
          instrumentId: 'i1',
          symbol: 'INFY',
          actionType: 'split',
          status: 'confirmed',
          exDate: '2025-06-02',
          priceAdjustmentFactor: '0.5',
          volumeAdjustmentFactor: '2',
        },
      ],
      window,
      warmupDates: [],
    });
    expect(result.exclusions).toHaveLength(0);
    expect(result.adjustments).toHaveLength(1);
    expect(corporateActionFactorsAt('2025-06-01', result.adjustments)).toEqual({
      priceFactor: 0.5,
      volumeFactor: 2,
    });
  });

  it('does not adjust on or after the ex-date', () => {
    const result = assessCorporateActions({
      actions: [
        {
          instrumentId: 'i1',
          symbol: 'INFY',
          actionType: 'split',
          status: 'confirmed',
          exDate: '2025-06-02',
          priceAdjustmentFactor: '0.5',
          volumeAdjustmentFactor: '2',
        },
      ],
      window,
      warmupDates: [],
    });
    expect(corporateActionFactorsAt('2025-06-02', result.adjustments)).toEqual({
      priceFactor: 1,
      volumeFactor: 1,
    });
    expect(corporateActionFactorsAt('2025-06-03', result.adjustments)).toEqual({
      priceFactor: 1,
      volumeFactor: 1,
    });
  });

  it('adjusts OHLC and volume before the ex-date', () => {
    const result = assessCorporateActions({
      actions: [
        {
          instrumentId: 'i1',
          symbol: 'INFY',
          actionType: 'split',
          status: 'confirmed',
          exDate: '2025-06-02',
          priceAdjustmentFactor: '0.5',
          volumeAdjustmentFactor: '2',
        },
      ],
      window,
      warmupDates: [],
    });
    const adjusted = adjustBarForCorporateActions(bar(), '2025-06-01', result.adjustments);
    expect(adjusted).toMatchObject({
      open: 50,
      high: 51,
      low: 49.5,
      close: 50.5,
      volume: 2000,
    });
    expect(adjustBarForCorporateActions(bar(), '2025-06-02', result.adjustments)).toMatchObject({
      open: 100,
      high: 102,
      low: 99,
      close: 101,
      volume: 1000,
    });
  });

  it('multiplies multiple actions that are still ahead of the bar', () => {
    const result = assessCorporateActions({
      actions: [
        {
          instrumentId: 'i1',
          symbol: 'INFY',
          actionType: 'split',
          status: 'confirmed',
          exDate: '2025-06-03',
          priceAdjustmentFactor: '0.5',
          volumeAdjustmentFactor: '2',
        },
        {
          instrumentId: 'i1',
          symbol: 'INFY',
          actionType: 'bonus',
          status: 'applied',
          exDate: '2025-06-05',
          priceAdjustmentFactor: '0.5',
          volumeAdjustmentFactor: '2',
        },
      ],
      window,
      warmupDates: [],
    });
    expect(corporateActionFactorsAt('2025-06-01', result.adjustments)).toEqual({
      priceFactor: 0.25,
      volumeFactor: 4,
    });
  });

  it('excludes unadjustable actions and removes their other adjustments', () => {
    const result = assessCorporateActions({
      actions: [
        {
          instrumentId: 'i1',
          symbol: 'INFY',
          actionType: 'split',
          status: 'confirmed',
          exDate: '2025-06-03',
          priceAdjustmentFactor: '0.5',
          volumeAdjustmentFactor: '2',
        },
        {
          instrumentId: 'i1',
          symbol: 'INFY',
          actionType: 'merger',
          status: 'confirmed',
          exDate: '2025-09-01',
          priceAdjustmentFactor: '1',
          volumeAdjustmentFactor: '1',
        },
      ],
      window,
      warmupDates: [],
    });
    expect(result.adjustments).toHaveLength(0);
    expect(result.exclusions).toEqual([
      {
        instrumentId: 'i1',
        symbol: 'INFY',
        actionType: 'merger',
        exDate: '2025-09-01',
        reason: 'corporate_action_unadjusted',
        priceAdjustmentFactor: '1',
        volumeAdjustmentFactor: '1',
      },
    ]);
  });

  it('includes actions in the supplied warm-up sessions', () => {
    const result = assessCorporateActions({
      actions: [
        {
          instrumentId: 'i1',
          symbol: 'INFY',
          actionType: 'split',
          status: 'confirmed',
          exDate: '2025-05-30',
          priceAdjustmentFactor: '0.5',
          volumeAdjustmentFactor: '2',
        },
      ],
      window: { fromDate: '2025-06-02', toDate: '2025-06-30' },
      warmupDates: ['2025-05-29', '2025-05-30'],
    });
    expect(result.adjustments).toHaveLength(1);
  });

  it('ignores announced and out-of-range actions', () => {
    const result = assessCorporateActions({
      actions: [
        {
          instrumentId: 'i1',
          symbol: 'INFY',
          actionType: 'split',
          status: 'announced',
          exDate: '2025-06-02',
          priceAdjustmentFactor: '0.5',
          volumeAdjustmentFactor: '2',
        },
        {
          instrumentId: 'i2',
          symbol: 'TCS',
          actionType: 'split',
          status: 'confirmed',
          exDate: '2024-06-02',
          priceAdjustmentFactor: '0.5',
          volumeAdjustmentFactor: '2',
        },
      ],
      window,
      warmupDates: [],
    });
    expect(result.adjustments).toHaveLength(0);
    expect(result.exclusions).toHaveLength(0);
  });

  it('adjusts same-slot volume samples through the same factors', () => {
    const result = assessCorporateActions({
      actions: [
        {
          instrumentId: 'i1',
          symbol: 'INFY',
          actionType: 'bonus',
          status: 'applied',
          exDate: '2025-06-02',
          priceAdjustmentFactor: '0.5',
          volumeAdjustmentFactor: '2',
        },
      ],
      window,
      warmupDates: [],
    });
    expect(
      adjustVolumeSampleForCorporateActions(
        { tradingDate: '2025-06-01', slot: '09:15', volume: 1200 },
        result.adjustments,
      ),
    ).toEqual({ tradingDate: '2025-06-01', slot: '09:15', volume: 2400 });
  });
});
