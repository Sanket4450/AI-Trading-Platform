import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { InfoTooltip } from '@/components/ui/info-tooltip';
import { TruncatedText } from '@/components/ui/truncated-text';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { cn } from '@/lib/utils';
import { formatDate, label } from '@ai-trading/contracts';
import {
  BACKTEST_WINDOW_ACTIVE_SEGMENT_CLASSES,
  BACKTEST_WINDOW_STATUS_SEGMENT_CLASSES,
  BACKTEST_WINDOW_TYPES,
  placeBacktestWindowTimeline,
  type BacktestWindow,
} from '@ai-trading/contracts/backtesting';

/**
 * Chronological window picker for the equity card. One lane per window type keeps the repeated
 * walk-forward windows readable; each segment opens that window's equity path.
 */
export function BacktestWindowTimeline({
  windows,
  activeWindowId,
  hrefFor,
}: {
  windows: readonly BacktestWindow[];
  activeWindowId: string | null;
  hrefFor: (windowId: string) => string;
}) {
  const span = placeBacktestWindowTimeline(windows);
  if (!span) return null;

  const active = windows.find((window) => window.id === activeWindowId);
  const lanes = BACKTEST_WINDOW_TYPES.map((type) => ({
    type,
    windows: windows.filter((window) => window.windowType === type),
  })).filter((lane) => lane.windows.length > 0);

  return (
    <div className="mb-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {active ? (
          <>
            <Badge variant="outline">{label(active.windowType)}</Badge>
            <span className="text-muted-foreground">
              {formatDate(active.fromDate)} → {formatDate(active.toDate)}
            </span>
            <StatusBadge status={active.status} />
          </>
        ) : null}
        <span className="text-muted-foreground ml-auto text-[11px]">
          Select a segment to change the equity path
        </span>
      </div>

      <div className="space-y-1">
        {lanes.map((lane) => (
          <div key={lane.type} className="grid grid-cols-[6.5rem_1fr] items-center gap-2">
            <TruncatedText
              className="text-muted-foreground text-[11px]"
              tooltip={label(lane.type)}
            >
              {label(lane.type)}
            </TruncatedText>
            <div className="bg-muted/40 relative h-5 overflow-hidden rounded-md">
              {lane.windows.map((window) => {
                const placement = span.placements.find((entry) => entry.id === window.id);
                if (!placement) return null;
                const isActive = window.id === activeWindowId;
                return (
                  <InfoTooltip
                    key={window.id}
                    content={`${label(window.windowType)} · ${window.fromDate} → ${window.toDate} · ${label(window.status)}`}
                  >
                    <Link
                      href={hrefFor(window.id)}
                      scroll={false}
                      aria-label={`${label(window.windowType)} ${window.fromDate} → ${window.toDate}`}
                      aria-current={isActive ? 'true' : undefined}
                      className={cn(
                        'absolute inset-y-0.5 rounded-sm transition-opacity hover:opacity-100',
                        BACKTEST_WINDOW_STATUS_SEGMENT_CLASSES[window.status],
                        isActive ? BACKTEST_WINDOW_ACTIVE_SEGMENT_CLASSES : 'opacity-80',
                      )}
                      style={{
                        left: `${placement.leftPct}%`,
                        width: `${placement.widthPct}%`,
                      }}
                    />
                  </InfoTooltip>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="text-muted-foreground flex justify-between pl-[7.25rem] text-[10px]">
        <span>{formatDate(span.fromDate)}</span>
        <span>{formatDate(span.toDate)}</span>
      </div>
    </div>
  );
}
