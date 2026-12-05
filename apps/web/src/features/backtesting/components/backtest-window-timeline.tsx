import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { InfoTooltip } from '@/components/ui/info-tooltip';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { cn } from '@/lib/utils';
import { formatDate, label } from '@ai-trading/contracts';
import {
  BACKTEST_WINDOW_STATUS_DOT_CLASSES,
  BACKTEST_WINDOW_TYPES,
  type BacktestWindow,
} from '@ai-trading/contracts/backtesting';

/**
 * Window picker for the equity card. Each type gets its own row of date pills so repeated
 * walk-forward windows stay readable without tiny positioned segments.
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
  if (windows.length === 0) return null;

  const active = windows.find((window) => window.id === activeWindowId);
  const lanes = BACKTEST_WINDOW_TYPES.map((type) => ({
    type,
    windows: windows.filter((window) => window.windowType === type),
  })).filter((lane) => lane.windows.length > 0);

  return (
    <div className="mb-4 space-y-3">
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
          Select a window to change the equity path
        </span>
      </div>

      <div className="space-y-2">
        {lanes.map((lane) => (
          <div
            key={lane.type}
            className="grid gap-1.5 sm:grid-cols-[7.5rem_1fr] sm:items-start sm:gap-3"
          >
            <div className="flex items-baseline gap-1.5 sm:pt-1">
              <span className="text-muted-foreground text-[11px] font-medium uppercase tracking-wide">
                {label(lane.type)}
              </span>
              <span className="text-muted-foreground/70 text-[10px]">{lane.windows.length}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {lane.windows.map((window) => {
                const isActive = window.id === activeWindowId;
                return (
                  <InfoTooltip
                    key={window.id}
                    content={`${label(window.windowType)} · ${formatDate(window.fromDate)} → ${formatDate(window.toDate)} · ${label(window.status)}`}
                  >
                    <Link
                      href={hrefFor(window.id)}
                      scroll={false}
                      aria-current={isActive ? 'true' : undefined}
                      aria-label={`${label(window.windowType)} ${formatDate(window.fromDate)} → ${formatDate(window.toDate)}, ${label(window.status)}`}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] transition-colors duration-200 ease-out',
                        'focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2',
                        isActive
                          ? 'border-primary bg-primary/15 text-foreground'
                          : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:bg-primary/10 hover:text-foreground',
                      )}
                    >
                      <span
                        className={cn(
                          'size-1.5 shrink-0 rounded-full',
                          BACKTEST_WINDOW_STATUS_DOT_CLASSES[window.status],
                        )}
                      />
                      <span className="whitespace-nowrap">
                        {formatDate(window.fromDate)} – {formatDate(window.toDate)}
                      </span>
                    </Link>
                  </InfoTooltip>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
