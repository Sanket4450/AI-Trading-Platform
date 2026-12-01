export const STATUS_TONES: Record<string, string> = {
  Complete: 'border-success/30 bg-success-soft text-success',
  Verifying: 'border-info/30 bg-info-soft text-info',
  Fetching: 'border-info/30 bg-info-soft text-info',
  Queued: 'border-info/30 bg-info-soft text-info',
  Failed: 'border-destructive/30 bg-destructive-soft text-destructive',
  Stopped: 'border-destructive/30 bg-destructive-soft text-destructive',
  'Needs review': 'border-destructive/30 bg-destructive-soft text-destructive',
  Missing: 'border-destructive/30 bg-destructive-soft text-destructive',
  'Gaps · mismatch': 'border-warning/30 bg-warning-soft text-warning-strong',
  Stale: 'border-warning/30 bg-warning-soft text-warning-strong',
};

export const DEFAULT_STATUS_TONE = 'border-muted/30 bg-muted-soft text-muted-foreground';
