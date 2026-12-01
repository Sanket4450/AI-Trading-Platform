import {
  DISPLAY_LOCALE,
  DISPLAY_TIME_ZONE,
  MISSING_VALUE,
} from './format.constants.js';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/;

function validDate(value: Date | null | undefined): Date | undefined {
  return value && !Number.isNaN(value.getTime()) ? value : undefined;
}

/** Local calendar date at noon, so a time-zone offset cannot move it to the previous day. */
export function atNoonDate(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12);
}

/** Parses a `yyyy-mm-dd` value at local noon; undefined when the text is not a date. */
export function parseIsoDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  return new Date(year, month - 1, day, 12);
}

/** Formats a local calendar date as `yyyy-mm-dd`, the value every date filter posts. */
export function toIsoDate(value: Date | null | undefined): string {
  const date = validDate(value);
  if (!date) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Short local date for compact filter triggers: "12 Sep". */
export function formatShortDate(value: Date | null | undefined): string {
  const date = validDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { month: 'short', day: 'numeric' }).format(date);
}

/** Full local calendar date for form triggers: "12 Sep 2026". */
export function formatLocalDate(value: Date | null | undefined): string {
  const date = validDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** Local date and time for form triggers, matching the value the operator picked. */
export function formatLocalDateTime(value: Date | null | undefined): string {
  const date = validDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

/** Formats a local `Date` as a `datetime-local` value: `yyyy-mm-ddThh:mm`. */
export function toLocalDateTimeValue(value: Date | null | undefined): string {
  const date = validDate(value);
  if (!date) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}T${hours}:${minutes}`;
}

/** Parses a `datetime-local` value in the browser's time zone; undefined when invalid. */
export function parseLocalDateTimeValue(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const match = LOCAL_DATE_TIME_PATTERN.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  if (hours > 23 || minutes > 59) return undefined;
  return new Date(year, month - 1, day, hours, minutes);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return MISSING_VALUE;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: DISPLAY_TIME_ZONE,
  }).format(date);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return MISSING_VALUE;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    dateStyle: 'medium',
    timeZone: DISPLAY_TIME_ZONE,
  }).format(date);
}

export function formatMoney(value: string | number | null | undefined, currency = 'INR'): string {
  if (value === null || value === undefined || value === '') return MISSING_VALUE;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value);
  return new Intl.NumberFormat(DISPLAY_LOCALE, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatNumber(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return MISSING_VALUE;
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  return new Intl.NumberFormat(DISPLAY_LOCALE, { maximumFractionDigits: 4 }).format(number);
}

/** Compact operator-facing duration: 850 ms, 12 s, 2m 14s, 1h 03m. */
export function formatDuration(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return MISSING_VALUE;
  if (value < 1000) return `${Math.round(value)} ms`;
  if (value < 60_000) {
    const seconds = value / 1000;
    return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
  }
  const totalSeconds = Math.round(value / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes}m ${String(totalSeconds % 60).padStart(2, '0')}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${String(minutes % 60).padStart(2, '0')}m`;
}

/** 24-hour clock in IST, used by the timestamped job timeline. */
export function formatClock(value: string | Date | null | undefined): string {
  if (!value) return MISSING_VALUE;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: DISPLAY_TIME_ZONE,
  }).format(date);
}

export function formatFraction(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return MISSING_VALUE;
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  return `${(number * 100).toFixed(2)}%`;
}

export function prettyJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}
