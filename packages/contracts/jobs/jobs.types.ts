import type { Paginated, PaginationMeta } from '../domain/index.js';

export interface JobRunSummary {
  id: string;
  jobName: string;
  status: string;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

export interface JobStats {
  running: number;
  failed24h: number;
  succeeded24h: number;
  p95DurationMs: number;
}

export interface JobEvent {
  id: number;
  occurredAt: string;
  stage: string;
  type: string;
  data: Record<string, unknown>;
}

export interface JobProgress {
  stage: string;
  stageIndex: number;
  stageTotal: number;
  completed: number | null;
  total: number | null;
}

export interface JobRun {
  id: string;
  jobName: string;
  queueName: string;
  jobType: string;
  status: string;
  instrumentId: string | null;
  attempt: number;
  maxAttempts: number;
  payload?: Record<string, unknown>;
  result?: Record<string, unknown> | null;
  error: Record<string, unknown> | null;
  durationMs: number | null;
  latestEvent: JobEvent | null;
  progress: JobProgress | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export type JobListResponse = Paginated<JobRun>;

export interface JobStage {
  key: string;
  status: string;
  quantified: boolean;
  completed: number | null;
  total: number | null;
  enteredAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
}

export interface JobDetail {
  run: JobRun;
  /** Resolved from the instrument master; null for runs without an instrument. */
  instrument: { symbol: string; name: string } | null;
  stages: JobStage[];
  events: JobEvent[];
  eventsPage: PaginationMeta;
  progress: JobProgress | null;
}
