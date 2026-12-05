'use client';

import { useEffect, useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { apiRequest } from '@/lib/api-browser';
import {
  apiErrorMessage,
  formString,
  sortEvaluationInstruments,
  toIsoDate,
  type EvaluationInstrumentEligibility,
  type EvaluationInstrumentList,
} from '@ai-trading/contracts';
import { BACKTEST_SUITE_PRESET, type BacktestRunDetail } from '@ai-trading/contracts/backtesting';
import { useFormMutation } from '@/lib/use-form-mutation';
import { FormDialog } from '@/components/dashboard/form-dialog';
import { FormField } from '@/components/dashboard/form-field';
import { FormSelect } from '@/components/dashboard/form-select';
import { DatePicker } from '@/components/dashboard/date-picker';
import { MultiSelectField } from '@/components/dashboard/multi-select-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const SUITE_FROM = '2022-01-01';
const SUITE_TO = '2026-09-30';
const SINGLE_WINDOW_TYPES = ['development', 'validation', 'holdout', 'custom'] as const;

type SingleWindowType = (typeof SINGLE_WINDOW_TYPES)[number];

function defaultRange(): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - 60 * 24 * 60 * 60 * 1000);
  return { from: toIsoDate(from), to: toIsoDate(to) };
}

function presetRange(windowType: SingleWindowType): { from: string; to: string } | null {
  if (windowType === 'custom') return null;
  const preset = BACKTEST_SUITE_PRESET.baseWindows.find((window) => window.type === windowType);
  return preset ? { from: preset.fromDate, to: preset.toDate } : null;
}

function readinessHint(instrument: EvaluationInstrumentEligibility): string {
  if (instrument.status === 'eligible') return 'Complete';
  if (instrument.status === 'eligible_with_provider_gaps') {
    return `${instrument.providerGapDays} provider gap${instrument.providerGapDays === 1 ? '' : 's'}`;
  }
  if (instrument.status === 'no_data') return 'No data';
  return `${instrument.unresolvedDays} unresolved`;
}

export function NewBacktestDialog({
  versions,
  parameterConfigs,
  riskConfigs,
  costConfigs,
  slippageConfigs,
}: {
  versions: Array<{ id: string; label: string; strategyId: string }>;
  parameterConfigs: Array<{ id: string; label: string }>;
  riskConfigs: Array<{ id: string; label: string }>;
  costConfigs: Array<{ id: string; label: string }>;
  slippageConfigs: Array<{ id: string; label: string }>;
}) {
  const [range] = useState(defaultRange);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'suite' | 'single'>('suite');
  const [windowType, setWindowType] = useState<SingleWindowType>('custom');
  const [fromDate, setFromDate] = useState(range.from);
  const [toDate, setToDate] = useState(range.to);
  const [strategyVersionId, setStrategyVersionId] = useState(versions[0]?.id ?? '');
  const [eligibility, setEligibility] = useState<EvaluationInstrumentList | null>(null);
  const [eligibilityError, setEligibilityError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const selectedVersion = versions.find((version) => version.id === strategyVersionId);
  const selectedStrategyId = selectedVersion?.strategyId ?? null;
  const preset = presetRange(windowType);
  const coverageFrom =
    mode === 'suite' ? SUITE_FROM : windowType === 'custom' ? fromDate : (preset?.from ?? '');
  const coverageTo =
    mode === 'suite' ? SUITE_TO : windowType === 'custom' ? toDate : (preset?.to ?? '');

  useEffect(() => {
    if (!open || !selectedStrategyId || !coverageFrom || !coverageTo) {
      setEligibility(null);
      return;
    }
    if (coverageFrom > coverageTo) {
      setEligibility(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setEligibilityError(null);
      const params = new URLSearchParams({ fromDate: coverageFrom, toDate: coverageTo });
      apiRequest<EvaluationInstrumentList>(
        `/strategies/${selectedStrategyId}/evaluation-instruments?${params.toString()}`,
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
  }, [open, selectedStrategyId, coverageFrom, coverageTo]);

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

  const action = useFormMutation<BacktestRunDetail>((formData) => {
    const versionId = formString(formData, 'strategyVersionId');
    const capital = formString(formData, 'initialCapital');
    const name = formString(formData, 'name');
    const stressMultiplier = formString(formData, 'stressSlippageMultiplier');
    const configurationVersionId = formString(formData, 'configurationVersionId');
    const riskConfigurationVersionId = formString(formData, 'riskConfigurationVersionId');
    const costModelConfigurationVersionId = formString(formData, 'costModelConfigurationVersionId');
    const slippageModelConfigurationVersionId = formString(
      formData,
      'slippageModelConfigurationVersionId',
    );
    const instrumentIds = formData
      .getAll('instrumentIds')
      .filter((value): value is string => typeof value === 'string' && value.length > 0);

    return {
      request: async () => {
        if (!versionId) throw new Error('A strategy version is required');
        const initialCapital = Number(capital);
        if (!Number.isFinite(initialCapital) || initialCapital <= 0) {
          throw new Error('Capital must be a positive number');
        }
        if (mode === 'single') {
          if (!fromDate || !toDate) throw new Error('Both dates are required for a single run');
          if (fromDate > toDate) throw new Error('From date must be on or before the to date');
        }
        if (
          !eligibility ||
          eligibility.fromDate !== coverageFrom ||
          eligibility.toDate !== coverageTo
        ) {
          throw new Error('The coverage check is still running for this range');
        }
        if (eligibility.eligibleCount === 0) {
          throw new Error('No fully covered instrument is available for this range');
        }

        return apiRequest<BacktestRunDetail>('/backtests', {
          method: 'POST',
          body: {
            mode,
            strategyVersionId: versionId,
            initialCapital,
            ...(name ? { name } : {}),
            ...(instrumentIds.length > 0 ? { instrumentIds } : {}),
            ...(configurationVersionId ? { configurationVersionId } : {}),
            ...(riskConfigurationVersionId ? { riskConfigurationVersionId } : {}),
            ...(costModelConfigurationVersionId ? { costModelConfigurationVersionId } : {}),
            ...(slippageModelConfigurationVersionId ? { slippageModelConfigurationVersionId } : {}),
            ...(mode === 'single' ? { fromDate, toDate, windowType } : {}),
            ...(mode === 'single' && windowType === 'custom' && stressMultiplier
              ? { stressSlippageMultiplier: Number(stressMultiplier) }
              : {}),
          },
        });
      },
      successUrl: (result) => `/backtests/${result.id}?backtestCreated=1`,
      errorUrl: (error) => `/backtests?error=${encodeURIComponent(apiErrorMessage(error))}`,
    };
  });

  function applyWindowType(next: SingleWindowType) {
    setWindowType(next);
    const nextRange = presetRange(next);
    if (nextRange) {
      setFromDate(nextRange.from);
      setToDate(nextRange.to);
    }
  }

  return (
    <FormDialog
      trigger={
        <Button type="button" size="sm" disabled={versions.length === 0}>
          <Play className="size-4" />
          New backtest
        </Button>
      }
      title="Create a backtest run"
      description={
        versions.length === 0
          ? 'No registered active or validated strategy version is available.'
          : 'Historical replay with simulated fills. No order is sent.'
      }
      submitLabel="Queue backtest"
      action={action}
      onOpenChange={setOpen}
      className="sm:max-w-2xl"
    >
      <FormField label="Strategy version" htmlFor="strategyVersionId">
        <FormSelect
          id="strategyVersionId"
          name="strategyVersionId"
          defaultValue={versions[0]?.id ?? ''}
          options={versions.map((version) => ({ value: version.id, label: version.label }))}
          onValueChange={setStrategyVersionId}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Mode" htmlFor="mode">
          <FormSelect
            id="mode"
            name="mode"
            defaultValue="suite"
            options={[
              { value: 'suite', label: 'Suite · 11 windows' },
              { value: 'single', label: 'Single window' },
            ]}
            onValueChange={(value) => setMode(value === 'single' ? 'single' : 'suite')}
          />
        </FormField>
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
      </div>

      {mode === 'single' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Window type" htmlFor="windowType">
            <FormSelect
              id="windowType"
              name="windowType"
              defaultValue={windowType}
              options={SINGLE_WINDOW_TYPES.map((type) => ({
                value: type,
                label: type === 'custom' ? 'Custom range' : `${type} preset`,
              }))}
              onValueChange={(value) => applyWindowType(value as SingleWindowType)}
            />
          </FormField>
          <FormField label="Stress slippage multiplier" htmlFor="stressSlippageMultiplier">
            <Input
              id="stressSlippageMultiplier"
              name="stressSlippageMultiplier"
              type="number"
              min="1"
              max="10"
              step="0.1"
              defaultValue="1"
              disabled={windowType !== 'custom'}
            />
          </FormField>
        </div>
      ) : null}

      {mode === 'single' && windowType === 'custom' ? (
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
      ) : (
        <p className="text-muted-foreground text-xs">
          {mode === 'suite'
            ? 'The suite uses the fixed R4 preset: development 2022–2024, validation 2025, holdout 2026, seven walk-forward windows and one 1.5x stress window.'
            : `${windowType} uses the fixed preset ${coverageFrom} → ${coverageTo}.`}
        </p>
      )}

      <FormField
        label="Instruments"
        htmlFor="instrumentIds"
        hint="Empty selects every fully covered sync-target equity."
      >
        <MultiSelectField
          key={`${coverageFrom}:${coverageTo}`}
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
              ? `${eligibility.eligibleCount} of ${eligibility.instruments.length} sync-target equities are fully covered for ${eligibility.fromDate} → ${eligibility.toDate}. Provider gaps are excluded, never inferred.`
              : 'Choose a valid range to load coverage.'}
        </p>
        {eligibility && eligibility.index.unresolvedDays > 0 ? (
          <p className="text-warning text-[11px]">
            {eligibility.index.symbol ?? 'The market index'} has {eligibility.index.unresolvedDays}{' '}
            unresolved day
            {eligibility.index.unresolvedDays === 1 ? '' : 's'}; those days will be skipped.
          </p>
        ) : null}
        {eligibilityError ? (
          <p className="text-destructive text-[11px]">{eligibilityError}</p>
        ) : null}
      </FormField>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Parameter config" htmlFor="configurationVersionId">
          <FormSelect
            id="configurationVersionId"
            name="configurationVersionId"
            defaultValue=""
            options={[
              { value: '', label: 'Effective binding' },
              ...parameterConfigs.map((config) => ({ value: config.id, label: config.label })),
            ]}
          />
        </FormField>
        <FormField label="Risk config" htmlFor="riskConfigurationVersionId">
          <FormSelect
            id="riskConfigurationVersionId"
            name="riskConfigurationVersionId"
            defaultValue=""
            options={[
              { value: '', label: 'Effective binding' },
              ...riskConfigs.map((config) => ({ value: config.id, label: config.label })),
            ]}
          />
        </FormField>
        <FormField label="Cost model" htmlFor="costModelConfigurationVersionId">
          <FormSelect
            id="costModelConfigurationVersionId"
            name="costModelConfigurationVersionId"
            defaultValue=""
            options={[
              { value: '', label: 'Effective binding' },
              ...costConfigs.map((config) => ({ value: config.id, label: config.label })),
            ]}
          />
        </FormField>
        <FormField label="Slippage model" htmlFor="slippageModelConfigurationVersionId">
          <FormSelect
            id="slippageModelConfigurationVersionId"
            name="slippageModelConfigurationVersionId"
            defaultValue=""
            options={[
              { value: '', label: 'Effective binding' },
              ...slippageConfigs.map((config) => ({ value: config.id, label: config.label })),
            ]}
          />
        </FormField>
      </div>

      <FormField label="Name" htmlFor="name" hint="Optional; the server derives one when empty.">
        <Input id="name" name="name" maxLength={160} placeholder="e.g. R4 suite baseline" />
      </FormField>

      <p className="text-muted-foreground text-xs">
        Configurations are resolved now and pinned on the run. Every window starts from the same
        initial capital. No order route exists.
      </p>
    </FormDialog>
  );
}
