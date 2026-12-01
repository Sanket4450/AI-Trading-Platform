import type { JobRunSummary } from '../jobs/jobs.types.js';
import type { SystemIssue } from '../issues/issues.types.js';

export interface Overview {
  counts: Record<string, number | string | null>;
  recentJobs: JobRunSummary[];
  openIssues: Array<
    Pick<
      SystemIssue,
      'id' | 'instrumentId' | 'source' | 'kind' | 'severity' | 'symbol' | 'lastSeenAt' | 'payload'
    >
  >;
  latestCoverageDate: string | null;
  coverageByStatus: { status: string; count: number }[];
}
