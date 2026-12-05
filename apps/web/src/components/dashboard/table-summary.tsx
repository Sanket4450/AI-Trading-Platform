import { STAT_TONE_CLASSES, type StatTone } from '@ai-trading/contracts';
import { TruncatedText } from '@/components/ui/truncated-text';
import { cn } from '@/lib/utils';

export interface TableSummaryItem {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: StatTone;
}

/** Compact, card-less metric strip that sits at the top-left of a table. */
export function TableSummary({
  items,
  className,
}: {
  items: readonly TableSummaryItem[];
  className?: string;
}) {
  return (
    <dl className={cn('flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5', className)}>
      {items.map((item, index) => (
        <div
          key={item.label}
          className={cn('flex min-w-0 flex-col', index > 0 && 'border-border/60 border-l pl-4')}
        >
          <dt className="text-muted-foreground text-[9px] font-medium uppercase tracking-[0.16em]">
            {item.label}
          </dt>
          <dd
            className={cn(
              'min-w-0 text-sm font-semibold leading-tight tracking-tight',
              STAT_TONE_CLASSES[item.tone ?? 'default'],
            )}
          >
            <TruncatedText
              tooltip={
                typeof item.value === 'string'
                  ? item.hint
                    ? `${item.value} · ${item.hint}`
                    : item.value
                  : item.hint
              }
            >
              {item.value}
            </TruncatedText>
          </dd>
        </div>
      ))}
    </dl>
  );
}
