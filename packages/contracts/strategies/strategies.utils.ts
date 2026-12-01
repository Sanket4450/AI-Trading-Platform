import type { EvaluationInstrumentEligibility } from './strategies.types.js';

/**
 * Runnable instruments first, then the regular symbol A→Z order inside each group.
 * Selectable includes provider-gap instruments, whose classified gaps are excluded from results.
 */
export function sortEvaluationInstruments(
  instruments: readonly EvaluationInstrumentEligibility[],
): EvaluationInstrumentEligibility[] {
  return [...instruments].sort((left, right) => {
    if (left.selectable !== right.selectable) return left.selectable ? -1 : 1;
    return left.symbol.localeCompare(right.symbol);
  });
}
