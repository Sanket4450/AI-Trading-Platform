/**
 * Provider-neutral contracts shared by ingestion, coverage and the operator
 * surface. The adapter converts Upstox tuples into RawCandle; nothing below
 * this package knows an Upstox key.
 */

export type CandleUnit = 'minutes' | 'hours' | 'days' | 'weeks' | 'months';

export type RawCandle = readonly [
  timestamp: string,
  open: number,
  high: number,
  low: number,
  close: number,
  volume: number,
  openInterest?: number,
];

export interface NormalizedCandle {
  instrumentId: string;
  candleStart: Date;
  tradingDate: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  sourceProviderId: string;
  rawPayloadId: string;
  isFinal: boolean;
}

export interface NormalizationContext {
  instrumentId: string;
  sourceProviderId: string;
  rawPayloadId: string;
  session: SessionWindow | null;
  isFinal: boolean;
}

export type NormalizationResult =
  { ok: true; row: NormalizedCandle } | { ok: false; error: string; reason: QualityReason };

export type QualityReason =
  | 'invalid_timestamp'
  | 'non_minute_timestamp'
  | 'invalid_number'
  | 'invalid_price'
  | 'invalid_ohlc'
  | 'negative_volume'
  | 'outside_session'
  | 'non_trading_day'
  | 'duplicate_timestamp';

export interface SessionBreak {
  start: Date;
  end: Date;
}

export interface SessionWindow {
  exchangeId: string;
  exchangeCode: string;
  tradingDate: string;
  open: Date;
  close: Date;
  /** Intraday suspensions excluded from expected minutes, such as the DR-site break. */
  breaks: readonly SessionBreak[];
  expectedMinutes: number;
  isSpecial: boolean;
}

export interface CalendarSessionRow {
  exchangeId: string;
  exchangeCode?: string;
  tradingDate: string;
  isTradingDay: boolean;
  sessionOpen: Date | null;
  sessionClose: Date | null;
  sessionBreaks?: readonly { start: Date | string; end: Date | string }[] | null;
  description?: string | null;
}

export interface GapRun {
  start: Date;
  end: Date;
  minutes: number;
}

export type CoverageStatus = 'complete' | 'partial' | 'missing';

export interface CoverageVerdict {
  expectedBars: number;
  storedBars: number;
  missingBarCount: number;
  gapRunCount: number;
  maxGapMinutes: number;
  status: CoverageStatus;
  details: Record<string, unknown>;
}

export type FetchStatus =
  | 'not_requested'
  | 'queued'
  | 'fetching'
  | 'fetched'
  | 'partial'
  | 'failed'
  | 'cancelled'
  | 'stale';

export type DataStatus =
  | 'complete'
  | 'partial_mismatch'
  | 'missing'
  | 'pending'
  | 'not_applicable'
  | 'needs_review';

export interface MonthChunk {
  index: number;
  from: string;
  to: string;
}

export interface BackfillScope {
  instrumentIds: string[];
  from: string;
  to: string;
  mode: 'missing_only' | 'force';
}

export interface BackfillPreview {
  instrumentCount: number;
  sessionCount: number;
  monthCount: number;
  requestCount: number;
  estimatedBars: number;
  estimatedBytes: number;
  skippedMonths: number;
  months: MonthChunk[];
}

export interface QualityRule {
  ruleId: string;
  issueType: string;
  dimension: 'completeness' | 'validity' | 'consistency' | 'reference' | 'timeliness';
  defaultSeverity: 'info' | 'warning' | 'critical';
  description: string;
  blocksPreflightWhenCritical: boolean;
}

export interface SystemIssueFinding {
  source: string;
  kind: string;
  severity: 'info' | 'warning' | 'critical';
  providerId: string | null;
  instrumentId: string | null;
  scope: Record<string, unknown>;
  payload: Record<string, unknown>;
  dedupeKey: string;
}

export interface InstrumentStatusCounters {
  expectedDays: number;
  completeDays: number;
  partialDays: number;
  missingDays: number;
  /** Critical findings that still need action; a classified permanent omission is excluded. */
  openCriticalIssues: number;
}


export type DisplayStatus =
  | 'Failed'
  | 'Stopped'
  | 'Fetching'
  | 'Queued'
  | 'Verifying'
  | 'Needs review'
  | 'Missing'
  | 'Gaps · mismatch'
  | 'Stale'
  | 'Not applicable'
  | 'Complete'
  | 'Not fetched';


export interface CandleValidation {
  ok: boolean;
  reason?: QualityReason;
  error?: string;
}


export interface DedupeResult {
  rows: NormalizedCandle[];
  duplicates: { timestamp: Date; kept: NormalizedCandle; dropped: NormalizedCandle }[];
}


export type CorporateActionGapClassification =
  | 'unconfirmed_action'
  | 'market_move'
  | 'unexplained_move';

