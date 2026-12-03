import { PROMOTION_GATE_DEFINITIONS } from './promotion.constants.js';
import type {
  PromotionGateKey,
  PromotionGateStatus,
  PromotionReviewStatus,
} from './promotion.types.js';

const DEFINITIONS_BY_KEY = new Map(
  PROMOTION_GATE_DEFINITIONS.map((definition) => [definition.key, definition]),
);

export function isPromotionGateKey(value: string): value is PromotionGateKey {
  return DEFINITIONS_BY_KEY.has(value as PromotionGateKey);
}

export function promotionGateDefinition(key: PromotionGateKey) {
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
