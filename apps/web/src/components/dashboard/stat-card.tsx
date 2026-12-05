import { Card, CardContent } from '@/components/ui/card';
import { TruncatedText } from '@/components/ui/truncated-text';
import {
  STAT_GRID_COLUMN_CLASSES,
  STAT_TONE_CLASSES,
  type StatGridColumns,
  type StatTone,
} from '@ai-trading/contracts';
import { cn } from '@/lib/utils';


export function StatCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: StatTone;
}) {
  return (
    <Card size="sm" className="border-border/70 bg-card/60">
      <CardContent>
        <p className="text-muted-foreground text-[10px] font-medium uppercase tracking-[0.16em]">
          {label}
        </p>
        <p
          className={cn(
            'mt-1 text-xl font-semibold leading-none tracking-tight',
            STAT_TONE_CLASSES[tone],
          )}
        >
          {value}
        </p>
        {hint ? (
          <TruncatedText
            className="text-muted-foreground mt-1 text-[11px]"
            tooltip={hint}
          >
            {hint}
          </TruncatedText>
        ) : null}
      </CardContent>
    </Card>
  );
}


/** Keeps every page's summary row on the same compact rhythm. */
export function StatGrid({
  columns = 4,
  className,
  children,
}: {
  columns?: StatGridColumns;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('grid auto-rows-fr gap-3', STAT_GRID_COLUMN_CLASSES[columns], className)}>
      {children}
    </div>
  );
}
