import type { StatGridColumns, StatTone, TableActionTone } from './ui.types.js';

export const STAT_TONE_CLASSES: Record<StatTone, string> = {
  default: 'text-foreground',
  muted: 'text-muted-foreground',
  success: 'text-success',
  info: 'text-info',
  warning: 'text-warning-strong',
  danger: 'text-destructive',
  highlight: 'text-highlight',
};

export const STAT_GRID_COLUMN_CLASSES: Record<StatGridColumns, string> = {
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-2 xl:grid-cols-3',
  4: 'sm:grid-cols-2 xl:grid-cols-4',
  5: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
};

export const KEY_VALUE_COLUMN_CLASSES = {
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-2 xl:grid-cols-3',
  4: 'sm:grid-cols-2 xl:grid-cols-4',
} as const;

export const TABLE_ACTION_TONE_CLASSES: Record<TableActionTone, string> = {
  view: 'text-info hover:bg-info/10 hover:text-info',
  edit: 'text-warning-strong hover:bg-warning/10 hover:text-warning-strong',
  refresh: 'text-success hover:bg-success/10 hover:text-success',
  destructive: 'text-destructive hover:bg-destructive/10 hover:text-destructive',
  neutral: 'text-muted-foreground hover:bg-muted hover:text-foreground',
};

export const BADGE_TONE_CLASSES: Record<string, string> = {
  healthy: 'border-success/30 bg-success-soft text-success',
  ok: 'border-success/30 bg-success-soft text-success',
  complete: 'border-success/30 bg-success-soft text-success',
  completed: 'border-success/30 bg-success-soft text-success',
  succeeded: 'border-success/30 bg-success-soft text-success',
  fetched: 'border-success/30 bg-success-soft text-success',
  active: 'border-success/30 bg-success-soft text-success',
  open: 'border-warning/30 bg-warning-soft text-warning-strong',
  partial: 'border-warning/30 bg-warning-soft text-warning-strong',
  partial_mismatch: 'border-warning/30 bg-warning-soft text-warning-strong',
  needs_review: 'border-destructive/30 bg-destructive-soft text-destructive',
  degraded: 'border-warning/30 bg-warning-soft text-warning-strong',
  running: 'border-info/30 bg-info-soft text-info',
  fetching: 'border-info/30 bg-info-soft text-info',
  queued: 'border-info/30 bg-info-soft text-info',
  verifying: 'border-info/30 bg-info-soft text-info',
  pending: 'border-info/30 bg-info-soft text-info',
  draft: 'border-info/30 bg-info-soft text-info',
  single: 'border-info/30 bg-info-soft text-info',
  suite: 'border-primary/30 bg-primary-soft text-primary-strong',
  passed: 'border-success/30 bg-success-soft text-success',
  not_evaluated: 'border-muted/30 bg-muted-soft text-muted-foreground',
  skipped: 'border-muted/30 bg-muted-soft text-muted-foreground',
  waived: 'border-warning/30 bg-warning-soft text-warning-strong',
  blocked: 'border-warning/30 bg-warning-soft text-warning-strong',
  missing: 'border-destructive/30 bg-destructive-soft text-destructive',
  failed: 'border-destructive/30 bg-destructive-soft text-destructive',
  cancelled: 'border-destructive/30 bg-destructive-soft text-destructive',
  unhealthy: 'border-destructive/30 bg-destructive-soft text-destructive',
  critical: 'border-destructive/30 bg-destructive-soft text-destructive',
  stale: 'border-warning/30 bg-warning-soft text-warning-strong',
  not_requested: 'border-muted/30 bg-muted-soft text-muted-foreground',
  not_applicable: 'border-muted/30 bg-muted-soft text-muted-foreground',
  warning: 'border-warning/30 bg-warning-soft text-warning-strong',
  info: 'border-info/30 bg-info-soft text-info',
};

export const TOAST_SUCCESS_FLAGS: Record<string, string> = {
  created: 'Configuration version created.',
  bound: 'Binding saved.',
  saved: 'Setting saved and audited.',
  queued:
    'Request queued. It moves through Queued, Fetching and Verifying before its status settles.',
  cancelled: 'Cancellation recorded. The in-flight chunk finishes cleanly.',
  recomputed: 'Status recompute queued.',
  ack: 'Quality issue updated and audited.',
  versionCreated: 'Strategy draft version created.',
  credentialSaved: 'Credential encrypted and stored.',
  evaluationCreated: 'Evaluation queued. The run detail tracks its progress.',
  backtestCreated: 'Backtest queued. The run detail tracks every window.',
  backtestCancelled: 'Cancellation recorded. Completed windows stay readable.',
  promotionConfirmed: 'Promotion review updated and audited.',
  evaluationCancelled: 'Evaluation cancelled. Completed days remain readable.',
};

export const TOAST_FLAGS = ['error', ...Object.keys(TOAST_SUCCESS_FLAGS)] as const;

export const SELECT_EMPTY_VALUE = '__empty__';

/** Quick date-range presets offered by the shared table filter on every page. */
export const DATE_RANGE_PRESET_DAYS = [7, 30] as const;

/** Zero-padded hour and minute options for the shared date-time picker. */
export const PICKER_HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) =>
  String(hour).padStart(2, '0'),
);
export const PICKER_MINUTE_OPTIONS = Array.from({ length: 60 }, (_, minute) =>
  String(minute).padStart(2, '0'),
);

export const MODE_EXPLANATIONS: Record<string, string> = {
  offline: 'Offline mode. No provider network calls, broker writes or order routes.',
  research: 'Research mode. Read-only ingestion and validation; no order routes exist.',
  backtesting: 'Backtesting mode. Historical replay only; no live orders.',
  paper: 'Paper mode. Simulated execution only; no broker orders are sent.',
  live: 'Live mode. Controlled broker execution is enabled.',
};

/** Coalesces burst socket events into one refresh of a live view. */
export const LIVE_REFRESH_MS = 800;
export const REFRESH_COALESCE_MS = 500;

/** Matches the job timeline panels. */
export const JOB_PANEL_HEIGHT_CLASSES = {
  min: 'min-h-[320px]',
  max: 'max-h-[560px]',
} as const;

export const EVENT_TYPE_DOT_CLASSES: Record<string, string> = {
  failed: 'bg-destructive',
  warning: 'bg-warning',
  completed: 'bg-success',
  skipped: 'bg-muted-foreground',
  entered: 'bg-info',
  progress: 'bg-info',
};

export const EVENT_TYPE_TEXT_CLASSES: Record<string, string> = {
  failed: 'text-destructive',
  warning: 'text-warning-strong',
};

export const STAGE_TONE_CLASSES: Record<string, string> = {
  succeeded: 'border-success/40 bg-success-soft text-success',
  running: 'border-info/50 bg-info-soft text-info',
  failed: 'border-destructive/50 bg-destructive-soft text-destructive',
  skipped: 'border-border/70 bg-muted-soft text-muted-foreground',
  pending: 'border-border/60 bg-background/40 text-muted-foreground',
};

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const LOGIN_TIMEOUT_MS = 10_000;

export const CREDENTIAL_TYPES = [
  'api_key',
  'api_secret',
  'access_token',
  'refresh_token',
  'totp_secret',
] as const;
