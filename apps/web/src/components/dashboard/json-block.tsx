import { prettyJson } from '@ai-trading/contracts';

export function JsonBlock({ value, className }: { value: unknown; className?: string }) {
  return (
    <pre
      className={`border-border/70 text-muted-foreground bg-background/60 max-h-80 overflow-auto rounded-lg border p-3 text-xs leading-5 ${className ?? ''}`}
    >
      {prettyJson(value)}
    </pre>
  );
}
