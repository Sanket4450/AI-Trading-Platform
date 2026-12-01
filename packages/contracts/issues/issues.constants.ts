/** Short explanation shown under the dialog title; the chips already carry source and scope. */
export const ISSUE_DESCRIPTIONS: Record<string, string> = {
  coverage_shortfall:
    'No minute bars are stored for this trading day, so the session is treated as missing.',
  missing_bar: 'At least one expected one-minute bar is absent from this trading session.',
  gap: 'Consecutive one-minute bars are missing, leaving a hole in this session.',
  partial_bar: 'The latest bar in this session is still forming and is not final.',
  calendar_mismatch:
    'Stored bars or session timings do not match the reviewed trading calendar.',
  invalid_ohlc: 'A price bar was rejected because its open, high, low and close are not valid.',
  schema_invalid: 'The provider response did not match the expected candle format.',
  duplicate_bar:
    'The same one-minute timestamp arrived more than once with different values.',
  outlier: 'A price or volume extreme looks inconsistent with the rest of the day.',
  tick_size_mismatch: 'Some prices do not line up with this instrument’s tick size.',
  provider_revision: 'A refetch changed a bar that was already marked final.',
  mapping_missing:
    'This instrument has no primary provider mapping, so its data cannot be fetched.',
  unsupported_instrument: 'Some instruments are outside the supported trading universe.',
  corporate_action_mismatch:
    'A price jump is larger than the index move and may be an unconfirmed corporate action.',
  stale_ingestion:
    'No successful data refresh has completed within the expected freshness window.',
  stale_job: 'A data job stopped reporting before it finished and was recovered.',
  stale_coverage: 'The coverage summary is older than the latest stored bar for this day.',
  duplicate_mapping: 'More than one primary provider mapping points to this instrument.',
  candle_fetch_failed:
    'A provider request for candles failed, so this window is not covered yet.',
  provider_gap:
    'The provider repeatedly returned a short day, so the remaining bars are treated as a provider omission.',
  schedule_stale: 'A scheduled data job has not completed within its freshness window.',
  instrument_missing: 'The instrument is missing from the reference catalog.',
};

export const ISSUE_FALLBACK_DESCRIPTION =
  'An active data problem is recorded for this scope and needs review.';

/** Payload keys that are evidence plumbing and never shown as readable fields. */
export const INTERNAL_ISSUE_FIELDS = new Set([
  'ruleId',
  'rawPayloadId',
  'dedupeKey',
  'fingerprint',
  'tuple',
  'probeInstrumentId',
  'jobRunId',
  'check',
  'evidence',
]);

/** Payload keys whose string values are codes that should be humanized. */
export const ENUM_ISSUE_FIELDS = new Set([
  'reason',
  'classification',
  'kind',
  'status',
  'queueState',
  'jobName',
  'indexSymbol',
  'source',
  'mode',
  'expected',
  'observed',
]);

export const ISSUE_FIELD_LABELS: Record<string, string> = {
  expectedBars: 'Expected bars',
  storedBars: 'Stored bars',
  missingBars: 'Missing bars',
  missingBarCount: 'Missing bars',
  gapRunCount: 'Missing stretches',
  maxGapMinutes: 'Largest gap',
  partialBars: 'Incomplete bars',
  misalignedBars: 'Misaligned bars',
  tickSize: 'Tick size',
  observedGranularity: 'Observed price step',
  tickSizeSuspected: 'Tick size looks incorrect',
  windowStart: 'Session opens',
  windowEnd: 'Session closes',
  sessionOpen: 'Session opens',
  sessionClose: 'Session closes',
  firstBarAt: 'First stored bar',
  lastBarAt: 'Last stored bar',
  firstBar: 'First stored bar',
  lastBar: 'Last stored bar',
  candleStart: 'Bar time',
  previousDate: 'Previous trading date',
  previousClose: 'Previous close',
  impliedFactor: 'Price ratio',
  matchedActionFactor: 'Matched action ratio',
  stockGapPct: 'Stock move',
  indexGapPct: 'Index move',
  excessGapPct: 'Move beyond index',
  indexSymbol: 'Index',
  primaryMappings: 'Primary mappings',
  candleUpdatedAt: 'Bars last updated',
  computedAt: 'Coverage calculated',
  lastFinishedAt: 'Last completed',
  lastSuccessAt: 'Last successful refresh',
  ageHours: 'Time since last run',
  thresholdHours: 'Allowed age',
  jobName: 'Job',
  queueState: 'Queue state',
  chunkIndex: 'Chunk number',
  chunkCount: 'Chunks in run',
  retryable: 'Can retry',
  retryAfterSeconds: 'Retry after',
  classification: 'Classification',
  note: 'What this means',
  description: 'Description',
  message: 'Message',
  runs: 'Missing stretches',
  expected: 'Expected',
  observed: 'Observed',
  repair: 'Repair attempt',
  attempts: 'Repair attempts',
  identicalRefetch: 'Identical refetch',
  consecutiveIdentical: 'Identical refetches in a row',
  kept: 'Bar kept',
  dropped: 'Bar dropped',
  old: 'Existing bar',
  incoming: 'Refetched bar',
  bars: 'Bars returned',
  sample: 'Example bar times',
};

export const SEVERITY_OPTIONS = [
  { value: '', label: 'All severities' },
  { value: 'critical', label: 'Critical' },
  { value: 'warning', label: 'Warning' },
  { value: 'info', label: 'Info' },
] as const;

export const SOURCE_OPTIONS = [
  { value: '', label: 'All sources' },
  { value: 'ingestion', label: 'Ingestion' },
  { value: 'validation', label: 'Validation' },
  { value: 'reconciliation', label: 'Reconciliation' },
  { value: 'manual', label: 'Manual' },
] as const;

export const SCOPE_OPTIONS = [
  { value: '', label: 'All scopes' },
  { value: 'instrument', label: 'Instrument' },
  { value: 'provider', label: 'Provider' },
  { value: 'system', label: 'System' },
] as const;

export const KIND_OPTIONS = [
  { value: '', label: 'All kinds' },
  { value: 'candle_fetch_failed', label: 'Candle fetch failed' },
  { value: 'missing_bar', label: 'Missing bar' },
  { value: 'gap', label: 'Gap' },
  { value: 'coverage_shortfall', label: 'Coverage shortfall' },
  { value: 'partial_bar', label: 'Partial bar' },
  { value: 'calendar_mismatch', label: 'Calendar mismatch' },
  { value: 'invalid_ohlc', label: 'Invalid OHLC' },
  { value: 'schema_invalid', label: 'Schema invalid' },
  { value: 'duplicate_bar', label: 'Duplicate bar' },
  { value: 'tick_size_mismatch', label: 'Tick size mismatch' },
  { value: 'provider_revision', label: 'Provider revision' },
] as const;

/** Payload keys that get their own grouped presentation above the readable field list. */
export const GROUPED_ISSUE_KEYS = new Set([
  'expected',
  'observed',
  'unknown',
  'error',
  'window',
  'from',
  'to',
  'tradingDate',
  'windowStart',
  'windowEnd',
  'sessionOpen',
  'sessionClose',
]);

/** Date-only and ISO timestamp shapes used by issue payload inspection. */
export const ISSUE_DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const ISSUE_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
