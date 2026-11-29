import { formatClock, formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { label } from '@/lib/labels';
import type { SystemIssue } from '@/lib/types';

/** Fields every issue surface carries; the dialog reads the canonical row by id. */
export type IssuePreview = Pick<SystemIssue, 'id' | 'source' | 'kind' | 'severity' | 'symbol'>;

/** Compact row shape returned by the overview and instrument detail endpoints. */
export type IssueSummaryRow = IssuePreview &
  Pick<SystemIssue, 'lastSeenAt' | 'payload'> & {
    occurrenceCount?: number;
  };

/** Short explanation shown under the dialog title; the chips already carry source and scope. */
const ISSUE_DESCRIPTIONS: Record<string, string> = {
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

export function issueDescription(kind: string): string {
  return (
    ISSUE_DESCRIPTIONS[kind] ??
    'An active data problem is recorded for this scope and needs review.'
  );
}

/** Trims a full row to what the dialog needs, keeping large payloads off the client until open. */
export function issuePreview(issue: IssuePreview): IssuePreview {
  return {
    id: issue.id,
    source: issue.source,
    kind: issue.kind,
    severity: issue.severity,
    symbol: issue.symbol,
  };
}

/** Reads the common, type-specific payload keys without assuming one shape. */
export function asRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function isDateOnly(value: string): boolean {
  return DATE_ONLY.test(value);
}

function isTimestamp(value: string): boolean {
  return ISO_TIMESTAMP.test(value) && !Number.isNaN(Date.parse(value));
}

function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return null;
}

function formatDateOrTime(value: string): string {
  if (isDateOnly(value)) return formatDate(value);
  if (isTimestamp(value)) return formatDateTime(value);
  return value;
}

function formatRange(start: string, end: string): string {
  if (isDateOnly(start) && isDateOnly(end)) {
    return start === end ? formatDate(start) : `${formatDate(start)} – ${formatDate(end)}`;
  }
  if (isTimestamp(start) && isTimestamp(end)) {
    return formatDate(start) === formatDate(end)
      ? `${formatDate(start)} · ${formatClock(start)}–${formatClock(end)}`
      : `${formatDateTime(start)} – ${formatDateTime(end)}`;
  }
  return `${formatDateOrTime(start)} – ${formatDateOrTime(end)}`;
}

/** A readable affected period for tables and the dialog overview. */
export function issueWindow(payload: Record<string, unknown>): string | null {
  const window = asRecord(payload.window);
  if (window && typeof window.from === 'string' && typeof window.to === 'string') {
    return formatRange(window.from, window.to);
  }

  const tradingDate =
    typeof payload.tradingDate === 'string' ? payload.tradingDate : null;
  const start = firstString(
    payload.windowStart,
    payload.sessionOpen,
    payload.from,
    payload.start,
  );
  const end = firstString(
    payload.windowEnd,
    payload.sessionClose,
    payload.to,
    payload.end,
  );

  if (tradingDate) {
    if (start && end && isTimestamp(start) && isTimestamp(end)) {
      return `${formatDate(tradingDate)} · ${formatClock(start)}–${formatClock(end)}`;
    }
    return formatDate(tradingDate);
  }
  if (start && end) return formatRange(start, end);
  if (start) return formatDateOrTime(start);
  return null;
}

/** The provider error message, without leaking internal classification codes. */
export function issueError(payload: Record<string, unknown>): string | null {
  if (typeof payload.error === 'string' && payload.error.length > 0) {
    return payload.error;
  }
  const error = asRecord(payload.error);
  if (!error) return null;
  if (typeof error.message === 'string' && error.message.length > 0) {
    return error.message;
  }
  const parts = [error.kind, error.code].filter(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );
  return parts.length > 0 ? parts.join(' · ') : null;
}

const INTERNAL_FIELDS = new Set([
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

const ENUM_FIELDS = new Set([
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

const ISSUE_FIELD_LABELS: Record<string, string> = {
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

export function issueFieldLabel(key: string): string {
  return ISSUE_FIELD_LABELS[key] ?? label(key);
}

export function isInternalIssueField(key: string): boolean {
  return INTERNAL_FIELDS.has(key);
}

/** Formats a scalar field value in operator terms: IST times, minutes, percentages and yes/no. */
export function formatIssueScalar(key: string, value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    if (key === 'minutes' || key.endsWith('Minutes')) return `${formatNumber(value)} min`;
    if (key.endsWith('Hours')) return `${formatNumber(value)} h`;
    if (key.endsWith('Seconds')) return `${formatNumber(value)} s`;
    if (key.endsWith('Pct')) return `${formatNumber(value)}%`;
    if (key.endsWith('Factor')) return `${formatNumber(value)}×`;
    return formatNumber(value);
  }
  if (typeof value === 'string') {
    if (isDateOnly(value)) return formatDate(value);
    if (isTimestamp(value)) return formatDateTime(value);
    if (ENUM_FIELDS.has(key)) return label(value);
    return value;
  }
  return JSON.stringify(value) ?? '—';
}

export interface IssueGapRun {
  start: string;
  end: string;
  minutes: number;
}

export function isGapRunList(value: unknown): value is IssueGapRun[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => {
      const record = asRecord(item);
      return (
        record !== null &&
        typeof record.start === 'string' &&
        typeof record.end === 'string' &&
        typeof record.minutes === 'number'
      );
    })
  );
}

/** Keeps raw tuples, hashes and arbitrary structures out of the readable field list. */
export function isRenderableIssueField(key: string, value: unknown): boolean {
  if (isInternalIssueField(key)) return false;
  if (value === null || typeof value !== 'object') return true;
  if (Array.isArray(value)) {
    return (
      value.length > 0 &&
      (value.every((item) => typeof item === 'string') || isGapRunList(value))
    );
  }
  const record = asRecord(value);
  return record !== null && Object.keys(record).length > 0;
}
