import type {
  PromotionGateKey,
  PromotionGateStatus,
  PromotionReviewStatus,
  PromotionReviewType,
  PromotionThresholds,
} from './promotion.types.js';

/** Thresholds from context/backtesting.md; a change requires a new suite version. */
export const PROMOTION_THRESHOLDS = {
  minClosedTrades: 200,
  minProfitFactor: 1.2,
  maxDrawdownPct: 0.08,
  minWalkForwardPositivePct: 0.7,
  stressSlippageMultiplier: 1.5,
} as const satisfies PromotionThresholds;

export const PROMOTION_REVIEW_TYPES = [
  'development',
  'validation',
  'holdout',
  'walk_forward',
  'stress',
] as const satisfies readonly PromotionReviewType[];

export const PROMOTION_GATE_STATUSES = [
  'passed',
  'failed',
  'blocked',
  'not_evaluated',
] as const satisfies readonly PromotionGateStatus[];

export const PROMOTION_REVIEW_STATUSES = [
  'draft',
  'passed',
  'failed',
  'waived',
] as const satisfies readonly PromotionReviewStatus[];

/** The statuses an admin may confirm; `draft` is worker-only. */
export const PROMOTION_CONFIRMATION_STATUSES = [
  'passed',
  'failed',
  'waived',
] as const satisfies readonly PromotionReviewStatus[];

export interface PromotionGateDefinition {
  readonly key: PromotionGateKey;
  readonly label: string;
  readonly appliesTo: PromotionReviewType | 'paper' | 'live_pilot';
  readonly threshold: number | null;
  readonly description: string;
}

export const PROMOTION_GATE_DEFINITIONS = [
  {
    key: 'oos_trade_count',
    label: 'Out-of-sample closed trades',
    appliesTo: 'holdout',
    threshold: PROMOTION_THRESHOLDS.minClosedTrades,
    description: 'Holdout trade count must reach the minimum; otherwise extend validation.',
  },
  {
    key: 'net_expectancy',
    label: 'Net expectancy',
    appliesTo: 'holdout',
    threshold: 0,
    description: 'Holdout net expectancy must be positive after all costs.',
  },
  {
    key: 'profit_factor',
    label: 'Profit factor',
    appliesTo: 'holdout',
    threshold: PROMOTION_THRESHOLDS.minProfitFactor,
    description: 'Holdout profit factor must reach the minimum.',
  },
  {
    key: 'max_drawdown',
    label: 'Max drawdown',
    appliesTo: 'holdout',
    threshold: PROMOTION_THRESHOLDS.maxDrawdownPct,
    description: 'Holdout max drawdown must stay within the limit.',
  },
  {
    key: 'walk_forward_consistency',
    label: 'Walk-forward consistency',
    appliesTo: 'walk_forward',
    threshold: PROMOTION_THRESHOLDS.minWalkForwardPositivePct,
    description: 'At least 70% of walk-forward windows must have positive expectancy.',
  },
  {
    key: 'slippage_stress',
    label: 'Slippage stress',
    appliesTo: 'stress',
    threshold: 0,
    description: 'Net expectancy must remain positive at 1.5x adverse ticks.',
  },
  {
    key: 'historical_constituents',
    label: 'Historical constituents',
    appliesTo: 'holdout',
    threshold: null,
    description:
      'Requires an approved point-in-time NIFTY 50 snapshot; current constituents block it.',
  },
  {
    key: 'paper_trading',
    label: 'Paper trading',
    appliesTo: 'paper',
    threshold: null,
    description: 'Not evaluated until R7.',
  },
  {
    key: 'actual_execution',
    label: 'Actual execution',
    appliesTo: 'live_pilot',
    threshold: null,
    description: 'Not evaluated until R8.',
  },
] as const satisfies readonly PromotionGateDefinition[];

export const PROMOTION_GATE_KEYS = PROMOTION_GATE_DEFINITIONS.map(
  (gate) => gate.key,
) as readonly PromotionGateKey[];
