import { DEFAULT_STATUS_TONE, STATUS_TONES } from './status.constants.js';

export function displayStatus(input: {
  fetchStatus: string | null;
  dataStatus: string | null;
  lastSuccessAt: string | null;
  computedAt: string | null;
}): string {
  const fetchStatus = input.fetchStatus;
  const dataStatus = input.dataStatus;
  if (fetchStatus === 'failed') return 'Failed';
  if (fetchStatus === 'cancelled') return 'Stopped';
  if (fetchStatus === 'fetching') return 'Fetching';
  if (fetchStatus === 'queued') return 'Queued';
  if (
    dataStatus === 'pending' ||
    (input.lastSuccessAt &&
      input.computedAt &&
      new Date(input.lastSuccessAt) > new Date(input.computedAt))
  ) {
    return 'Verifying';
  }
  if (dataStatus === 'needs_review') return 'Needs review';
  if (dataStatus === 'missing') return 'Missing';
  if (dataStatus === 'partial_mismatch') return 'Gaps · mismatch';
  if (fetchStatus === 'stale') return 'Stale';
  if (dataStatus === 'not_applicable') return 'Not applicable';
  if (dataStatus === 'complete') return 'Complete';
  return 'Not fetched';
}

export function statusTone(status: string): string {
  return STATUS_TONES[status] ?? DEFAULT_STATUS_TONE;
}
