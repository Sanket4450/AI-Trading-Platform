'use client';

import { apiRequest } from '@/lib/api-browser';
import { apiErrorMessage } from '@ai-trading/contracts';
import type { BacktestRunDetail } from '@ai-trading/contracts/backtesting';
import { useFormMutation } from '@/lib/use-form-mutation';
import { ConfirmDialog } from '@/components/dashboard/confirm-dialog';
import { TableActionButton } from '@/components/dashboard/table-actions';

export function CancelBacktestDialog({
  run,
  returnUrl,
}: {
  run: BacktestRunDetail;
  returnUrl: string;
}) {
  const action = useFormMutation<BacktestRunDetail>(() => ({
    request: () => apiRequest<BacktestRunDetail>(`/backtests/${run.id}/cancel`, { method: 'POST' }),
    successUrl: () => `${returnUrl}?backtestCancelled=1`,
    errorUrl: (error) => `${returnUrl}?error=${encodeURIComponent(apiErrorMessage(error))}`,
  }));

  return (
    <ConfirmDialog
      trigger={<TableActionButton icon="cancel" label="Cancel run" tone="destructive" />}
      title="Cancel this backtest?"
      description="The worker stops between days. Completed windows and their artifacts stay readable, and the run is labelled cancelled."
      details={
        <p>
          {run.mode === 'suite' ? 'Suite' : 'Single'} · {run.datasetFrom} → {run.datasetTo} ·{' '}
          {run.status}
        </p>
      }
      confirmLabel="Cancel run"
      action={action}
    />
  );
}
