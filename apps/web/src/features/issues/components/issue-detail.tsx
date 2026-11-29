import Link from 'next/link';
import type { SystemIssue } from '@/lib/types';
import { formatClock, formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { label } from '@/lib/labels';
import { detailHref } from '@/lib/navigation';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { KeyValueGrid } from '@/components/dashboard/key-value-grid';
import { JsonBlock } from '@/components/dashboard/json-block';
import {
  asRecord,
  formatIssueScalar,
  isGapRunList,
  isRenderableIssueField,
  issueError,
  issueFieldLabel,
  issueWindow,
  type IssueGapRun,
} from '../issue-format';

/** Payload keys that get their own grouped presentation above the readable field list. */
const GROUPED_KEYS = new Set([
  'expected',
  'observed',
  'unknown',
  'error',
  'window',
  'from',
  'to',
  'tradingDate',
  'windowStart',
  'windowEnd',
  'sessionOpen',
  'sessionClose',
]);

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground mb-2 text-xs font-medium uppercase tracking-wide">
      {children}
    </p>
  );
}

function GapRuns({ runs }: { runs: IssueGapRun[] }) {
  return (
    <ul className="space-y-1">
      {runs.map((run, index) => (
        <li
          key={`${run.start}-${run.end}-${index}`}
          className="flex flex-wrap items-baseline gap-x-2"
        >
          <span>{formatDate(run.start)}</span>
          <span className="font-medium">
            {formatClock(run.start)}–{formatClock(run.end)}
          </span>
          <span className="text-muted-foreground text-xs">
            {formatNumber(run.minutes)} min missing
          </span>
        </li>
      ))}
    </ul>
  );
}

function ValueList({ field, values }: { field: string; values: unknown[] }) {
  const visible = values.slice(0, 8);
  return (
    <div className="flex flex-wrap gap-1">
      {visible.map((value, index) => (
        <Badge key={`${String(value)}-${index}`} variant="outline">
          {formatIssueScalar(field, value)}
        </Badge>
      ))}
      {values.length > visible.length ? (
        <Badge variant="outline">+{values.length - visible.length} more</Badge>
      ) : null}
    </div>
  );
}

function IssueObject({ record }: { record: Record<string, unknown> }) {
  const entries = Object.entries(record).filter(([key, value]) =>
    isRenderableIssueField(key, value),
  );
  if (entries.length === 0) return <p className="text-sm">—</p>;
  return (
    <KeyValueGrid
      items={entries.map(([key, value]) => ({
        label: issueFieldLabel(key),
        value: <IssueValue field={key} value={value} />,
      }))}
    />
  );
}

function IssueValue({ field, value }: { field: string; value: unknown }) {
  if (Array.isArray(value)) {
    if (isGapRunList(value)) return <GapRuns runs={value} />;
    if (value.every((item) => typeof item === 'string')) {
      return <ValueList field={field} values={value} />;
    }
  }
  const record = asRecord(value);
  if (record) return <IssueObject record={record} />;
  return <span className="break-words">{formatIssueScalar(field, value)}</span>;
}

/**
 * The one issue detail layout: dialog surfaces and any future issue view render this so the
 * grouped evidence, error and payload always look the same.
 */
export function IssueDetailContent({
  issue,
  from,
  currentInstrumentId,
}: {
  issue: SystemIssue;
  from: string;
  currentInstrumentId?: string | null;
}) {
  const window = issueWindow(issue.payload);
  const error = issueError(issue.payload);
  const expected = issue.payload.expected;
  const observed = issue.payload.observed;
  const unknown = Array.isArray(issue.payload.unknown)
    ? issue.payload.unknown.filter((value): value is string => typeof value === 'string')
    : [];
  const evidence = Object.entries(issue.payload).filter(
    ([key, value]) => !GROUPED_KEYS.has(key) && isRenderableIssueField(key, value),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge status={issue.severity} />
        <Badge variant="outline">{label(issue.source)}</Badge>
        <Badge variant="outline">{label(issue.scope)} scope</Badge>
        {issue.instrumentId ? (
          issue.instrumentId === currentInstrumentId ? (
            <Badge variant="outline">{issue.symbol ?? 'Instrument'}</Badge>
          ) : (
            <Badge asChild variant="outline">
              <Link href={detailHref(`/instruments/${issue.instrumentId}`, from)}>
                {issue.symbol ?? 'Instrument'}
              </Link>
            </Badge>
          )
        ) : null}
      </div>

      <KeyValueGrid
        items={[
          { label: 'Affected period', value: window ?? '—' },
          { label: 'Times seen', value: `${formatNumber(issue.occurrenceCount)}×` },
          { label: 'First detected', value: formatDateTime(issue.firstSeenAt) },
          { label: 'Last detected', value: formatDateTime(issue.lastSeenAt) },
          ...(issue.providerCode
            ? [{ label: 'Provider', value: label(issue.providerCode) }]
            : []),
        ]}
      />

      {expected !== undefined || observed !== undefined || unknown.length > 0 ? (
        <section className="border-border/70 border-t pt-3">
          <SectionLabel>Expected vs observed</SectionLabel>
          <div className="space-y-3">
            {expected !== undefined ? (
              <div>
                <p className="text-muted-foreground mb-1 text-xs">Expected</p>
                <IssueValue field="expected" value={expected} />
              </div>
            ) : null}
            {observed !== undefined ? (
              <div>
                <p className="text-muted-foreground mb-1 text-xs">Observed</p>
                <IssueValue field="observed" value={observed} />
              </div>
            ) : null}
            {unknown.length > 0 ? (
              <div>
                <p className="text-muted-foreground mb-1 text-xs">Not confirmed</p>
                <div className="flex flex-wrap gap-1">
                  {unknown.map((entry) => (
                    <Badge key={entry} variant="outline">
                      {label(entry)}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {evidence.length > 0 ? (
        <section className="border-border/70 border-t pt-3">
          <SectionLabel>Details</SectionLabel>
          <KeyValueGrid
            items={evidence.map(([key, value]) => ({
              label: issueFieldLabel(key),
              value: <IssueValue field={key} value={value} />,
            }))}
          />
        </section>
      ) : null}

      {error ? (
        <section className="border-border/70 border-t pt-3">
          <SectionLabel>Error</SectionLabel>
          <p className="break-words text-sm">{error}</p>
        </section>
      ) : null}

      <details className="border-border/70 border-t pt-3">
        <summary className="text-muted-foreground w-fit cursor-pointer text-xs font-medium transition-colors hover:text-foreground">
          Raw payload
        </summary>
        <JsonBlock className="mt-2" value={issue.payload} />
      </details>
    </div>
  );
}
