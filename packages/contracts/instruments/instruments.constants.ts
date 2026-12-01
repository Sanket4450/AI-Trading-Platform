/** Data-status filter values shown on the instrument list. */
export const DATA_STATUSES = [
  'complete',
  'partial_mismatch',
  'missing',
  'pending',
  'not_applicable',
  'needs_review',
] as const;

export const FETCH_STATUSES = [
  'not_requested',
  'queued',
  'fetching',
  'fetched',
  'partial',
  'failed',
  'cancelled',
  'stale',
] as const;

export const CORPORATE_ACTION_TYPES = [
  'split',
  'bonus',
  'dividend',
  'merger',
  'demerger',
  'rights',
  'symbol_change',
] as const;

export const INSTRUMENT_SEGMENTS = [
  'NSE_EQ',
  'BSE_EQ',
  'NSE_INDEX',
  'BSE_INDEX',
] as const;
