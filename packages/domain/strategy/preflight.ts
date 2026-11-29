/**
 * Day-scoped data-quality preflight contract. R4 decides which sessions it
 * needs; a permanent provider omission on a day it does not need is out of
 * scope, and one on a needed day is an exclusion rather than a deadlock.
 */

export type PreflightIssueSeverity = 'info' | 'warning' | 'critical';

export interface PreflightIssue {
  readonly ruleId: string;
  readonly source: string;
  readonly kind: string;
  readonly severity: PreflightIssueSeverity;
  readonly tradingDate: string | null;
  readonly blocksPreflightWhenCritical: boolean;
  readonly classification?: string | null;
}

export type PreflightDayStatus = 'eligible' | 'excluded' | 'blocked';

export interface PreflightDayAssessment {
  readonly tradingDate: string;
  readonly status: PreflightDayStatus;
  readonly blockers: readonly PreflightIssue[];
  readonly exclusions: readonly PreflightIssue[];
}

const VALIDATION_KINDS_COVERED_BY_OMISSION = new Set([
  'gap',
  'missing_bar',
  'coverage_shortfall',
]);

function isProviderOmission(issue: PreflightIssue): boolean {
  return (
    issue.source === 'ingestion' &&
    issue.kind === 'provider_gap' &&
    issue.classification === 'provider_omission'
  );
}

function isCoveredByOmission(
  issue: PreflightIssue,
  omissions: readonly PreflightIssue[],
): boolean {
  return (
    issue.source === 'validation' &&
    VALIDATION_KINDS_COVERED_BY_OMISSION.has(issue.kind) &&
    omissions.some((omission) => omission.tradingDate === issue.tradingDate)
  );
}

export function assessPreflightDay(input: {
  tradingDate: string;
  required: boolean;
  issues: readonly PreflightIssue[];
}): PreflightDayAssessment {
  if (!input.required) {
    return {
      tradingDate: input.tradingDate,
      status: 'eligible',
      blockers: [],
      exclusions: [],
    };
  }

  // Instrument-wide findings have no trading date and apply to every required day.
  const dayIssues = input.issues.filter(
    (issue) =>
      issue.tradingDate === input.tradingDate || issue.tradingDate === null,
  );
  const omissions = dayIssues.filter(isProviderOmission);
  const blockers = dayIssues.filter(
    (issue) =>
      issue.severity === 'critical' &&
      issue.blocksPreflightWhenCritical &&
      !isProviderOmission(issue) &&
      !isCoveredByOmission(issue, omissions),
  );

  if (blockers.length > 0) {
    return {
      tradingDate: input.tradingDate,
      status: 'blocked',
      blockers,
      exclusions: omissions,
    };
  }
  if (omissions.length > 0) {
    return {
      tradingDate: input.tradingDate,
      status: 'excluded',
      blockers: [],
      exclusions: omissions,
    };
  }
  return {
    tradingDate: input.tradingDate,
    status: 'eligible',
    blockers: [],
    exclusions: [],
  };
}

export function assessPreflight(input: {
  days: readonly { tradingDate: string; required: boolean }[];
  issues: readonly PreflightIssue[];
}): PreflightDayAssessment[] {
  return input.days.map((day) =>
    assessPreflightDay({
      tradingDate: day.tradingDate,
      required: day.required,
      issues: input.issues,
    }),
  );
}

export type InstrumentReadinessStatus =
  | 'eligible'
  | 'eligible_with_provider_gaps'
  | 'incomplete'
  | 'no_data';

export interface InstrumentCoverageReadiness {
  readonly status: InstrumentReadinessStatus;
  readonly tradingDays: number;
  readonly completeDays: number;
  readonly providerGapDays: number;
  readonly unresolvedDays: number;
  readonly firstUnresolvedDate: string | null;
  readonly lastUnresolvedDate: string | null;
}

/**
 * Range-scoped eligibility: a day is usable only when strict coverage is complete or the day is a
 * classified provider omission, which is excluded rather than repaired.
 */
export function assessCoverageReadiness(input: {
  tradingDays: readonly string[];
  coverage: readonly {
    tradingDate: string;
    expectedBars: number | null;
    storedBars: number | null;
  }[];
  providerGapDates: readonly string[];
}): InstrumentCoverageReadiness {
  const coverageByDate = new Map(
    input.coverage.map((row) => [row.tradingDate, row]),
  );
  const providerGaps = new Set(input.providerGapDates);

  let completeDays = 0;
  let providerGapDays = 0;
  let unresolvedDays = 0;
  let firstUnresolvedDate: string | null = null;
  let lastUnresolvedDate: string | null = null;

  for (const tradingDate of input.tradingDays) {
    const row = coverageByDate.get(tradingDate);
    const complete =
      row !== undefined &&
      row.expectedBars !== null &&
      row.expectedBars > 0 &&
      row.storedBars === row.expectedBars;
    if (complete) {
      completeDays += 1;
      continue;
    }
    if (providerGaps.has(tradingDate)) {
      providerGapDays += 1;
      continue;
    }
    unresolvedDays += 1;
    if (firstUnresolvedDate === null) firstUnresolvedDate = tradingDate;
    lastUnresolvedDate = tradingDate;
  }

  const tradingDays = input.tradingDays.length;
  const hasEvidence = coverageByDate.size > 0 || providerGaps.size > 0;
  const status: InstrumentReadinessStatus =
    !hasEvidence
      ? 'no_data'
      : unresolvedDays > 0
        ? 'incomplete'
        : providerGapDays > 0
          ? 'eligible_with_provider_gaps'
          : 'eligible';

  return {
    status,
    tradingDays,
    completeDays,
    providerGapDays,
    unresolvedDays,
    firstUnresolvedDate,
    lastUnresolvedDate,
  };
}
