import { describe, expect, it } from 'vitest';
import {
  PROMOTION_GATE_DEFINITIONS,
  PROMOTION_THRESHOLDS,
  evaluatePromotionReview,
  isBlockingPromotionGateStatus,
  isPromotionGateKey,
  promotionGateDefinition,
  type BacktestMetricValues,
  type PromotionWindowMetrics,
} from './index.js';

const HOLD_OUT_PASS: BacktestMetricValues = {
  trade_count: 200,
  net_expectancy: 10,
  profit_factor: 1.2,
  max_drawdown_pct: 0.08,
};

function window(
  windowType: PromotionWindowMetrics['windowType'],
  metrics: BacktestMetricValues,
  windowId = 'w1',
): PromotionWindowMetrics {
  return { windowId, windowType, metrics };
}

function holdout(metrics: BacktestMetricValues): PromotionWindowMetrics[] {
  return [window('holdout', metrics)];
}

function gateStatus(
  result: ReturnType<typeof evaluatePromotionReview>,
  key: string,
): string | undefined {
  return result.gates.find((gate) => gate.key === key)?.status;
}

describe('promotion gate evaluation', () => {
  it('passes holdout when every applicable gate passes and the snapshot is approved', () => {
    const result = evaluatePromotionReview({
      reviewType: 'holdout',
      windows: holdout(HOLD_OUT_PASS),
      hasApprovedConstituentSnapshot: true,
    });
    expect(result.recommendedStatus).toBe('passed');
    expect(gateStatus(result, 'oos_trade_count')).toBe('passed');
    expect(gateStatus(result, 'net_expectancy')).toBe('passed');
    expect(gateStatus(result, 'profit_factor')).toBe('passed');
    expect(gateStatus(result, 'max_drawdown')).toBe('passed');
    expect(gateStatus(result, 'historical_constituents')).toBe('passed');
    expect(result.metrics).toEqual(HOLD_OUT_PASS);
  });

  it('blocks a passing recommendation without a point-in-time constituent snapshot', () => {
    const result = evaluatePromotionReview({
      reviewType: 'holdout',
      windows: holdout(HOLD_OUT_PASS),
    });
    expect(result.recommendedStatus).toBe('failed');
    expect(gateStatus(result, 'historical_constituents')).toBe('blocked');
  });

  it('fails each threshold boundary', () => {
    const belowTrades = evaluatePromotionReview({
      reviewType: 'holdout',
      windows: holdout({ ...HOLD_OUT_PASS, trade_count: 199 }),
      hasApprovedConstituentSnapshot: true,
    });
    expect(gateStatus(belowTrades, 'oos_trade_count')).toBe('failed');

    const zeroExpectancy = evaluatePromotionReview({
      reviewType: 'holdout',
      windows: holdout({ ...HOLD_OUT_PASS, net_expectancy: 0 }),
      hasApprovedConstituentSnapshot: true,
    });
    expect(gateStatus(zeroExpectancy, 'net_expectancy')).toBe('failed');

    const lowProfitFactor = evaluatePromotionReview({
      reviewType: 'holdout',
      windows: holdout({ ...HOLD_OUT_PASS, profit_factor: 1.19 }),
      hasApprovedConstituentSnapshot: true,
    });
    expect(gateStatus(lowProfitFactor, 'profit_factor')).toBe('failed');

    const highDrawdown = evaluatePromotionReview({
      reviewType: 'holdout',
      windows: holdout({ ...HOLD_OUT_PASS, max_drawdown_pct: 0.0801 }),
      hasApprovedConstituentSnapshot: true,
    });
    expect(gateStatus(highDrawdown, 'max_drawdown')).toBe('failed');
  });

  it('fails a missing profit factor rather than inventing infinity', () => {
    const result = evaluatePromotionReview({
      reviewType: 'holdout',
      windows: holdout({ ...HOLD_OUT_PASS, profit_factor: null }),
      hasApprovedConstituentSnapshot: true,
    });
    expect(gateStatus(result, 'profit_factor')).toBe('failed');
  });

  it('applies walk-forward consistency at the seventy percent boundary', () => {
    const passWindows = Array.from({ length: 7 }, (_, index) =>
      window('walk_forward', { net_expectancy: index < 5 ? 1 : -1 }, `w${index}`),
    );
    const pass = evaluatePromotionReview({
      reviewType: 'walk_forward',
      windows: passWindows,
    });
    expect(gateStatus(pass, 'walk_forward_consistency')).toBe('passed');
    expect(pass.recommendedStatus).toBe('passed');

    const failWindows = Array.from({ length: 7 }, (_, index) =>
      window('walk_forward', { net_expectancy: index < 4 ? 1 : -1 }, `w${index}`),
    );
    const fail = evaluatePromotionReview({
      reviewType: 'walk_forward',
      windows: failWindows,
    });
    expect(gateStatus(fail, 'walk_forward_consistency')).toBe('failed');
    expect(fail.recommendedStatus).toBe('failed');
  });

  it('fails walk-forward when no window was evaluated', () => {
    const result = evaluatePromotionReview({
      reviewType: 'walk_forward',
      windows: [],
    });
    expect(gateStatus(result, 'walk_forward_consistency')).toBe('failed');
    expect(result.recommendedStatus).toBe('failed');
  });

  it('requires positive stress expectancy', () => {
    const pass = evaluatePromotionReview({
      reviewType: 'stress',
      windows: [window('stress', { net_expectancy: 1 })],
    });
    expect(gateStatus(pass, 'slippage_stress')).toBe('passed');
    const fail = evaluatePromotionReview({
      reviewType: 'stress',
      windows: [window('stress', { net_expectancy: 0 })],
    });
    expect(gateStatus(fail, 'slippage_stress')).toBe('failed');
  });

  it('records development and validation reviews as passed with no applicable gates', () => {
    for (const reviewType of ['development', 'validation'] as const) {
      const result = evaluatePromotionReview({
        reviewType,
        windows: [window(reviewType, { trade_count: 10 })],
      });
      expect(result.recommendedStatus).toBe('passed');
      expect(result.gates.every((gate) => gate.applicable === false)).toBe(true);
      expect(result.gates.every((gate) => gate.status === 'not_evaluated')).toBe(true);
    }
  });

  it('keeps paper and live gates not evaluated', () => {
    const result = evaluatePromotionReview({
      reviewType: 'holdout',
      windows: holdout(HOLD_OUT_PASS),
      hasApprovedConstituentSnapshot: true,
    });
    expect(gateStatus(result, 'paper_trading')).toBe('not_evaluated');
    expect(gateStatus(result, 'actual_execution')).toBe('not_evaluated');
  });

  it('does not apply walk-forward or stress gates to a holdout review', () => {
    const result = evaluatePromotionReview({
      reviewType: 'holdout',
      windows: holdout(HOLD_OUT_PASS),
      hasApprovedConstituentSnapshot: true,
    });
    expect(gateStatus(result, 'walk_forward_consistency')).toBe('not_evaluated');
    expect(gateStatus(result, 'slippage_stress')).toBe('not_evaluated');
  });

  it('carries labels and threshold snapshots from the contract definitions', () => {
    const result = evaluatePromotionReview({
      reviewType: 'holdout',
      windows: holdout(HOLD_OUT_PASS),
      hasApprovedConstituentSnapshot: true,
    });
    expect(result.gates).toHaveLength(PROMOTION_GATE_DEFINITIONS.length);
    const tradeCount = result.gates.find((gate) => gate.key === 'oos_trade_count');
    expect(tradeCount).toMatchObject({
      label: 'Out-of-sample closed trades',
      threshold: PROMOTION_THRESHOLDS.minClosedTrades,
      observed: 200,
    });
  });

  it('exposes the blocking-status and definition guards', () => {
    expect(isBlockingPromotionGateStatus('failed')).toBe(true);
    expect(isBlockingPromotionGateStatus('blocked')).toBe(true);
    expect(isBlockingPromotionGateStatus('passed')).toBe(false);
    expect(isBlockingPromotionGateStatus('not_evaluated')).toBe(false);
    expect(isPromotionGateKey('profit_factor')).toBe(true);
    expect(isPromotionGateKey('unknown')).toBe(false);
    expect(promotionGateDefinition('profit_factor').threshold).toBe(1.2);
  });
});
