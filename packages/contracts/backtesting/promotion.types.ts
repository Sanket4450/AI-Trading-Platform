import type { BacktestMetricValues } from './metrics.types.js';

export type PromotionGateStatus = 'passed' | 'failed' | 'blocked' | 'not_evaluated';
export type PromotionGateKey =
  | 'oos_trade_count'
  | 'net_expectancy'
  | 'profit_factor'
  | 'max_drawdown'
  | 'walk_forward_consistency'
  | 'slippage_stress'
  | 'historical_constituents'
  | 'paper_trading'
  | 'actual_execution';
export type PromotionReviewType =
  | 'development'
  | 'validation'
  | 'holdout'
  | 'walk_forward'
  | 'stress';
export type PromotionReviewStatus = 'draft' | 'passed' | 'failed' | 'waived';

export interface PromotionThresholds {
  readonly minClosedTrades: number;
  readonly minProfitFactor: number;
  readonly maxDrawdownPct: number;
  readonly minWalkForwardPositivePct: number;
  readonly stressSlippageMultiplier: number;
}

export interface PromotionGateResult {
  readonly key: PromotionGateKey;
  readonly label: string;
  readonly applicable: boolean;
  readonly threshold: number | null;
  readonly observed: number | null;
  readonly status: PromotionGateStatus;
  readonly note: string | null;
}

export interface PromotionGateWaiver {
  readonly gateKey: PromotionGateKey;
  readonly note: string;
  readonly waivedBy: string;
  readonly waivedAt: string;
}

export interface HoldoutUsage {
  readonly priorHoldoutRuns: number;
  readonly reused: boolean;
  readonly priorRuns?: readonly {
    readonly runId: string;
    readonly finishedAt: string | null;
  }[];
}

/** Shape of `strategy_promotion_reviews.results`. */
export interface PromotionReviewResults {
  readonly version: 1;
  readonly suiteVersion: string | null;
  readonly recommendedStatus: 'passed' | 'failed';
  readonly gates: readonly PromotionGateResult[];
  readonly metrics: BacktestMetricValues;
  readonly windowIds: readonly string[];
  readonly gateWaivers: readonly PromotionGateWaiver[];
  readonly holdoutUsage: HoldoutUsage;
}
