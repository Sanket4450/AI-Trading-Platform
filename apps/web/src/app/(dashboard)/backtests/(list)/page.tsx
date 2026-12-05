import { apiFetch, getSession } from '@/lib/api';
import type {
  ConfigurationVersion,
  Paginated,
  Strategy,
  StrategyDetail,
} from '@ai-trading/contracts';
import { formatDateTime, formatNumber, label, readLimit, readOffset } from '@ai-trading/contracts';
import { detailHref, originHref } from '@ai-trading/contracts';
import type { BacktestRun, BacktestRunSummary } from '@ai-trading/contracts/backtesting';
import { TableCard } from '@/components/dashboard/table-card';
import { TableSummary } from '@/components/dashboard/table-summary';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { EmptyState } from '@/components/dashboard/empty-state';
import { DateRangeFilter, FilterSelect, TableFilters } from '@/components/dashboard/table-filters';
import {
  TableActionLink,
  TableActions,
  TableRefreshButton,
} from '@/components/dashboard/table-actions';
import { PageSizeSelect } from '@/components/dashboard/page-size-select';
import { Pagination } from '@/components/dashboard/pagination';
import { LiveJobRefresh } from '@/components/dashboard/live-job-refresh';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { NewBacktestDialog } from './new-backtest-dialog';

function configOptions(page: Paginated<ConfigurationVersion>) {
  return page.items.map((config) => ({
    id: config.id,
    label: `${config.scopeKey} v${config.version} · ${label(config.configType)}`,
  }));
}

export default async function BacktestsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    mode?: string;
    strategyVersionId?: string;
    from?: string;
    to?: string;
    limit?: string | string[];
    offset?: string | string[];
    error?: string;
  }>;
}) {
  const params = await searchParams;
  const limit = readLimit(params.limit);
  const offset = readOffset(params.offset);
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (params.status) query.set('status', params.status);
  if (params.mode) query.set('mode', params.mode);
  if (params.strategyVersionId) query.set('strategyVersionId', params.strategyVersionId);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);

  const filterQuery = new URLSearchParams(query);
  filterQuery.delete('limit');
  filterQuery.delete('offset');

  const [
    runs,
    summary,
    strategies,
    parameterConfigs,
    riskConfigs,
    costConfigs,
    slippageConfigs,
    session,
  ] = await Promise.all([
    apiFetch<Paginated<BacktestRun>>(`/backtests?${query.toString()}`),
    apiFetch<BacktestRunSummary>(`/backtests/summary?${filterQuery.toString()}`),
    apiFetch<Paginated<Strategy>>('/strategies?limit=100'),
    apiFetch<Paginated<ConfigurationVersion>>('/configuration?configType=strategy&limit=100'),
    apiFetch<Paginated<ConfigurationVersion>>('/configuration?configType=risk&limit=100'),
    apiFetch<Paginated<ConfigurationVersion>>('/configuration?configType=cost_model&limit=100'),
    apiFetch<Paginated<ConfigurationVersion>>('/configuration?configType=slippage_model&limit=100'),
    getSession(),
  ]);

  const details = await Promise.all(
    strategies.items.map((strategy) => apiFetch<StrategyDetail>(`/strategies/${strategy.id}`)),
  );
  const versions = details.flatMap((strategy) =>
    strategy.versions
      .filter(
        (version) =>
          (version.status === 'active' || version.status === 'validated') &&
          version.runtimeStatus === 'registered',
      )
      .map((version) => ({
        id: version.id,
        label: `${strategy.code} v${version.version} · ${version.codeRef}`,
        strategyId: strategy.id,
      })),
  );

  const from = originHref('/backtests', params);
  const isAdmin = session.user.role === 'admin';
  const hasFilters = Boolean(
    params.status || params.mode || params.strategyVersionId || params.from || params.to,
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <LiveJobRefresh />
      <TableCard
        className="min-h-0 flex-1"
        summary={
          <TableSummary
            items={[
              { label: 'Total runs', value: formatNumber(summary.total), hint: 'Filtered' },
              {
                label: 'Queued / running',
                value: `${formatNumber(summary.queued)} / ${formatNumber(summary.running)}`,
                hint: 'Active',
                tone: 'info',
              },
              {
                label: 'Completed',
                value: formatNumber(summary.completed),
                hint: 'Finished cleanly',
                tone: 'success',
              },
              {
                label: 'Failed / cancelled',
                value: `${formatNumber(summary.failed)} / ${formatNumber(summary.cancelled)}`,
                hint: 'Terminal without completion',
                tone: summary.failed > 0 ? 'danger' : 'default',
              },
            ]}
          />
        }
        filters={
          <TableFilters>
            <FilterSelect
              id="status"
              name="status"
              defaultValue={params.status ?? ''}
              options={[
                { value: '', label: 'Any status' },
                { value: 'queued', label: 'Queued' },
                { value: 'running', label: 'Running' },
                { value: 'completed', label: 'Completed' },
                { value: 'failed', label: 'Failed' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
            <FilterSelect
              id="mode"
              name="mode"
              defaultValue={params.mode ?? ''}
              options={[
                { value: '', label: 'Any mode' },
                { value: 'suite', label: 'Suite' },
                { value: 'single', label: 'Single' },
              ]}
            />
            <FilterSelect
              id="strategyVersionId"
              name="strategyVersionId"
              defaultValue={params.strategyVersionId ?? ''}
              options={[
                { value: '', label: 'Any version' },
                ...versions.map((version) => ({ value: version.id, label: version.label })),
              ]}
            />
            <DateRangeFilter
              fromName="from"
              toName="to"
              defaultFrom={params.from}
              defaultTo={params.to}
            />
          </TableFilters>
        }
        actions={
          <>
            <TableRefreshButton />
            {isAdmin ? (
              <NewBacktestDialog
                versions={versions}
                parameterConfigs={configOptions(parameterConfigs)}
                riskConfigs={configOptions(riskConfigs)}
                costConfigs={configOptions(costConfigs)}
                slippageConfigs={configOptions(slippageConfigs)}
              />
            ) : null}
          </>
        }
        footer={
          <Pagination
            pageSizeControl={<PageSizeSelect value={limit} />}
            page={runs.page}
            itemsCount={runs.items.length}
            pathname="/backtests"
            searchParams={params}
            itemLabel="runs"
          />
        }
      >
        {runs.items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title={hasFilters ? 'No runs for these filters' : 'No backtests yet'}
              description={
                hasFilters
                  ? 'Clear the filters or start a new run.'
                  : 'Create a suite or single run to replay the strategy against stored candles.'
              }
            />
          </div>
        ) : (
          <Table containerClassName="h-full overflow-auto">
            <TableHeader className="bg-card sticky top-0 z-10">
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Strategy / version</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Dataset</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Windows</TableHead>
                <TableHead>Created</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.items.map((run) => (
                <TableRow key={run.id}>
                  <TableCell>
                    <p className="font-medium">{run.name}</p>
                    <p className="text-muted-foreground font-mono text-[11px]">
                      {run.suiteVersion ?? 'custom'}
                    </p>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">v{run.version}</Badge>
                      <span className="text-muted-foreground max-w-48 truncate text-xs">
                        {run.codeRef}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{run.mode === 'suite' ? 'Suite' : 'Single'}</Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {run.datasetFrom} → {run.datasetTo}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={run.status} />
                  </TableCell>
                  <TableCell>
                    {formatNumber(run.windowsCompleted ?? 0)} /{' '}
                    {formatNumber(run.windowsTotal ?? 0)}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {formatDateTime(run.createdAt)}
                  </TableCell>
                  <TableActions>
                    <TableActionLink
                      href={detailHref(`/backtests/${run.id}`, from)}
                      label="View run"
                    />
                    {run.jobRunId ? (
                      <TableActionLink
                        href={detailHref(`/jobs/${run.jobRunId}`, from)}
                        label="View job ledger"
                        icon="refresh"
                        tone="neutral"
                      />
                    ) : null}
                  </TableActions>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TableCard>
    </div>
  );
}
