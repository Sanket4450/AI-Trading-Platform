import { Badge } from '@/components/ui/badge';
import { label } from '@/lib/labels';
import { cn } from '@/lib/utils';

const styles: Record<string, string> = {
  healthy: 'border-success/30 bg-success-soft text-success',
  ok: 'border-success/30 bg-success-soft text-success',
  complete: 'border-success/30 bg-success-soft text-success',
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

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn(styles[status] ?? '')}>
      {label(status)}
    </Badge>
  );
}
