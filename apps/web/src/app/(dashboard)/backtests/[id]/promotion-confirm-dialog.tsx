'use client';

import { apiRequest } from '@/lib/api-browser';
import { apiErrorMessage, formString } from '@ai-trading/contracts';
import type {
  BacktestGateWaiverInput,
  BacktestPromotionReview,
  PromotionGateKey,
} from '@ai-trading/contracts/backtesting';
import { useFormMutation } from '@/lib/use-form-mutation';
import { FormDialog } from '@/components/dashboard/form-dialog';
import { FormField } from '@/components/dashboard/form-field';
import { FormSelect } from '@/components/dashboard/form-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export function PromotionConfirmDialog({
  runId,
  review,
  returnUrl,
}: {
  runId: string;
  review: BacktestPromotionReview;
  returnUrl: string;
}) {
  const blocking = review.results.gates.filter(
    (gate) => gate.applicable && (gate.status === 'failed' || gate.status === 'blocked'),
  );
  const reused = review.results.holdoutUsage.reused;

  const action = useFormMutation<BacktestPromotionReview>((formData) => {
    const status = formString(formData, 'status') as 'passed' | 'failed' | 'waived';
    const note = formString(formData, 'note').trim();
    const gateWaivers: BacktestGateWaiverInput[] = [];
    for (const gate of blocking) {
      const checked = formData.get(`waiver:${gate.key}`);
      if (checked !== 'on') continue;
      const waiverNote = formString(formData, `waiverNote:${gate.key}`).trim();
      gateWaivers.push({ gateKey: gate.key as PromotionGateKey, note: waiverNote });
    }

    return {
      request: async () => {
        if (status === 'waived' && note.length === 0) {
          throw new Error('A note is required to waive a promotion review');
        }
        if (status === 'passed' && reused && note.length === 0) {
          throw new Error('A note is required to pass a review that reuses a holdout window');
        }
        for (const waiver of gateWaivers) {
          if (waiver.note.length === 0) {
            throw new Error(`Add a note for the ${waiver.gateKey} waiver`);
          }
        }
        return apiRequest<BacktestPromotionReview>(
          `/backtests/${runId}/promotion-reviews/${review.id}`,
          {
            method: 'PATCH',
            body: {
              status,
              ...(note ? { note } : {}),
              ...(gateWaivers.length > 0 ? { gateWaivers } : {}),
            },
          },
        );
      },
      successUrl: () => `${returnUrl}?promotionConfirmed=1`,
      errorUrl: (error) => `${returnUrl}?error=${encodeURIComponent(apiErrorMessage(error))}`,
    };
  });

  return (
    <FormDialog
      trigger={
        <Button type="button" size="sm" variant="outline">
          Confirm review
        </Button>
      }
      title={`Confirm ${review.reviewType.replace('_', ' ')} review`}
      description="The recommendation is advisory. An admin records the decision and any gate waiver; a waiver is never shown as a pass."
      submitLabel="Save review"
      action={action}
      className="sm:max-w-xl"
    >
      <FormField label="Decision" htmlFor="status">
        <FormSelect
          id="status"
          name="status"
          defaultValue={review.status === 'draft' ? 'failed' : review.status}
          options={[
            { value: 'passed', label: 'Passed' },
            { value: 'failed', label: 'Failed' },
            { value: 'waived', label: 'Waived (set the whole review aside)' },
          ]}
        />
      </FormField>
      <FormField
        label="Note"
        htmlFor="note"
        hint="Required for waived, and for passed when the holdout was reused."
      >
        <Textarea
          id="note"
          name="note"
          rows={3}
          defaultValue={review.notes ?? ''}
          placeholder="Why is this decision being recorded?"
        />
      </FormField>

      {reused ? (
        <p className="text-warning text-xs">
          This review reuses a holdout window ({review.results.holdoutUsage.priorHoldoutRuns} prior
          run{review.results.holdoutUsage.priorHoldoutRuns === 1 ? '' : 's'}). A written note is
          required to pass or waive it.
        </p>
      ) : null}

      {blocking.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium">Blocking gates</p>
          {blocking.map((gate) => (
            <div key={gate.key} className="border-border/70 rounded-lg border p-2">
              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" name={`waiver:${gate.key}`} className="mt-0.5" />
                <span>
                  <span className="font-medium">Waive {gate.label}</span>
                  <span className="text-muted-foreground block">
                    Observed {gate.observed ?? '—'} · threshold {gate.threshold ?? '—'} ·{' '}
                    {gate.status}
                  </span>
                </span>
              </label>
              <Input
                name={`waiverNote:${gate.key}`}
                className="mt-2"
                placeholder={`Waiver note for ${gate.label}`}
              />
            </div>
          ))}
        </div>
      ) : null}

      {review.results.gateWaivers.length > 0 ? (
        <p className="text-muted-foreground text-xs">
          Existing waivers: {review.results.gateWaivers.map((waiver) => waiver.gateKey).join(', ')}
        </p>
      ) : null}
    </FormDialog>
  );
}
