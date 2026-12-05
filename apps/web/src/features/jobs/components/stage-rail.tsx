import type { JobStage } from '@ai-trading/contracts';
import { formatClock, formatDuration, formatNumber } from '@ai-trading/contracts';
import { label } from '@ai-trading/contracts';
import { STAGE_TONE_CLASSES } from '@ai-trading/contracts';
import { TruncatedText } from '@/components/ui/truncated-text';
import { cn } from '@/lib/utils';

/** Ordered rail of a job run's fixed stages, including stages not reached yet. */
export function StageRail({ stages }: { stages: JobStage[] }) {
  if (stages.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        This job has no declared stages.
      </p>
    );
  }

  return (
    <ol className="flex flex-col gap-2 lg:flex-row">
      {stages.map((stage, index) => {
        const tone = STAGE_TONE_CLASSES[stage.status] ?? STAGE_TONE_CLASSES.pending;
        const reached = stage.status !== 'pending';

        return (
          <li key={stage.key} className="min-w-0 flex-1">
            <div className={cn('h-full rounded-lg border p-3', tone)}>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold',
                    reached ? 'border-current' : 'border-border text-muted-foreground',
                  )}
                >
                  {index + 1}
                </span>
                <TruncatedText className="text-xs font-medium" tooltip={label(stage.key)}>
                  {label(stage.key)}
                </TruncatedText>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-[0.14em]">
                  {label(stage.status)}
                </span>
                <span className="font-mono text-[10px] opacity-80">
                  {stage.durationMs === null ? '—' : formatDuration(stage.durationMs)}
                </span>
              </div>
              {stage.quantified && stage.completed !== null ? (
                <p className="mt-1 font-mono text-[10px] opacity-80">
                  {formatNumber(stage.completed)}
                  {stage.total === null ? '' : ` / ${formatNumber(stage.total)}`}
                </p>
              ) : null}
              {stage.enteredAt ? (
                <p className="mt-1 font-mono text-[10px] opacity-70">
                  {formatClock(stage.enteredAt)} → {formatClock(stage.completedAt)}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
