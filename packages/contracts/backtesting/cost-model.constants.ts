import type { CostModelPayload } from './cost-model.types.js';

export const COST_MODEL_NAME = 'nse-cash-intraday';
export const COST_MODEL_SCOPE_KEY = COST_MODEL_NAME;
export const COST_MODEL_VERSION = 1;
export const COST_MODEL_SCHEMA_VERSION = '1.0.0';

/** Human-readable label pinned on a run; the configuration id carries the exact snapshot. */
export const COST_MODEL_LABEL = `${COST_MODEL_NAME}@${COST_MODEL_VERSION}`;

/** Seeded R4 default. Confirm against the broker contract note before live promotion. */
export const COST_MODEL_NSE_INTRADAY = {
  model: 'nse-cash-intraday',
  version: 1,
  brokeragePct: 0.0003,
  brokerageCapPerOrder: 20,
  sttSellPct: 0.00025,
  exchangePct: 0.0000297,
  sebiPct: 0.000001,
  stampBuyPct: 0.00003,
  gstPct: 0.18,
  dpChargePerSell: 0,
} as const satisfies CostModelPayload;
