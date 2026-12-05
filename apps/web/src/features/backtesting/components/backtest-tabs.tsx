import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { RouteSearchParams } from '@ai-trading/contracts';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'windows', label: 'Windows' },
  { key: 'trades', label: 'Trades' },
  { key: 'intents', label: 'Intents' },
  { key: 'promotion', label: 'Promotion' },
  { key: 'configuration', label: 'Configuration' },
] as const;

export type BacktestTab = (typeof TABS)[number]['key'];

export function BacktestTabs({
  pathname,
  current,
  searchParams = {},
}: {
  pathname: string;
  current: BacktestTab;
  searchParams?: RouteSearchParams;
}) {
  return (
    <nav
      aria-label="Backtest sections"
      className="border-border/70 bg-card/40 mb-4 flex flex-wrap gap-1 rounded-xl border p-1"
    >
      {TABS.map((tab) => {
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(searchParams)) {
          if (key === 'tab' || value === undefined) continue;
          for (const entry of Array.isArray(value) ? value : [value]) {
            if (entry !== '') query.append(key, entry);
          }
        }
        if (tab.key !== 'overview') query.set('tab', tab.key);
        const href = query.toString() ? `${pathname}?${query.toString()}` : pathname;

        return (
          <Link
            key={tab.key}
            href={href}
            scroll={false}
            aria-current={current === tab.key ? 'page' : undefined}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
              current === tab.key
                ? 'bg-primary-soft text-primary-strong border-primary/30 border'
                : 'text-muted-foreground hover:bg-muted border border-transparent',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
