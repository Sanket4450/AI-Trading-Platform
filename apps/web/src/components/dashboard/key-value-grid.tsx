import { KEY_VALUE_COLUMN_CLASSES } from '@ai-trading/contracts';
import { TruncatedText } from '@/components/ui/truncated-text';
import { cn } from '@/lib/utils';

export interface KeyValueItem {
  label: string;
  value: React.ReactNode;
  title?: string;
}

/** Shared label/value block for provider state, run details and evidence summaries. */
export function KeyValueGrid({
  items,
  columns = 2,
  className,
}: {
  items: KeyValueItem[];
  columns?: keyof typeof KEY_VALUE_COLUMN_CLASSES;
  className?: string;
}) {
  return (
    <dl className={cn('grid gap-3 text-sm', KEY_VALUE_COLUMN_CLASSES[columns], className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-muted-foreground text-xs">{item.label}</dt>
          <dd className="mt-0.5 min-w-0" title={item.title}>
            {typeof item.value === 'string' || typeof item.value === 'number' ? (
              <TruncatedText tooltip={String(item.value)}>{item.value}</TruncatedText>
            ) : (
              <div className="break-words">{item.value}</div>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
