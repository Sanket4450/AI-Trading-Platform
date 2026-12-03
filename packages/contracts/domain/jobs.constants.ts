import { QUEUES } from './queues.constants.js';
import type { JobDefinition, JobEventType, JobName, JobStageDefinition, JobStatus } from './jobs.types.js';

/** Database status vocabulary. `retrying` is gone: a retried BullMQ job returns to `queued`. */
export const JOB_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'partially_failed',
  'cancelled',
] as const satisfies readonly JobStatus[];

/** BullMQ state to ledger status. Documented once here and mirrored in docs/operations/job-ledger.md. */
export const BULLMQ_STATUS_MAP: Record<string, JobStatus> = {
  waiting: 'queued',
  delayed: 'queued',
  prioritized: 'queued',
  'waiting-children': 'queued',
  active: 'running',
  completed: 'succeeded',
  failed: 'failed',
};

/** Event vocabulary. `stage` says where; `type` says what happened there. */
export const JOB_EVENT_TYPES = [
  'entered',
  'progress',
  'completed',
  'failed',
  'skipped',
  'warning',
] as const satisfies readonly JobEventType[];

const stage = (key: string, quantified = false): JobStageDefinition => ({ key, quantified });

/**
 * Single source of truth for every BullMQ job. A job that is not listed here is not a queue
 * job and must not have a `job_runs` row.
 */
export const JOB_DEFINITIONS = {
  'instrument-sync': {
    queueName: QUEUES.historicalData,
    jobType: 'ingestion',
    stages: [stage('fetch'), stage('normalize'), stage('persist'), stage('finalize')],
  },
  'calendar-sync': {
    queueName: QUEUES.historicalData,
    jobType: 'ingestion',
    stages: [stage('fixture'), stage('reconcile'), stage('finalize')],
  },
  'historical-backfill': {
    queueName: QUEUES.historicalData,
    jobType: 'ingestion',
    stages: [stage('prepare'), stage('chunks', true), stage('finalize')],
  },
  'historical-finalize': {
    queueName: QUEUES.historicalData,
    jobType: 'ingestion',
    stages: [stage('prepare'), stage('repair', true), stage('refresh')],
  },
  'intraday-sync': {
    queueName: QUEUES.historicalData,
    jobType: 'ingestion',
    stages: [stage('prepare'), stage('instruments', true), stage('finalize')],
  },
  'coverage-recompute': {
    queueName: QUEUES.historicalData,
    jobType: 'ingestion',
    stages: [stage('prepare'), stage('instruments', true), stage('finalize')],
  },
  'coverage-rebuild': {
    queueName: QUEUES.historicalData,
    jobType: 'maintenance',
    stages: [stage('clear'), stage('instruments', true), stage('finalize')],
  },
  'quality-scan': {
    queueName: QUEUES.historicalData,
    jobType: 'ingestion',
    stages: [stage('scan', true), stage('stale'), stage('finalize')],
  },
  'ingestion-reconcile': {
    queueName: QUEUES.historicalData,
    jobType: 'ingestion',
    stages: [stage('sweep', true), stage('issues'), stage('finalize')],
  },
  'refresh-materialized-view': {
    queueName: QUEUES.maintenance,
    jobType: 'maintenance',
    stages: [stage('refresh')],
  },
  'ensure-partitions': {
    queueName: QUEUES.maintenance,
    jobType: 'maintenance',
    stages: [stage('ensure')],
  },
  'strategy-evaluation': {
    queueName: QUEUES.strategyEvaluation,
    jobType: 'research',
    stages: [stage('prepare'), stage('evaluate', true), stage('finalize')],
  },
  'backtest-execution': {
    queueName: QUEUES.backtestExecution,
    jobType: 'research',
    stages: [stage('prepare'), stage('windows', true), stage('finalize')],
  },
} as const satisfies Record<JobName, JobDefinition>;

export const JOB_NAMES = Object.keys(JOB_DEFINITIONS) as JobName[];

/** Every stage key used by any job; the database checks events against this list. */
export const JOB_STAGES = [
  ...new Set(Object.values(JOB_DEFINITIONS).flatMap((job) => job.stages.map((item) => item.key))),
] as string[];

/** Redis channel the worker publishes to and the API gateway subscribes to. */
export const JOB_EVENTS_CHANNEL = 'ai-trading:job-events';
