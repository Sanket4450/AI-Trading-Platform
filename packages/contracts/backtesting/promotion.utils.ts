import { roundMetricValue } from './backtesting.utils.js';
import { PROMOTION_GATE_DEFINITIONS } from './promotion.constants.js';
import type {
  PromotionGateDefinition,
} from './promotion.constants.js';
import type {
  PromotionGateKey,
  PromotionGateResult,
  PromotionGateStatus,
  PromotionReviewEvaluation,
  PromotionReviewInput,
  PromotionReviewStatus,
  PromotionWindowMetrics,
} from './promotion.types.js';

const DEFINITIONS_BY_KEY = new Map(
  PROMOTION_GATE_DEFINITIONS.map((definition) => [definition.key, definition]),
);

export function isPromotionGateKey(value: string): value is PromotionGateKey {
  return DEFINITIONS_BY_KEY.has(value as PromotionGateKey);
}

export function promotionGateDefinition(key: PromotionGateKey): PromotionGateDefinition {
  const definition = DEFINITIONS_BY_KEY.get(key);
  if (!definition) throw new Error(`Unknown promotion gate: ${key}`);
  return definition;
}

/** A failed or blocked gate prevents a `passed` review unless it is explicitly waived. */
export function isBlockingPromotionGateStatus(status: PromotionGateStatus): boolean {
  return status === 'failed' || status === 'blocked';
}

export function isPromotionReviewStatus(value: string): value is PromotionReviewStatus {
  return value === 'draft' || value === 'passed' || value === 'failed' || value === 'waived';
}

/**
 * Draft gate results for one suite review. Development and validation reviews have no
 * applicable gate and therefore recommend `passed`; holdout, walk-forward and stress
 * carry the actual thresholds. Paper and live gates stay not-evaluated until R7/R8.
 */
export function evaluatePromotionReview(input: PromotionReviewInput): PromotionReviewEvaluation {
  const matching = input.windows.filter(
    (window) => window.windowType === input.reviewType,
  );
  const metrics =
    input.metrics ??
    (matching.length === 1 ? matching[0]!.metrics : {});
  const gates = PROMOTION_GATE_DEFINITIONS.map((definition) =>
    evaluateGate(definition, input, matching),
  );
  const failed = gates.some(
    (gate) => gate.applicable && isBlockingPromotionGateStatus(gate.status),
  );
  return {
    recommendedStatus: failed ? 'failed' : 'passed',
    gates,
    metrics,
  };
}

function evaluateGate(
  definition: PromotionGateDefinition,
  input: PromotionReviewInput,
  matching: readonly PromotionWindowMetrics[],
): PromotionGateResult {
  if (definition.appliesTo === 'paper') {
    return notEvaluated(definition, 'Not evaluated until R7.');
  }
  if (definition.appliesTo === 'live_pilot') {
    return notEvaluated(definition, 'Not evaluated until R8.');
  }
  if (definition.appliesTo !== input.reviewType) {
    return notEvaluated(definition, `Not evaluated for the ${input.reviewType} review.`);
  }

  const metrics = matching[0]?.metrics ?? {};
  switch (definition.key) {
    case 'oos_trade_count': {
      const threshold = definition.threshold;
      const observed = metrics.trade_count ?? null;
      const passed = observed !== null && threshold !== null && observed >= threshold;
      return gate(definition, true, threshold, observed, passed ? 'passed' : 'failed',
        passed
          ? null
          : `Holdout has ${observed ?? 0} closed trades; at least ${threshold ?? 0} are required. Extend validation.`);
    }
    case 'net_expectancy': {
      const observed = metrics.net_expectancy ?? null;
      const passed = observed !== null && observed > 0;
      return gate(definition, true, definition.threshold, observed, passed ? 'passed' : 'failed',
        passed
          ? null
          : observed === null
            ? 'Holdout net expectancy is absent.'
            : `Holdout net expectancy is ${format(observed)}; it must be positive after costs.`);
    }
    case 'profit_factor': {
      const threshold = definition.threshold;
      const observed = metrics.profit_factor ?? null;
      const passed = observed !== null && threshold !== null && observed >= threshold;
      return gate(definition, true, threshold, observed, passed ? 'passed' : 'failed',
        passed
          ? null
          : observed === null
            ? 'Profit factor is absent (no trades or no losing trades).'
            : `Holdout profit factor is ${format(observed)}; at least ${format(threshold ?? 0)} is required.`);
    }
    case 'max_drawdown': {
      const threshold = definition.threshold;
      const observed = metrics.max_drawdown_pct ?? null;
      const passed = observed !== null && threshold !== null && observed <= threshold;
      return gate(definition, true, threshold, observed, passed ? 'passed' : 'failed',
        passed
          ? null
          : observed === null
            ? 'Holdout max drawdown is absent.'
            : `Holdout max drawdown is ${format(observed)}; the limit is ${format(threshold ?? 0)}.`);
    }
    case 'walk_forward_consistency': {
      const threshold = definition.threshold;
      const total = matching.length;
      const positive = matching.filter(
        (window) => (window.metrics.net_expectancy ?? 0) > 0,
      ).length;
      const observed = total > 0 ? roundMetricValue(positive / total) : null;
      const passed = observed !== null && threshold !== null && observed >= threshold;
      return gate(definition, true, threshold, observed, passed ? 'passed' : 'failed',
        passed
          ? null
          : total === 0
            ? 'No walk-forward windows were evaluated.'
            : `${positive} of ${total} walk-forward windows have positive expectancy (${format(observed ?? 0)}); at least ${format(threshold ?? 0)} is required.`);
    }
    case 'slippage_stress': {
      const observed = metrics.net_expectancy ?? null;
      const passed = observed !== null && observed > 0;
      return gate(definition, true, definition.threshold, observed, passed ? 'passed' : 'failed',
        passed
          ? null
          : observed === null
            ? 'Stress net expectancy is absent.'
            : `Stress net expectancy is ${format(observed)}; it must remain positive at 1.5x adverse ticks.`);
    }
    case 'historical_constituents': {
      const passed = input.hasApprovedConstituentSnapshot === true;
      return gate(definition, true, null, null, passed ? 'passed' : 'blocked',
        passed
          ? null
          : 'No approved point-in-time NIFTY 50 constituent snapshot exists; waive explicitly to proceed.');
    }
    case 'paper_trading':
      return notEvaluated(definition, 'Not evaluated until R7.');
    case 'actual_execution':
      return notEvaluated(definition, 'Not evaluated until R8.');
  }
}

function gate(
  definition: PromotionGateDefinition,
  applicable: boolean,
  threshold: number | null,
  observed: number | null,
  status: PromotionGateStatus,
  note: string | null,
): PromotionGateResult {
  return {
    key: definition.key,
    label: definition.label,
    applicable,
    threshold,
    observed,
    status,
    note,
  };
}

function notEvaluated(
  definition: PromotionGateDefinition,
  note: string,
): PromotionGateResult {
  return {
    key: definition.key,
    label: definition.label,
    applicable: false,
    threshold: null,
    observed: null,
    status: 'not_evaluated',
    note,
  };
}

function format(value: number): string {
  return String(roundMetricValue(value));
}
