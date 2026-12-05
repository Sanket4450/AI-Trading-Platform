import { apiFetch } from '@/lib/api';
import type { CoverageDayDetail, Paginated, SystemIssue } from '@ai-trading/contracts';
import { PAGINATION_DEFAULT_LIMIT } from '@ai-trading/domain';
import { readOffset } from '@ai-trading/contracts';
import { formatNumber } from '@ai-trading/contracts';
import { label } from '@ai-trading/contracts';
import { backLinkFor, detailHref } from '@ai-trading/contracts';
import { PageMeta } from '@/components/shell/page-meta';
import { StatCard, StatGrid } from '@/components/dashboard/stat-card';
import { SectionCard } from '@/components/dashboard/section-card';
import { DetailHeader } from '@/components/dashboard/detail-header';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { IssueList } from '@/features/issues/components/issue-list';
import { Pagination } from '@/components/dashboard/pagination';

export default async function InstrumentCoverageDayPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; date: string }>;
  searchParams: Promise<{ from?: string | string[]; issuesOffset?: string | string[] }>;
}) {
  const { id, date } = await params;
  const queryParams = await searchParams;
  const fromParam = queryParams.from;
  const back = backLinkFor(fromParam, `/instruments/${id}`);
  const issuesOffset = readOffset(queryParams.issuesOffset);
  const [detail, issues] = await Promise.all([
    apiFetch<CoverageDayDetail>(`/instruments/${id}/coverage/${date}`),
    apiFetch<Paginated<SystemIssue>>(
      `/instruments/${id}/coverage/${date}/issues?limit=${PAGINATION_DEFAULT_LIMIT}&offset=${issuesOffset}`,
    ),
  ]);
  const coverage = detail.coverage;
  const missing = coverage ? Math.max(coverage.expectedBars - coverage.storedBars, 0) : 0;

  return (
    <div className="pt-6">
      <PageMeta title={`${detail.instrument?.symbol ?? id} · ${date}`} />

      <DetailHeader
        back={back}
        badges={
          coverage ? (
            <StatusBadge status={coverage.status} />
          ) : null
        }
        meta={`${label(detail.instrument?.segment, 'NSE')} · tick ${detail.instrument?.tickSize ? formatNumber(detail.instrument.tickSize) : '—'}`}
        links={[
          {
            href: detailHref(`/instruments/${id}`, back.href),
            label: 'Instrument',
          },
        ]}
      />

      <StatGrid columns={3}>
        <StatCard
          label="Expected"
          value={formatNumber(coverage?.expectedBars ?? 0)}
          hint="Session minutes"
          tone="info"
        />
        <StatCard
          label="Stored"
          value={formatNumber(coverage?.storedBars ?? 0)}
          hint="Distinct in-session minutes"
          tone="success"
        />
        <StatCard
          label="Missing"
          value={formatNumber(missing)}
          hint="Expected minus stored"
          tone={missing > 0 ? 'warning' : 'success'}
        />
      </StatGrid>

      <SectionCard
        className="mt-4"
        title="Issues for this day"
        description="Active findings anchored to this instrument-day."
        footer={
          <Pagination
            page={issues.page}
            itemsCount={issues.items.length}
            pathname={`/instruments/${id}/coverage/${date}`}
            searchParams={queryParams}
            itemLabel="issues"
            names={{ offset: 'issuesOffset' }}
          />
        }
      >
        <IssueList
          issues={issues.items}
          from={back.href}
          currentInstrumentId={id}
          emptyTitle="No issues recorded"
          emptyDescription="No active finding for this instrument-day."
        />
      </SectionCard>
    </div>
  );
}
