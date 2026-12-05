import Link from 'next/link';
import { AlertTriangle, FlaskConical, LineChart as LineChartIcon } from 'lucide-react';
import { apiFetch, getSession } from '@/lib/api';
import type { Paginated } from '@ai-trading/contracts';
import {
  backLinkFor,
  detailHref,
  formatDate,
  formatDateTime,
  formatClock,
  formatFraction,
  formatMoney,
  formatNumber,
  label,
  readLimit,
  readOffset,
} from '@ai-trading/contracts';
import {
  backtestMetricUnit,
  formatBacktestMetricValue,
  type BacktestEquityPoint,
  type BacktestMetricKey,
  type BacktestOrderIntent,
  type BacktestPromotionReview,
  type BacktestRunDetail,
  type BacktestTrade,
  type BacktestWindow,
} from '@ai-trading/contracts/backtesting';
import { PageMeta } from '@/components/shell/page-meta';
import { DetailHeader } from '@/components/dashboard/detail-header';
import { StatCard, StatGrid } from '@/components/dashboard/stat-card';
import { SectionCard } from '@/components/dashboard/section-card';
import { TableCard } from '@/components/dashboard/table-card';
import { TableSummary } from '@/components/dashboard/table-summary';
import {
  TableActionLink,
  TableActions,
  TableRefreshButton,
} from '@/components/dashboard/table-actions';
import { FilterSelect, TableFilters } from '@/components/dashboard/table-filters';
import { EmptyState } from '@/components/dashboard/empty-state';
import { Pagination } from '@/components/dashboard/pagination';
import { PageSizeSelect } from '@/components/dashboard/page-size-select';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { KeyValueGrid } from '@/components/dashboard/key-value-grid';
import { JsonBlock } from '@/components/dashboard/json-block';
import { LiveJobRefresh } from '@/components/dashboard/live-job-refresh';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { BacktestTabs, type BacktestTab } from '@/features/backtesting/components/backtest-tabs';
import { BacktestEquityChart } from '@/features/backtesting/components/backtest-equity-chart';
import { CancelBacktestDialog } from './cancel-backtest-dialog';
import { PromotionConfirmDialog } from './promotion-confirm-dialog';

const TAB_KEYS: readonly BacktestTab[] = [
  'overview',
  'windows',
  'trades',
  'intents',
  'promotion',
  'configuration',
];

function firstString(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

function activeTab(value: string | string[] | undefined): BacktestTab {
  const candidate = firstString(value);
  return (TAB_KEYS as readonly string[]).includes(candidate)
    ? (candidate as BacktestTab)
    : 'overview';
}

function metricValue(window: BacktestWindow | undefined, key: BacktestMetricKey): number | null {
  return window?.metrics?.[key] ?? null;
}

function metricText(window: BacktestWindow | undefined, key: BacktestMetricKey): string {
  return formatBacktestMetricValue(metricValue(window, key), backtestMetricUnit(key));
}

function gateValue(key: string, value: number | null): string {
  if (value === null) return '—';
  if (key === 'max_drawdown' || key === 'walk_forward_consistency') return formatFraction(value);
  if (key === 'net_expectancy' || key === 'slippage_stress') return formatMoney(value);
  return formatNumber(value);
}

function windowSelectOptions(windows: readonly BacktestWindow[]) {
  return windows.map((window) => ({
    value: window.id,
    label: `${label(window.windowType)} · ${window.fromDate} → ${window.toDate}`,
  }));
}

export default async function BacktestDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    tab?: string | string[];
    from?: string | string[];
    chartWindow?: string | string[];
    tradeWindow?: string | string[];
    intentWindow?: string | string[];
    intentStatus?: string | string[];
    intentType?: string | string[];
    tradeOffset?: string | string[];
    intentOffset?: string | string[];
    limit?: string | string[];
  }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const back = backLinkFor(query.from, '/backtests');
  const tab = activeTab(query.tab);
  const limit = readLimit(query.limit);
  const tradeOffset = readOffset(query.tradeOffset);
  const intentOffset = readOffset(query.intentOffset);
  const base = `/backtests/${id}`;

  const [run, reviews, session] = await Promise.all([
    apiFetch<BacktestRunDetail>(base),
    apiFetch<BacktestPromotionReview[]>(`${base}/promotion-reviews`),
    getSession(),
  ]);

  const defaultChartWindow =
    run.windows.find((window) => window.windowType === 'holdout') ??
    run.windows.find((window) => window.windowType === 'validation') ??
    run.windows.find((window) => window.status === 'completed') ??
    run.windows[0];
  const chartWindow =
    run.windows.find((window) => window.id === firstString(query.chartWindow)) ??
    defaultChartWindow ??
    null;

  const tradeQuery = new URLSearchParams({
    limit: String(limit),
    offset: String(tradeOffset),
  });
  if (firstString(query.tradeWindow)) tradeQuery.set('windowId', firstString(query.tradeWindow));

  const intentQuery = new URLSearchParams({
    limit: String(limit),
    offset: String(intentOffset),
  });
  if (firstString(query.intentWindow)) intentQuery.set('windowId', firstString(query.intentWindow));
  if (firstString(query.intentStatus)) intentQuery.set('status', firstString(query.intentStatus));
  if (firstString(query.intentType)) intentQuery.set('intentType', firstString(query.intentType));

  const [equity, trades, intents] = await Promise.all([
    tab === 'overview' && chartWindow
      ? apiFetch<BacktestEquityPoint[]>(`${base}/equity?windowId=${chartWindow.id}`)
      : Promise.resolve([] as BacktestEquityPoint[]),
    tab === 'trades'
      ? apiFetch<Paginated<BacktestTrade>>(`${base}/trades?${tradeQuery.toString()}`)
      : Promise.resolve(null),
    tab === 'intents'
      ? apiFetch<Paginated<BacktestOrderIntent>>(`${base}/intents?${intentQuery.toString()}`)
      : Promise.resolve(null),
  ]);

  const holdout = run.windows.find((window) => window.windowType === 'holdout');
  const validation = run.windows.find((window) => window.windowType === 'validation');
  const isAdmin = session.user.role === 'admin';
  const isActive = run.status === 'queued' || run.status === 'running';
  const currentHref = tab === 'overview' ? base : `${base}?tab=${encodeURIComponent(tab)}`;
  const returnUrl = detailHref(
    currentHref,
    typeof query.from === 'string' ? query.from : back.href,
  );
  const errorMessage =
    typeof run.error?.message === 'string' ? run.error.message : 'The run failed';
  const universeBasis = run.universeSnapshot?.basis ?? 'current_constituents';
  const exclusions = run.windows.flatMap((window) =>
    (window.parameters.instrumentExclusions ?? []).map((exclusion) => ({
      ...exclusion,
      windowType: window.windowType,
    })),
  );

  function chartHref(windowId: string) {
    const next = new URLSearchParams();
    if (typeof query.from === 'string') next.set('from', query.from);
    next.set('chartWindow', windowId);
    return `${base}?${next.toString()}`;
  }

  return (
    <div>
      <PageMeta
        title={`${run.strategyCode} v${run.version} · Backtest`}
        description="Simulated fills, equity, trades, intents and promotion gates for this research run."
      />
      <LiveJobRefresh />
      <DetailHeader
        back={back}
        badges={
          <>
            <Badge variant="outline">
              {run.strategyCode} v{run.version}
            </Badge>
            <Badge variant="outline">{run.mode === 'suite' ? 'Suite' : 'Single'}</Badge>
            <StatusBadge status={run.status} />
          </>
        }
        meta={`${run.datasetFrom} → ${run.datasetTo}`}
        links={
          run.jobRunId
            ? [{ href: `/jobs/${run.jobRunId}`, label: 'Open job ledger for the stage rail' }]
            : []
        }
        actions={
          <>
            {isAdmin && isActive ? <CancelBacktestDialog run={run} returnUrl={returnUrl} /> : null}
            <TableRefreshButton label="Refresh run" />
          </>
        }
      />

      <div className="border-info/30 bg-info-soft text-info mb-4 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs">
        <FlaskConical className="mt-0.5 size-4 shrink-0" />
        <p>
          R4 historical replay with simulated fills, costs and slippage. No order route exists and
          no broker write was made. Every window is an independent equity path from the same initial
          capital.
        </p>
      </div>

      <SectionCard
        title={`${run.strategyCode} ${run.mode} · ${run.datasetFrom} → ${run.datasetTo}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>
              {run.strategyCode} · v{run.version} · {run.codeRef}
            </span>
            <Badge variant="outline">{run.suiteVersion ?? 'custom range'}</Badge>
            <Badge variant="outline">{run.costModelVersion}</Badge>
            <Badge variant="outline">{run.slippageModelVersion}</Badge>
          </span>
        }
      >
        <KeyValueGrid
          columns={4}
          items={[
            { label: 'Initial capital', value: formatMoney(run.initialCapital) },
            {
              label: 'Windows',
              value: `${formatNumber(run.windowsCompleted ?? 0)} / ${formatNumber(run.windowsTotal ?? 0)} completed`,
            },
            { label: 'Created', value: formatDateTime(run.createdAt) },
            { label: 'Finished', value: formatDateTime(run.finishedAt) },
            {
              label: 'Parameter config',
              value: `v${run.configurations.parameters.version} · ${run.configurations.parameters.payloadHash.slice(0, 12)}…`,
            },
            {
              label: 'Risk config',
              value: run.configurations.risk
                ? `v${run.configurations.risk.version} · ${run.configurations.risk.payloadHash.slice(0, 12)}…`
                : 'Missing',
            },
            {
              label: 'Cost config',
              value: run.configurations.cost
                ? `v${run.configurations.cost.version} · ${run.configurations.cost.payloadHash.slice(0, 12)}…`
                : 'Missing',
            },
            {
              label: 'Slippage config',
              value: run.configurations.slippage
                ? `v${run.configurations.slippage.version} · ${run.configurations.slippage.payloadHash.slice(0, 12)}…`
                : 'Missing',
            },
          ]}
        />
        <div className="border-warning/30 bg-warning-soft text-warning-strong mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>
            <span className="font-medium">Universe basis: {universeBasis}</span> ·{' '}
            {run.universeSnapshot?.instrumentCount ?? 0} instruments with{' '}
            {run.universeSnapshot?.marketSymbol ?? 'the market index'}. A point-in-time NIFTY 50
            snapshot does not exist, so the historical-constituents promotion gate is blocked until
            an admin waives it with a note.
          </p>
        </div>
        {run.error ? (
          <div className="border-destructive/30 bg-destructive-soft text-destructive mt-3 rounded-lg border p-2 text-xs">
            {errorMessage}
            {run.error.day ? ` · ${run.error.day}` : ''}
          </div>
        ) : null}
      </SectionCard>

      <div className="mt-4">
        <BacktestTabs pathname={base} current={tab} searchParams={query} />
      </div>

      {tab === 'overview' ? (
        <>
          <StatGrid columns={4}>
            <StatCard
              label="Holdout trades"
              value={metricText(holdout, 'trade_count')}
              hint={holdout ? 'Closed round trips' : 'No holdout window in this run'}
              tone="info"
            />
            <StatCard
              label="Holdout expectancy"
              value={metricText(holdout, 'net_expectancy')}
              hint="Net P&L per trade after costs"
              tone="success"
            />
            <StatCard
              label="Holdout profit factor"
              value={metricText(holdout, 'profit_factor')}
              hint="Absent when there is no losing trade"
              tone="highlight"
            />
            <StatCard
              label="Holdout max drawdown"
              value={metricText(holdout, 'max_drawdown_pct')}
              hint="Peak to trough"
              tone="danger"
            />
            <StatCard
              label="Validation trades"
              value={metricText(validation, 'trade_count')}
              hint={validation ? 'Closed round trips' : 'No validation window'}
              tone="info"
            />
            <StatCard
              label="Validation expectancy"
              value={metricText(validation, 'net_expectancy')}
              hint="Net P&L per trade after costs"
              tone="success"
            />
            <StatCard
              label="Validation profit factor"
              value={metricText(validation, 'profit_factor')}
              hint="Absent when there is no losing trade"
              tone="highlight"
            />
            <StatCard
              label="Validation max drawdown"
              value={metricText(validation, 'max_drawdown_pct')}
              hint="Peak to trough"
              tone="danger"
            />
            <StatCard
              label="Run net P&L"
              value={formatBacktestMetricValue(
                run.summaryMetrics.net_pnl,
                backtestMetricUnit('net_pnl'),
              )}
              hint="Base windows pooled; overlapping windows excluded"
              tone="success"
            />
            <StatCard
              label="Fill rate"
              value={formatBacktestMetricValue(
                run.summaryMetrics.fill_rate,
                backtestMetricUnit('fill_rate'),
              )}
              hint="Entry fills / entry attempts"
              tone="info"
            />
            <StatCard
              label="Slippage cost"
              value={formatBacktestMetricValue(
                run.summaryMetrics.slippage_cost,
                backtestMetricUnit('slippage_cost'),
              )}
              hint="Adverse ticks × quantity"
              tone="warning"
            />
            <StatCard
              label="Total costs"
              value={formatBacktestMetricValue(
                run.summaryMetrics.total_costs,
                backtestMetricUnit('total_costs'),
              )}
              hint="Brokerage, STT, exchange, stamp and GST"
              tone="default"
            />
          </StatGrid>

          <SectionCard
            className="mt-4"
            title={`Equity · ${chartWindow ? label(chartWindow.windowType) : 'No window'}`}
            description={
              chartWindow
                ? `${chartWindow.fromDate} → ${chartWindow.toDate} · ${chartWindow.status}`
                : 'This run has no stored windows.'
            }
            toolbar={
              run.windows.length > 1 ? (
                <div className="flex flex-wrap items-center gap-1">
                  {run.windows.map((window) => (
                    <Link
                      key={window.id}
                      href={chartHref(window.id)}
                      scroll={false}
                      className={
                        window.id === chartWindow?.id
                          ? 'bg-primary-soft text-primary-strong border-primary/30 rounded-md border px-2 py-1 text-[11px]'
                          : 'text-muted-foreground hover:bg-muted rounded-md px-2 py-1 text-[11px]'
                      }
                    >
                      {label(window.windowType)}
                    </Link>
                  ))}
                </div>
              ) : undefined
            }
          >
            <BacktestEquityChart
              points={equity.map((point) => ({
                curveDate: point.curveDate,
                equity: point.equity,
                drawdownPct: point.drawdownPct,
              }))}
            />
          </SectionCard>
        </>
      ) : null}

      {tab === 'windows' ? (
        <TableCard
          summary={
            <TableSummary
              items={[
                {
                  label: 'Windows',
                  value: formatNumber(run.windows.length),
                  hint: 'Independent equity paths',
                },
                {
                  label: 'Completed',
                  value: formatNumber(run.windowsCompleted ?? 0),
                  hint: 'Every trading day advanced',
                  tone: 'success',
                },
                {
                  label: 'Skipped / failed',
                  value: `${formatNumber(run.windows.filter((window) => window.status === 'skipped').length)} / ${formatNumber(run.windows.filter((window) => window.status === 'failed').length)}`,
                  hint: 'Readable with the reason',
                  tone: 'warning',
                },
              ]}
            />
          }
          actions={<TableRefreshButton label="Refresh windows" />}
        >
          <Table containerClassName="overflow-auto">
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>Range</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Trades</TableHead>
                <TableHead>Net expectancy</TableHead>
                <TableHead>Profit factor</TableHead>
                <TableHead>Max drawdown</TableHead>
                <TableHead>Stress</TableHead>
                <TableHead>Skipped days</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {run.windows.map((window) => {
                const summary = window.summary as { skippedDays?: number };
                return (
                  <TableRow key={window.id}>
                    <TableCell>
                      <Badge variant="outline">{label(window.windowType)}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {window.fromDate} → {window.toDate}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={window.status} />
                    </TableCell>
                    <TableCell>{metricText(window, 'trade_count')}</TableCell>
                    <TableCell>{metricText(window, 'net_expectancy')}</TableCell>
                    <TableCell>{metricText(window, 'profit_factor')}</TableCell>
                    <TableCell>{metricText(window, 'max_drawdown_pct')}</TableCell>
                    <TableCell>
                      {formatNumber(
                        Number(
                          (window.parameters as { slippageMultiplier?: number })
                            .slippageMultiplier ?? 1,
                        ),
                      )}
                      x
                    </TableCell>
                    <TableCell>{formatNumber(summary.skippedDays ?? 0)}</TableCell>
                    <TableActions>
                      {window.error ? (
                        <span className="text-destructive text-xs">{window.error.code}</span>
                      ) : null}
                      <TableActionLink
                        href={chartHref(window.id)}
                        label="Open equity"
                        icon="view"
                        tone="neutral"
                      />
                    </TableActions>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableCard>
      ) : null}

      {tab === 'trades' && trades ? (
        <TableCard
          summary={
            <TableSummary
              items={[
                {
                  label: 'Closed trades',
                  value: formatNumber(trades.page.total),
                  hint: 'Every row has an exit fill',
                },
                {
                  label: 'Showing',
                  value: formatNumber(trades.items.length),
                  hint: 'This page',
                  tone: 'info',
                },
              ]}
            />
          }
          filters={
            <TableFilters>
              <FilterSelect
                id="tradeWindow"
                name="tradeWindow"
                defaultValue={firstString(query.tradeWindow)}
                options={[{ value: '', label: 'Any window' }, ...windowSelectOptions(run.windows)]}
              />
            </TableFilters>
          }
          actions={<TableRefreshButton label="Refresh trades" />}
          footer={
            <Pagination
              pageSizeControl={
                <PageSizeSelect value={limit} resetKeys={['tradeOffset', 'intentOffset']} />
              }
              page={trades.page}
              itemsCount={trades.items.length}
              pathname={base}
              searchParams={query}
              itemLabel="trades"
              names={{ offset: 'tradeOffset' }}
            />
          }
        >
          {trades.items.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No closed trades"
                description="A trade row is written only after the simulated exit fill."
              />
            </div>
          ) : (
            <Table containerClassName="overflow-auto">
              <TableHeader>
                <TableRow>
                  <TableHead>Window</TableHead>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Entry</TableHead>
                  <TableHead>Exit</TableHead>
                  <TableHead>Qty</TableHead>
                  <TableHead>Entry price</TableHead>
                  <TableHead>Exit price</TableHead>
                  <TableHead>Gross P&amp;L</TableHead>
                  <TableHead>Costs</TableHead>
                  <TableHead>Stop</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Exit reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trades.items.map((trade) => (
                  <TableRow key={trade.id}>
                    <TableCell>
                      <Badge variant="outline">{label(trade.windowType)}</Badge>
                    </TableCell>
                    <TableCell className="font-medium">{trade.symbol}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDate(trade.entryAt)} {formatClock(trade.entryAt)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDate(trade.exitAt)} {formatClock(trade.exitAt)}
                    </TableCell>
                    <TableCell>{formatNumber(trade.quantity)}</TableCell>
                    <TableCell>{formatNumber(trade.entryPrice)}</TableCell>
                    <TableCell>{formatNumber(trade.exitPrice)}</TableCell>
                    <TableCell>{formatMoney(trade.grossPnl)}</TableCell>
                    <TableCell>{formatMoney(trade.costsTotal)}</TableCell>
                    <TableCell>{formatNumber(trade.initialStop)}</TableCell>
                    <TableCell>{formatNumber(trade.target)}</TableCell>
                    <TableCell>{label(trade.exitReason)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TableCard>
      ) : null}

      {tab === 'intents' && intents ? (
        <TableCard
          summary={
            <TableSummary
              items={[
                {
                  label: 'Order intents',
                  value: formatNumber(intents.page.total),
                  hint: 'Filled, unfilled and rejected',
                },
                {
                  label: 'Showing',
                  value: formatNumber(intents.items.length),
                  hint: 'This page',
                  tone: 'info',
                },
              ]}
            />
          }
          filters={
            <TableFilters>
              <FilterSelect
                id="intentWindow"
                name="intentWindow"
                defaultValue={firstString(query.intentWindow)}
                options={[{ value: '', label: 'Any window' }, ...windowSelectOptions(run.windows)]}
              />
              <FilterSelect
                id="intentStatus"
                name="intentStatus"
                defaultValue={firstString(query.intentStatus)}
                options={[
                  { value: '', label: 'Any status' },
                  { value: 'filled', label: 'Filled' },
                  { value: 'unfilled', label: 'Unfilled' },
                  { value: 'cancelled', label: 'Cancelled' },
                  { value: 'rejected', label: 'Rejected' },
                ]}
              />
              <FilterSelect
                id="intentType"
                name="intentType"
                defaultValue={firstString(query.intentType)}
                options={[
                  { value: '', label: 'Any type' },
                  { value: 'entry', label: 'Entry' },
                  { value: 'stop', label: 'Stop' },
                  { value: 'target', label: 'Target' },
                  { value: 'eod', label: 'EOD' },
                ]}
              />
            </TableFilters>
          }
          actions={<TableRefreshButton label="Refresh intents" />}
          footer={
            <Pagination
              page={intents.page}
              itemsCount={intents.items.length}
              pathname={base}
              searchParams={query}
              itemLabel="intents"
              names={{ offset: 'intentOffset' }}
              showPageSize={false}
            />
          }
        >
          {intents.items.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No order intents"
                description="An entry attempt is recorded even when the protection cap or sizing rejects it."
              />
            </div>
          ) : (
            <Table containerClassName="overflow-auto">
              <TableHeader>
                <TableRow>
                  <TableHead>Window</TableHead>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Requested</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Limit</TableHead>
                  <TableHead>Qty</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Fill</TableHead>
                  <TableHead>Slippage ticks</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {intents.items.map((intent) => (
                  <TableRow key={intent.id}>
                    <TableCell>
                      <Badge variant="outline">{label(intent.windowType)}</Badge>
                    </TableCell>
                    <TableCell className="font-medium">{intent.symbol}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDate(intent.requestedAt)} {formatClock(intent.requestedAt)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{label(intent.intentType)}</Badge>
                    </TableCell>
                    <TableCell>{formatNumber(intent.limitPrice)}</TableCell>
                    <TableCell>{formatNumber(intent.quantity)}</TableCell>
                    <TableCell>
                      <StatusBadge status={intent.status} />
                    </TableCell>
                    <TableCell className="text-xs">{label(intent.reasonCode)}</TableCell>
                    <TableCell>{formatNumber(intent.fillPrice)}</TableCell>
                    <TableCell>{formatNumber(intent.slippageTicks)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TableCard>
      ) : null}

      {tab === 'promotion' ? (
        <>
          {reviews.length === 0 ? (
            <EmptyState
              title="No promotion reviews"
              description="Only a suite run writes the five gate reviews; a single run is a research probe."
            />
          ) : (
            <div className="space-y-4">
              {reviews.map((review) => (
                <SectionCard
                  key={review.id}
                  title={`${label(review.reviewType)} review`}
                  description={
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={review.status} />
                      <Badge variant="outline">
                        Recommended: {label(review.results.recommendedStatus)}
                      </Badge>
                      {review.reviewedAt ? (
                        <span>Reviewed {formatDateTime(review.reviewedAt)}</span>
                      ) : null}
                    </span>
                  }
                  actions={
                    isAdmin ? (
                      <PromotionConfirmDialog
                        runId={run.id}
                        review={review}
                        returnUrl={returnUrl}
                      />
                    ) : null
                  }
                >
                  {review.results.holdoutUsage.reused ? (
                    <p className="text-warning mb-3 text-xs">
                      Holdout reuse recorded: {review.results.holdoutUsage.priorHoldoutRuns} prior
                      run{review.results.holdoutUsage.priorHoldoutRuns === 1 ? '' : 's'} · a note is
                      required to pass or waive this review.
                    </p>
                  ) : null}
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Gate</TableHead>
                        <TableHead>Applicable</TableHead>
                        <TableHead>Threshold</TableHead>
                        <TableHead>Observed</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Note</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {review.results.gates.map((gate) => (
                        <TableRow key={gate.key}>
                          <TableCell>
                            <p className="font-medium">{gate.label}</p>
                            <p className="text-muted-foreground font-mono text-[10px]">
                              {gate.key}
                            </p>
                          </TableCell>
                          <TableCell>{gate.applicable ? 'Yes' : 'No'}</TableCell>
                          <TableCell>{gateValue(gate.key, gate.threshold)}</TableCell>
                          <TableCell>{gateValue(gate.key, gate.observed)}</TableCell>
                          <TableCell>
                            <StatusBadge status={gate.status} />
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs">
                            {gate.note ?? '—'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  {review.results.gateWaivers.length > 0 ? (
                    <div className="border-warning/30 bg-warning-soft text-warning-strong mt-3 rounded-lg border p-2 text-xs">
                      <p className="font-medium">Gate waivers are recorded, not passes</p>
                      {review.results.gateWaivers.map((waiver) => (
                        <p key={waiver.gateKey}>
                          {waiver.gateKey} · {waiver.note} · {formatDateTime(waiver.waivedAt)}
                        </p>
                      ))}
                    </div>
                  ) : null}
                  {review.notes ? (
                    <p className="text-muted-foreground mt-3 text-xs">
                      Operator note: {review.notes}
                    </p>
                  ) : null}
                </SectionCard>
              ))}
            </div>
          )}
        </>
      ) : null}

      {tab === 'configuration' ? (
        <div className="space-y-4">
          <SectionCard
            title="Pinned configurations"
            description="Every input that could change later is frozen on the run."
          >
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: 'Parameters',
                  value: `${run.configurations.parameters.scopeKey} v${run.configurations.parameters.version} · ${run.configurations.parameters.payloadHash}`,
                },
                {
                  label: 'Risk',
                  value: run.configurations.risk
                    ? `${run.configurations.risk.scopeKey} v${run.configurations.risk.version} · ${run.configurations.risk.payloadHash}`
                    : 'Missing',
                },
                {
                  label: 'Cost model',
                  value: run.configurations.cost
                    ? `${run.configurations.cost.scopeKey} v${run.configurations.cost.version} · ${run.configurations.cost.payloadHash}`
                    : 'Missing',
                },
                {
                  label: 'Slippage model',
                  value: run.configurations.slippage
                    ? `${run.configurations.slippage.scopeKey} v${run.configurations.slippage.version} · ${run.configurations.slippage.payloadHash}`
                    : 'Missing',
                },
              ]}
            />
          </SectionCard>

          <SectionCard
            title="Universe snapshot"
            description="R4 uses the current sync-target constituents; a point-in-time NIFTY 50 series is not stored."
            actions={
              <Badge variant="outline">
                <LineChartIcon className="size-3" />
                {run.universeSnapshot?.marketSymbol ?? 'Index missing'}
              </Badge>
            }
          >
            <KeyValueGrid
              columns={3}
              items={[
                { label: 'Basis', value: run.universeSnapshot?.basis ?? '—' },
                {
                  label: 'Instruments',
                  value: formatNumber(run.universeSnapshot?.instrumentCount ?? 0),
                },
                {
                  label: 'Market instrument',
                  value: run.universeSnapshot?.marketSymbol ?? '—',
                },
              ]}
            />
            <div className="mt-3">
              <JsonBlock value={run.universe} />
            </div>
          </SectionCard>

          <SectionCard
            title="Corporate-action exclusions"
            description="An unadjustable split, bonus or non-price action excludes the instrument from that window."
          >
            {exclusions.length === 0 ? (
              <p className="text-muted-foreground text-xs">
                No instrument was excluded by a corporate action.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Window</TableHead>
                    <TableHead>Symbol</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Ex-date</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exclusions.map((exclusion) => (
                    <TableRow
                      key={`${exclusion.windowType}:${exclusion.instrumentId}:${exclusion.exDate}`}
                    >
                      <TableCell>
                        <Badge variant="outline">{label(exclusion.windowType)}</Badge>
                      </TableCell>
                      <TableCell>{exclusion.symbol}</TableCell>
                      <TableCell>{label(exclusion.actionType)}</TableCell>
                      <TableCell>{exclusion.exDate}</TableCell>
                      <TableCell>{label(exclusion.reason)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </SectionCard>

          <SectionCard
            title="Run parameters"
            description="Bound and pinned at creation; the worker preserves the estimate and adds suite labels."
          >
            <JsonBlock value={run.parameters} />
          </SectionCard>
        </div>
      ) : null}

      <div className="mt-6 flex justify-end">
        <Button asChild variant="outline" size="sm">
          <Link href={back.href}>Back to backtests</Link>
        </Button>
      </div>
    </div>
  );
}
