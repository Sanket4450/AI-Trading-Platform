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
