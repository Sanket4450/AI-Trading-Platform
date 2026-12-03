import type { SlippageModelPayload } from './slippage.types.js';

export function slippageModelLabel(
  model: Pick<SlippageModelPayload, 'model' | 'version'>,
): string {
  return `${model.model}@${model.version}`;
}

/** Baseline adverse ticks per side before a scenario multiplier. */
export function baseAdverseTicks(
  model: Pick<SlippageModelPayload, 'slippageTicks' | 'spreadTicks'>,
): number {
  return model.slippageTicks + model.spreadTicks;
}

/** Adverse ticks per side under a stress multiplier. */
export function adverseTicksFor(
  model: Pick<SlippageModelPayload, 'slippageTicks' | 'spreadTicks'>,
  multiplier = 1,
): number {
  return baseAdverseTicks(model) * multiplier;
}

export function isSlippageModelPayload(value: unknown): value is SlippageModelPayload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  return (
    payload.model === 'nse-cash-intraday' &&
    typeof payload.version === 'number' &&
    typeof payload.slippageTicks === 'number' &&
    typeof payload.spreadTicks === 'number' &&
    typeof payload.stressMultiplier === 'number'
  );
}
