import { sha256Hex } from '../domain/hashing.utils.js';
import type { PreflightIssue } from '../domain/preflight.types.js';
import {
  CORPORATE_ACTION_PRICE_FACTORS,
  QUALITY_RULE_BY_ID,
} from './market-data.constants.js';
import type {
  CorporateActionGapClassification,
  QualityRule,
  SystemIssueFinding,
} from './market-data.types.js';

export function qualityRule(ruleId: string): QualityRule {
  const rule = QUALITY_RULE_BY_ID.get(ruleId);
  if (!rule) throw new Error(`Unknown quality rule ${ruleId}`);
  return rule;
}

export function isCriticalSeverity(severity: string): boolean {
  return severity === 'critical';
}

/** Joins a persisted issue row to its rule metadata for the day-scoped preflight. */
export function toPreflightIssue(row: {
  ruleId: string | null;
  source: string;
  kind: string;
  severity: string;
  tradingDate: string | null;
  classification?: string | null;
}): PreflightIssue | null {
  if (!row.ruleId) return null;
  const rule = QUALITY_RULE_BY_ID.get(row.ruleId);
  return {
    ruleId: row.ruleId,
    source: row.source,
    kind: row.kind,
    severity: row.severity as PreflightIssue['severity'],
    tradingDate: row.tradingDate,
    // An unknown critical rule fails closed rather than being silently ignored.
    blocksPreflightWhenCritical: rule?.blocksPreflightWhenCritical ?? true,
    classification: row.classification ?? null,
  };
}

/**
 * Stable key over the writer's own identity fields. Object keys are sorted so
 * the hash does not depend on insertion order.
 */
export function issueDedupeKey(input: {
  source: string;
  kind: string;
  providerId: string | null;
  instrumentId: string | null;
  scope: Record<string, unknown>;
}): string {
  return sha256Hex(
    [
      input.source,
      input.kind,
      input.providerId ?? '',
      input.instrumentId ?? '',
      stableStringify(input.scope),
    ].join('|'),
  );
}

function sortedValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedValue);
  if (value !== null && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = sortedValue((value as Record<string, unknown>)[key]);
        return result;
      }, {});
  }
  return value;
}

export function stableStringify(value: unknown): string {
  return JSON.stringify(sortedValue(value)) ?? 'null';
}

export function systemIssue(
  input: Omit<SystemIssueFinding, 'dedupeKey'>,
): SystemIssueFinding {
  return { ...input, dedupeKey: issueDedupeKey(input) };
}

/**
 * Discrete price factors a corporate action can produce. A genuine split or
 * bonus lands on one of these; an ordinary 5% move does not.
 */
/** The nearest standard action factor, or null when the move is not action-like. */
export function matchCorporateActionFactor(impliedFactor: number): number | null {
  if (!Number.isFinite(impliedFactor) || impliedFactor <= 0) return null;
  for (const factor of CORPORATE_ACTION_PRICE_FACTORS) {
    const tolerance = Math.max(0.002, factor * 0.01);
    if (Math.abs(impliedFactor - factor) <= tolerance) return factor;
  }
  return null;
}

/**
 * A discontinuity is only a corporate-action candidate when it is larger than
 * the index move. An action-like ratio is critical; other reviewed moves stay
 * as warnings so a real market gap is visible without blocking the preflight.
 */
export function classifyCorporateActionGap(input: {
  stockGapPct: number;
  indexGapPct: number | null;
  impliedFactor: number;
}): {
  classification: CorporateActionGapClassification;
  matchedFactor: number | null;
  excessGapPct: number;
} {
  const matchedFactor = matchCorporateActionFactor(input.impliedFactor);
  const excessGapPct =
    input.indexGapPct === null ? input.stockGapPct : input.stockGapPct - input.indexGapPct;
  if (matchedFactor !== null && Math.abs(excessGapPct) > 3) {
    return { classification: 'unconfirmed_action', matchedFactor, excessGapPct };
  }
  if (input.indexGapPct !== null && Math.abs(excessGapPct) <= 3) {
    return { classification: 'market_move', matchedFactor, excessGapPct };
  }
  return { classification: 'unexplained_move', matchedFactor, excessGapPct };
}

/**
 * Smallest positive difference between observed prices, capped to a sample.
 * A granularity below the stored tick size is evidence that the tick is wrong.
 */
export function inferPriceGranularity(values: readonly number[]): number | null {
  const sorted = [...new Set(values.filter((value) => Number.isFinite(value) && value > 0))].sort(
    (left, right) => left - right,
  );
  let smallest = Number.POSITIVE_INFINITY;
  for (let index = 1; index < sorted.length; index += 1) {
    const difference = sorted[index]! - sorted[index - 1]!;
    if (difference > 0 && difference < smallest) smallest = difference;
  }
  return Number.isFinite(smallest) ? Number(smallest.toFixed(6)) : null;
}

/** The opening range, entry cutoff and exit window are stricter than the day. */
export function gapSeverity(input: {
  tradingDate: string;
  gapStart: Date;
  gapMinutes: number;
  maxAcceptedGapMinutes: number;
}): 'warning' | 'critical' {
  const istMinutes = input.gapStart.getUTCHours() * 60 + input.gapStart.getUTCMinutes() + 330;
  const minuteOfDay = ((istMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const inProtectedWindow =
    (minuteOfDay >= 9 * 60 + 15 && minuteOfDay < 9 * 60 + 30) ||
    (minuteOfDay >= 14 * 60 + 15 && minuteOfDay < 14 * 60 + 30) ||
    (minuteOfDay >= 15 * 60 + 15 && minuteOfDay < 15 * 60 + 30);
  if (inProtectedWindow && input.gapMinutes > input.maxAcceptedGapMinutes) return 'critical';
  return 'warning';
}
