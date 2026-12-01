/** AES-256-GCM envelope used for stored provider credentials. */
export const CREDENTIAL_ALGORITHM = 'aes-256-gcm';
export const CREDENTIAL_ENVELOPE_VERSION = 1;
export const CREDENTIAL_NONCE_BYTES = 12;
export const CREDENTIAL_TAG_BYTES = 16;

/** Statuses after which a tracked job run can no longer change. */
export const TERMINAL_JOB_STATUSES = new Set([
  'succeeded',
  'failed',
  'partially_failed',
  'cancelled',
]);

/** Event types that close a stage. */
export const CLOSED_JOB_EVENT_TYPES = new Set(['completed', 'failed', 'skipped']);

/** Statuses after which a strategy evaluation run can no longer change. */
export const TERMINAL_EVALUATION_STATUSES = new Set(['completed', 'failed', 'cancelled']);

/** Upper bound on a single research evaluation window. */
export const MAX_EVALUATION_DAYS = 750;

export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
