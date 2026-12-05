import type { EvaluationInstrumentEligibility } from './strategies.types.js';

/** Readiness label from the two non-zero counts; complete instruments get no placeholder. */
export function evaluationInstrumentReadinessHint(
  instrument: EvaluationInstrumentEligibility,
): string {
  const parts: string[] = [];
  if (instrument.providerGapDays > 0) {
    parts.push(
      `${instrument.providerGapDays} provider gap${instrument.providerGapDays === 1 ? '' : 's'}`,
    );
  }
  if (instrument.unresolvedDays > 0) {
    parts.push(
      `${instrument.unresolvedDays} unresolved${instrument.unresolvedDays === 1 ? ' day' : ' days'}`,
    );
  }
  return parts.join(' · ');
}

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
