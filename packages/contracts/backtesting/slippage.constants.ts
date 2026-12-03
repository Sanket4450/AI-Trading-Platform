import type { SlippageModelPayload } from './slippage.types.js';

export const SLIPPAGE_MODEL_NAME = 'nse-cash-intraday';
export const SLIPPAGE_MODEL_SCOPE_KEY = SLIPPAGE_MODEL_NAME;
export const SLIPPAGE_MODEL_VERSION = 1;
export const SLIPPAGE_MODEL_SCHEMA_VERSION = '1.0.0';

export const SLIPPAGE_MODEL_LABEL = `${SLIPPAGE_MODEL_NAME}@${SLIPPAGE_MODEL_VERSION}`;

/** Baseline is two adverse ticks per side; the stress suite applies 1.5x. */
export const SLIPPAGE_MODEL_NSE_INTRADAY = {
  model: 'nse-cash-intraday',
  version: 1,
  slippageTicks: 1,
  spreadTicks: 1,
  stressMultiplier: 1.5,
} as const satisfies SlippageModelPayload;
