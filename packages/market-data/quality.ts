import { sha256Hex } from '@ai-trading/domain';
import type { PreflightIssue } from '@ai-trading/domain';
import type { SystemIssueFinding, QualityRule } from './types.js';

export const QUALITY_RULES: readonly QualityRule[] = [
  {
    ruleId: 'DQ-001',
    issueType: 'missing_bar',
    dimension: 'completeness',
    defaultSeverity: 'warning',
    description: 'An expected session minute is absent.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-002',
    issueType: 'gap',
    dimension: 'completeness',
    defaultSeverity: 'warning',
    description: 'Two or more consecutive minutes are absent; critical inside protected windows.',
    blocksPreflightWhenCritical: true,
  },
  {
    ruleId: 'DQ-003',
    issueType: 'coverage_shortfall',
    dimension: 'completeness',
    defaultSeverity: 'critical',
    description: 'A scheduled trading day has zero bars or a volume shortfall.',
    blocksPreflightWhenCritical: true,
  },
  {
    ruleId: 'DQ-004',
    issueType: 'partial_bar',
    dimension: 'completeness',
    defaultSeverity: 'info',
    description: 'The final bar of the current session is not final.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-005',
    issueType: 'calendar_mismatch',
    dimension: 'completeness',
    defaultSeverity: 'critical',
    description: 'Candles contradict the reviewed calendar or session window.',
    blocksPreflightWhenCritical: true,
  },
  {
    ruleId: 'DQ-006',
    issueType: 'missing_bar',
    dimension: 'completeness',
    defaultSeverity: 'warning',
    description: 'The first bar after the open or the last bar before the close is absent.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-007',
    issueType: 'invalid_ohlc',
    dimension: 'validity',
    defaultSeverity: 'critical',
    description: 'A tuple is structurally invalid and was rejected.',
    blocksPreflightWhenCritical: true,
  },
  {
    ruleId: 'DQ-008',
    issueType: 'schema_invalid',
    dimension: 'validity',
    defaultSeverity: 'critical',
    description: 'The response envelope or tuple shape is not the documented contract.',
    blocksPreflightWhenCritical: true,
  },
  {
    ruleId: 'DQ-009',
    issueType: 'duplicate_bar',
    dimension: 'validity',
    defaultSeverity: 'warning',
    description: 'The same timestamp appears more than once with conflicting values.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-010',
    issueType: 'outlier',
    dimension: 'validity',
    defaultSeverity: 'warning',
    description: 'A minute extreme is outside the daily range or an unexplained jump occurred.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-011',
    issueType: 'tick_size_mismatch',
    dimension: 'validity',
    defaultSeverity: 'warning',
    description: 'A price is not aligned to the instrument tick size.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-015',
    issueType: 'provider_revision',
    dimension: 'consistency',
    defaultSeverity: 'warning',
    description: 'A refetch returned a different final value for an existing final bar.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-017',
    issueType: 'mapping_missing',
    dimension: 'reference',
    defaultSeverity: 'critical',
    description: 'No primary provider mapping exists for the instrument.',
    blocksPreflightWhenCritical: true,
  },
  {
    ruleId: 'DQ-019',
    issueType: 'unsupported_instrument',
    dimension: 'reference',
    defaultSeverity: 'info',
    description: 'The instrument type or segment is outside the R2 whitelist.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-020',
    issueType: 'corporate_action_mismatch',
    dimension: 'reference',
    defaultSeverity: 'critical',
    description:
      'A price discontinuity is not explained by the index move; an action-like ratio is critical, other moves are warnings.',
    blocksPreflightWhenCritical: true,
  },
  {
    ruleId: 'DQ-021',
    issueType: 'stale_ingestion',
    dimension: 'timeliness',
    defaultSeverity: 'warning',
    description:
      'The latest completed session has no successful ingestion within the freshness window.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-023',
    issueType: 'stale_job',
    dimension: 'timeliness',
    defaultSeverity: 'warning',
    description:
      'A running chunk exceeded the heartbeat window, or a queued run lost its queue entry, and was recovered.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-024',
    issueType: 'stale_coverage',
    dimension: 'timeliness',
    defaultSeverity: 'info',
    description: 'A coverage verdict is older than the latest candle for the same instrument-day.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-025',
    issueType: 'duplicate_mapping',
    dimension: 'reference',
    defaultSeverity: 'warning',
    description: 'More than one primary mapping resolves to an instrument.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-026',
    issueType: 'candle_fetch_failed',
    dimension: 'completeness',
    defaultSeverity: 'warning',
    description: 'A provider fetch failed; the window remains uncovered until it is retried.',
    blocksPreflightWhenCritical: false,
  },
  {
    ruleId: 'DQ-027',
    issueType: 'provider_gap',
    dimension: 'completeness',
    defaultSeverity: 'warning',
    description:
      'A forced refetch returned the same short day; the hole is a provider omission, not a transient failure.',
    blocksPreflightWhenCritical: true,
  },
  {
    ruleId: 'DQ-028',
    issueType: 'schedule_stale',
    dimension: 'timeliness',
    defaultSeverity: 'warning',
    description:
      'A scheduled job has not produced a finished run within its freshness window.',
    blocksPreflightWhenCritical: false,
  },
] as const;

export const QUALITY_RULE_BY_ID = new Map(QUALITY_RULES.map((rule) => [rule.ruleId, rule]));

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
export const CORPORATE_ACTION_PRICE_FACTORS = [
  0.05, 0.1, 0.2, 0.25, 1 / 3, 0.4, 0.5, 0.6, 2 / 3, 0.75, 0.8, 0.9, 0.95,
  1.5, 2, 2.5, 3, 4, 5, 10,
] as const;

export type CorporateActionGapClassification =
  | 'unconfirmed_action'
  | 'market_move'
  | 'unexplained_move';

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
