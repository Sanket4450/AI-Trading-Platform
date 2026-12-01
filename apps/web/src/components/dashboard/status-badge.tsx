import { Badge } from '@/components/ui/badge';
import { BADGE_TONE_CLASSES, label } from '@ai-trading/contracts';
import { cn } from '@/lib/utils';

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn(BADGE_TONE_CLASSES[status] ?? '')}>
      {label(status)}
    </Badge>
  );
}
