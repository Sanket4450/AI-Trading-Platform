import type { ExternalApiOutcome, ExternalApiScope } from './external-apis.types.js';

/** Database status vocabulary. `retrying` is gone: a retried BullMQ job returns to `queued`. */
export type JobStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'partially_failed'
  | 'cancelled';

/** Event vocabulary. `stage` says where; `type` says what happened there. */
export type JobEventType =
  | 'entered'
  | 'progress'
  | 'completed'
  | 'failed'
  | 'skipped'
  | 'warning';

export interface JobStageDefinition {
  /** Stable stage key stored on every event. */
  key: string;
  /** True when the stage reports a `completed`/`total` pair through `progress` events. */
  quantified: boolean;
}

export interface JobDefinition {
  queueName: string;
  jobType: 'ingestion' | 'maintenance' | 'research';
  stages: JobStageDefinition[];
}

export type JobName =
  | 'instrument-sync'
  | 'calendar-sync'
  | 'historical-backfill'
  | 'historical-finalize'
  | 'intraday-sync'
  | 'coverage-recompute'
  | 'coverage-rebuild'
  | 'quality-scan'
  | 'ingestion-reconcile'
  | 'refresh-materialized-view'
  | 'ensure-partitions'
  | 'strategy-evaluation'
  | 'backtest-execution';

export interface JobRunBroadcast {
  id: string;
  jobName: string;
  queueName: string;
  status: string;
  instrumentId: string | null;
  attempt: number;
  maxAttempts: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  result: Record<string, unknown> | null;
  error: Record<string, unknown> | null;
}

export interface JobEventBroadcast {
  id: number;
  jobRunId: string;
  stage: string;
  type: JobEventType;
  occurredAt: string;
  data: Record<string, unknown>;
}

export interface ApiCallBroadcast {
  id: number;
  jobRunId: string | null;
  startedAt: string;
  latencyMs: number;
  service: string;
  operation: string;
  instrumentId: string | null;
  requestScope: ExternalApiScope;
  statusCode: number | null;
  outcome: ExternalApiOutcome;
  errorBody: string | null;
}

export type JobBroadcast =
  | { type: 'run'; run: JobRunBroadcast }
  | { type: 'event'; event: JobEventBroadcast }
  | { type: 'calls'; calls: ApiCallBroadcast[] };
