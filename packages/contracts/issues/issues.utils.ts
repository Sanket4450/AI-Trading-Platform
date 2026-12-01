import { formatClock, formatDate, formatDateTime, formatNumber } from '../format/format.utils.js';
import { label } from '../labels/labels.utils.js';
import {
  ENUM_ISSUE_FIELDS,
  INTERNAL_ISSUE_FIELDS,
  ISSUE_DATE_ONLY_PATTERN,
  ISSUE_DESCRIPTIONS,
  ISSUE_FALLBACK_DESCRIPTION,
  ISSUE_FIELD_LABELS,
  ISSUE_TIMESTAMP_PATTERN,
} from './issues.constants.js';
import type { IssueGapRun, IssuePreview } from './issues.types.js';

export function issueDescription(kind: string): string {
  return ISSUE_DESCRIPTIONS[kind] ?? ISSUE_FALLBACK_DESCRIPTION;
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

function isDateOnly(value: string): boolean {
  return ISSUE_DATE_ONLY_PATTERN.test(value);
}

function isTimestamp(value: string): boolean {
  return ISSUE_TIMESTAMP_PATTERN.test(value) && !Number.isNaN(Date.parse(value));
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

export function issueFieldLabel(key: string): string {
  return ISSUE_FIELD_LABELS[key] ?? label(key);
}

export function isInternalIssueField(key: string): boolean {
  return INTERNAL_ISSUE_FIELDS.has(key);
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
    if (ENUM_ISSUE_FIELDS.has(key)) return label(value);
    return value;
  }
  return JSON.stringify(value) ?? '—';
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
