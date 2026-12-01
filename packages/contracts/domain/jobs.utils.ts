import {
  JOB_DEFINITIONS,
  JOB_EVENTS_CHANNEL,
  JOB_EVENT_TYPES,
  JOB_NAMES,
  JOB_STAGES,
  JOB_STATUSES,
  BULLMQ_STATUS_MAP,
} from './jobs.constants.js';
import type { JobDefinition, JobName } from './jobs.types.js';

export {
  BULLMQ_STATUS_MAP,
  JOB_DEFINITIONS,
  JOB_EVENTS_CHANNEL,
  JOB_EVENT_TYPES,
  JOB_NAMES,
  JOB_STAGES,
  JOB_STATUSES,
};
export type * from './jobs.types.js';

export function isJobName(value: string): value is JobName {
  return Object.hasOwn(JOB_DEFINITIONS, value);
}

export function jobDefinition(jobName: string): JobDefinition | null {
  return isJobName(jobName) ? JOB_DEFINITIONS[jobName] : null;
}

export function stagesForJob(jobName: string): string[] {
  return jobDefinition(jobName)?.stages.map((item) => item.key) ?? [];
}

export function jobTypeOf(jobName: string): string | null {
  return jobDefinition(jobName)?.jobType ?? null;
}

export function queueNameOf(jobName: string): string | null {
  return jobDefinition(jobName)?.queueName ?? null;
}

export function isQuantifiedStage(jobName: string, stageKey: string): boolean {
  return jobDefinition(jobName)?.stages.some((item) => item.key === stageKey && item.quantified) ?? false;
}
