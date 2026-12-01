'use client';

import { useEffect, useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { apiRequest } from '@/lib/api-browser';
import { apiErrorMessage } from '@ai-trading/contracts';
import { formString } from '@ai-trading/contracts';
import { sortEvaluationInstruments } from '@ai-trading/contracts';
import { toIsoDate } from '@ai-trading/contracts';
import { useFormMutation } from '@/lib/use-form-mutation';
import { FormDialog } from '@/components/dashboard/form-dialog';
import { FormField } from '@/components/dashboard/form-field';
import { FormSelect } from '@/components/dashboard/form-select';
import { DatePicker } from '@/components/dashboard/date-picker';
import { MultiSelectField } from '@/components/dashboard/multi-select-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type {
  EvaluationInstrumentEligibility,
  EvaluationInstrumentList,
  EvaluationRun,
  RunnableVersion,
} from '@ai-trading/contracts';

function defaultRange(): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - 60 * 24 * 60 * 60 * 1000);
  return { from: toIsoDate(from), to: toIsoDate(to) };
}

function readinessHint(instrument: EvaluationInstrumentEligibility): string {
  if (instrument.status === 'eligible') return 'Complete';
  if (instrument.status === 'eligible_with_provider_gaps') {
    return `${instrument.providerGapDays} provider gap${instrument.providerGapDays === 1 ? '' : 's'}`;
  }
  if (instrument.status === 'no_data') return 'No data';
  return `${instrument.unresolvedDays} unresolved`;
}

export function RunEvaluationDialog({
  strategyId,
  versions,
}: {
  strategyId: string;
  versions: RunnableVersion[];
}) {
  const [range] = useState(defaultRange);
  const [open, setOpen] = useState(false);
  const [fromDate, setFromDate] = useState(range.from);
  const [toDate, setToDate] = useState(range.to);
  const [eligibility, setEligibility] = useState<EvaluationInstrumentList | null>(null);
  const [eligibilityError, setEligibilityError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (!fromDate || !toDate || fromDate > toDate) {
      setEligibility(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setEligibilityError(null);
      const params = new URLSearchParams({ fromDate, toDate });
      apiRequest<EvaluationInstrumentList>(
        `/strategies/${strategyId}/evaluation-instruments?${params.toString()}`,
        { signal: controller.signal },
      )
        .then((result) => setEligibility(result))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setEligibility(null);
          setEligibilityError(apiErrorMessage(error));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [open, fromDate, toDate, strategyId]);

  const instrumentOptions = useMemo(
    () =>
      sortEvaluationInstruments(eligibility?.instruments ?? []).map((instrument) => ({
        value: instrument.id,
        label: instrument.symbol,
        description: instrument.name,
        hint: readinessHint(instrument),
        disabled: !instrument.selectable,
      })),
    [eligibility],
  );

  const action = useFormMutation<EvaluationRun>((formData) => {
    const strategyVersionId = formString(formData, 'strategyVersionId');
    const capital = formString(formData, 'initialCapital');
    const note = formString(formData, 'note');
    const instrumentIds = formData
      .getAll('instrumentIds')
      .filter((value): value is string => typeof value === 'string' && value.length > 0);

    return {
      request: async () => {
        if (!strategyVersionId || !fromDate || !toDate || !capital) {
          throw new Error('Version, dates and capital are required');
        }
        if (!eligibility || eligibility.fromDate !== fromDate || eligibility.toDate !== toDate) {
          throw new Error('The coverage check is still running for this range');
        }
        if (eligibility.eligibleCount === 0) {
          throw new Error('No fully covered instrument is available for this range');
        }
        const initialCapital = Number(capital);
        if (!Number.isFinite(initialCapital) || initialCapital <= 0) {
          throw new Error('Capital must be a positive number');
        }
        if (fromDate > toDate) {
          throw new Error('From date must be on or before the to date');
        }
        const days =
          Math.floor(
            (new Date(`${toDate}T00:00:00Z`).getTime() -
              new Date(`${fromDate}T00:00:00Z`).getTime()) /
              86_400_000,
          ) + 1;
        if (days > 750) {
          throw new Error('The evaluation range is limited to 750 calendar days');
        }
        return apiRequest<EvaluationRun>(`/strategies/${strategyId}/evaluation-runs`, {
          method: 'POST',
          body: {
            strategyVersionId,
            fromDate,
            toDate,
            initialCapital,
            ...(instrumentIds.length > 0 ? { instrumentIds } : {}),
            ...(note ? { note } : {}),
          },
        });
      },
      successUrl: (result) =>
        `/strategies/${strategyId}/evaluations/${result.id}?evaluationCreated=1`,
      errorUrl: (error) =>
        `/strategies/${strategyId}/evaluations?error=${encodeURIComponent(apiErrorMessage(error))}`,
    };
  });

  return (
    <FormDialog
      trigger={
        <Button type="button" size="sm" disabled={versions.length === 0}>
          <Play className="size-4" />
          Run evaluation
        </Button>
      }
      title="Run a research evaluation"
      description={
        versions.length === 0
          ? 'No registered active or validated version is available to evaluate.'
          : 'Research evaluation on stored candles. No order is sent.'
      }
      submitLabel="Queue evaluation"
      action={action}
      onOpenChange={setOpen}
      className="sm:max-w-xl"
    >
      <FormField label="Strategy version" htmlFor="strategyVersionId">
        <FormSelect
          id="strategyVersionId"
          name="strategyVersionId"
          defaultValue={versions[0]?.id ?? ''}
          options={versions.map((version) => ({
            value: version.id,
            label: `v${version.version} · ${version.codeRef} · ${version.runtimeStatus}`,
          }))}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="From date" htmlFor="fromDate">
          <DatePicker
            id="fromDate"
            name="fromDate"
            value={fromDate}
            onValueChange={setFromDate}
            placeholder="Pick a start date"
            required
          />
        </FormField>
        <FormField label="To date" htmlFor="toDate">
          <DatePicker
            id="toDate"
            name="toDate"
            value={toDate}
            onValueChange={setToDate}
            placeholder="Pick an end date"
            required
          />
        </FormField>
      </div>
      <FormField label="Initial capital (INR)" htmlFor="initialCapital">
        <Input
          id="initialCapital"
          name="initialCapital"
          type="number"
          min="1"
          step="0.01"
          defaultValue="1000000"
          required
        />
      </FormField>
      <FormField label="Note" htmlFor="note" hint="Optional operator context, shown on the run.">
        <Textarea id="note" name="note" rows={2} placeholder="Why is this run being made?" />
      </FormField>
      {instrumentOptions.length > 0 ? (
        <FormField label="Instruments" htmlFor="instrumentIds">
          <MultiSelectField
            key={`${fromDate}:${toDate}`}
            id="instrumentIds"
            name="instrumentIds"
            options={instrumentOptions}
            placeholder="All fully covered equities"
            searchPlaceholder="Search symbol or name…"
            emptyMessage="No sync-target equity matches."
          />
          <p className="text-muted-foreground text-[11px]">
            {loading
              ? 'Checking coverage for this range…'
              : eligibility
                ? `${eligibility.eligibleCount} of ${eligibility.instruments.length} sync-target equities are fully covered for ${eligibility.fromDate} → ${eligibility.toDate}. Empty selects every eligible instrument; provider gaps are excluded, never inferred.`
                : 'Choose a valid date range to load coverage.'}
          </p>
          {eligibility && eligibility.index.unresolvedDays > 0 ? (
            <p className="text-warning text-[11px]">
              {eligibility.index.symbol ?? 'The market index'} has{' '}
              {eligibility.index.unresolvedDays} unresolved day
              {eligibility.index.unresolvedDays === 1 ? '' : 's'}; those days will be skipped.
            </p>
          ) : null}
          {eligibilityError ? (
            <p className="text-destructive text-[11px]">{eligibilityError}</p>
          ) : null}
        </FormField>
      ) : eligibilityError ? (
        <p className="text-destructive text-[11px]">{eligibilityError}</p>
      ) : loading ? (
        <p className="text-muted-foreground text-[11px]">Checking coverage for this range…</p>
      ) : null}
      <p className="text-muted-foreground text-xs">
        Parameter and risk configuration versions are resolved and pinned by the API. Classified
        provider gaps are excluded from results, not filled. The range is limited to 750 calendar
        days.
      </p>
    </FormDialog>
  );
}
