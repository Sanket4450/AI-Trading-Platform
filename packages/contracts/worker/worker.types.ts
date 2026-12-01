export type IssueSource = 'ingestion' | 'validation' | 'reconciliation' | 'manual';

export interface RecordIssueInput {
  ruleId: string;
  severity: 'info' | 'warning' | 'critical';
  source: IssueSource;
  providerId: string | null;
  instrumentId: string | null;
  scope: Record<string, unknown>;
  payload: Record<string, unknown>;
}

export interface ChunkInput {
  jobRunId: string;
  providerId: string;
  instrumentId: string;
  externalKey: string;
  from: string;
  to: string;
  chunkIndex: number;
  chunkCount: number;
  mode: 'missing_only' | 'force';
}

export interface RecoveredQueuedJob {
  id: string;
  jobName: string;
  instrumentId: string | null;
  createdAt: Date;
  status: 'succeeded' | 'failed';
  /** BullMQ state at sweep time; `missing` when the queue held no entry for the run. */
  queueState: string;
}
