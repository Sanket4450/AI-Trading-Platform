import { apiFetch } from '@/lib/api';
import type { IssueSummary, Paginated, SystemIssue } from '@ai-trading/contracts';
import {
  KIND_OPTIONS,
  SCOPE_OPTIONS,
  SEVERITY_OPTIONS,
  SOURCE_OPTIONS,
} from '@ai-trading/contracts';
import { formatDateTime, formatNumber } from '@ai-trading/contracts';
import { label } from '@ai-trading/contracts';
import { originHref } from '@ai-trading/contracts';
import { readCursorValue, readLimit } from '@ai-trading/contracts';
import { issuePreview, issueWindow } from '@ai-trading/contracts';
import { IssueDialog } from '@/features/issues/components/issue-dialog';
import { TableCard } from '@/components/dashboard/table-card';
import { TableSummary } from '@/components/dashboard/table-summary';
import { EmptyState } from '@/components/dashboard/empty-state';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { FilterSelect, TableFilters } from '@/components/dashboard/table-filters';
import { TableActions, TableRefreshButton } from '@/components/dashboard/table-actions';
import { PageSizeSelect } from '@/components/dashboard/page-size-select';
import { Pagination } from '@/components/dashboard/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<{
    severity?: string;
    source?: string;
    kind?: string;
    scope?: string;
    limit?: string | string[];
    after?: string | string[];
    before?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const from = originHref('/issues', params);
  const limit = readLimit(params.limit);
  const after = readCursorValue(params.after);
  const before = readCursorValue(params.before);
  const query = new URLSearchParams();
  if (params.severity) query.set('severity', params.severity);
  if (params.source) query.set('source', params.source);
  if (params.kind) query.set('kind', params.kind);
  if (params.scope) query.set('scope', params.scope);
  query.set('limit', String(limit));
  if (after) query.set('after', after);
  if (before) query.set('before', before);

  const [data, summary] = await Promise.all([
    apiFetch<Paginated<SystemIssue>>(`/issues?${query.toString()}`),
    apiFetch<IssueSummary>(`/issues/summary?${query.toString()}`),
  ]);
  const issues = data.items;
  const hasFilters = Boolean(params.severity || params.source || params.kind || params.scope);

  return (
    <div className="flex h-full min-h-0 flex-col pt-6">
      <TableCard
        summary={
          <TableSummary
            items={[
              {
                label: 'Active',
                value: formatNumber(summary.total),
                hint: 'Rows matching these filters',
                tone: 'info',
              },
              {
                label: 'Critical',
                value: formatNumber(summary.critical),
                hint: 'Blocks preflight',
                tone: summary.critical > 0 ? 'danger' : 'success',
              },
              {
                label: 'Instrument',
                value: formatNumber(summary.instrumentScoped),
                hint: 'Single-instrument scope',
                tone: 'warning',
              },
              {
                label: 'Provider',
                value: formatNumber(summary.providerScoped),
                hint: 'Provider-wide scope',
                tone: 'highlight',
              },
            ]}
          />
        }
        filters={
          <TableFilters>
            <FilterSelect
              id="filter-severity"
              name="severity"
              defaultValue={params.severity ?? ''}
              submitOnChange
              options={SEVERITY_OPTIONS}
            />
            <FilterSelect
              id="filter-source"
              name="source"
              defaultValue={params.source ?? ''}
              submitOnChange
              options={SOURCE_OPTIONS}
            />
            <FilterSelect
              id="filter-kind"
              name="kind"
              defaultValue={params.kind ?? ''}
              submitOnChange
              options={KIND_OPTIONS}
            />
            <FilterSelect
              id="filter-scope"
              name="scope"
              defaultValue={params.scope ?? ''}
              submitOnChange
              options={SCOPE_OPTIONS}
            />
          </TableFilters>
        }
        actions={<TableRefreshButton />}
        footer={
          <Pagination
            pageSizeControl={<PageSizeSelect value={limit} />}
            page={data.page}
            itemsCount={issues.length}
            pathname="/issues"
            searchParams={params}
            itemLabel="issues"
          />
        }
      >
        {issues.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No issues match"
              description={
                hasFilters
                  ? 'Clear the filters to see every active issue.'
                  : 'No active problem is recorded. A successful re-run removes its row.'
              }
            />
          </div>
        ) : (
          <Table containerClassName="h-full overflow-auto">
            <TableHeader className="bg-card sticky top-0 z-10">
              <TableRow>
                <TableHead>Severity</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Scope</TableHead>
                <TableHead>Window</TableHead>
                <TableHead>Seen</TableHead>
                <TableHead>Last seen</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {issues.map((issue) => (
                <TableRow key={issue.id}>
                  <TableCell>
                    <StatusBadge status={issue.severity} />
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{label(issue.kind)}</p>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {label(issue.source)}
                  </TableCell>
                  <TableCell>
                    {issue.symbol ?? issue.providerCode ?? label(issue.scope)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {issueWindow(issue.payload) ?? '—'}
                  </TableCell>
                  <TableCell>{formatNumber(issue.occurrenceCount)}×</TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(issue.lastSeenAt)}
                  </TableCell>
                  <TableActions>
                    <IssueDialog issue={issuePreview(issue)} from={from} />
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
