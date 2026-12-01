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
