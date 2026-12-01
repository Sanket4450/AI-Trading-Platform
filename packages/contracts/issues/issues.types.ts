export interface SystemIssue {
  id: string;
  source: string;
  kind: string;
  severity: string;
  providerId: string | null;
  providerCode: string | null;
  instrumentId: string | null;
  symbol: string | null;
  scope: 'instrument' | 'provider' | 'system';
  dedupeKey: string;
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  payload: Record<string, unknown>;
}

export interface IssueSummary {
  total: number;
  critical: number;
  instrumentScoped: number;
  providerScoped: number;
}

/** Fields every issue surface carries; the dialog reads the canonical row by id. */
export type IssuePreview = Pick<SystemIssue, 'id' | 'source' | 'kind' | 'severity' | 'symbol'>;

/** Compact row shape returned by the overview and instrument detail endpoints. */
export type IssueSummaryRow = IssuePreview &
  Pick<SystemIssue, 'lastSeenAt' | 'payload'> & {
    occurrenceCount?: number;
  };

export interface IssueGapRun {
  start: string;
  end: string;
  minutes: number;
}
