import type { JobError } from './observability.types.js';

export function toJobError(error: unknown): JobError {
  if (error && typeof error === 'object' && 'message' in error) {
    const candidate = error as { code?: unknown; message?: unknown; retryable?: unknown };
    if (typeof candidate.message === 'string') {
      return {
        code: typeof candidate.code === 'string' ? candidate.code : 'job_failed',
        message: candidate.message,
        retryable: typeof candidate.retryable === 'boolean' ? candidate.retryable : undefined,
      };
    }
  }
  if (typeof error === 'string' && error.length > 0) {
    return { code: 'job_failed', message: error };
  }
  return { code: 'job_failed', message: 'Job failed' };
}
