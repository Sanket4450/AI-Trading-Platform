import type { CostModelPayload } from './cost-model.types.js';

/** `nse-cash-intraday@1`; the pinned configuration id remains the source of truth. */
export function costModelLabel(model: Pick<CostModelPayload, 'model' | 'version'>): string {
  return `${model.model}@${model.version}`;
}

export function isCostModelPayload(value: unknown): value is CostModelPayload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  return (
    payload.model === 'nse-cash-intraday' &&
    typeof payload.version === 'number' &&
    typeof payload.brokeragePct === 'number' &&
    typeof payload.brokerageCapPerOrder === 'number' &&
    typeof payload.sttSellPct === 'number' &&
    typeof payload.exchangePct === 'number' &&
    typeof payload.sebiPct === 'number' &&
    typeof payload.stampBuyPct === 'number' &&
    typeof payload.gstPct === 'number' &&
    typeof payload.dpChargePerSell === 'number'
  );
}
