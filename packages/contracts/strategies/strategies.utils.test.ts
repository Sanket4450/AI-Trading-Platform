import { describe, expect, it } from 'vitest';
import type { EvaluationInstrumentEligibility } from './strategies.types.js';
import {
  evaluationInstrumentReadinessHint,
  sortEvaluationInstruments,
} from './strategies.utils.js';

function instrument(
  symbol: string,
  selectable: boolean,
): EvaluationInstrumentEligibility {
  return {
    id: symbol,
    symbol,
    name: `${symbol} Ltd`,
    status: selectable ? 'eligible' : 'no_data',
    selectable,
    tradingDays: 10,
    completeDays: selectable ? 10 : 0,
    providerGapDays: 0,
    unresolvedDays: selectable ? 0 : 10,
    firstUnresolvedDate: null,
    lastUnresolvedDate: null,
  };
}

describe('evaluationInstrumentReadinessHint', () => {
  it('shows both provider gaps and unresolved days when both are non-zero', () => {
    expect(
      evaluationInstrumentReadinessHint({
        ...instrument('RELIANCE', false),
        status: 'incomplete',
        providerGapDays: 6,
        unresolvedDays: 3,
      }),
    ).toBe('6 provider gaps · 3 unresolved days');
  });

  it('shows only the count that is non-zero', () => {
    expect(
      evaluationInstrumentReadinessHint({
        ...instrument('INFY', true),
        status: 'eligible_with_provider_gaps',
        providerGapDays: 1,
        unresolvedDays: 0,
      }),
    ).toBe('1 provider gap');
    expect(
      evaluationInstrumentReadinessHint({
        ...instrument('TCS', false),
        status: 'incomplete',
        providerGapDays: 0,
        unresolvedDays: 2,
      }),
    ).toBe('2 unresolved days');
    expect(
      evaluationInstrumentReadinessHint({
        ...instrument('WIPRO', false),
        status: 'incomplete',
        providerGapDays: 0,
        unresolvedDays: 1,
      }),
    ).toBe('1 unresolved day');
  });

  it('labels complete and no-data instruments by their counts only', () => {
    expect(evaluationInstrumentReadinessHint(instrument('ALPHA', true))).toBe('');
    expect(evaluationInstrumentReadinessHint(instrument('ZETA', false))).toBe(
      '10 unresolved days',
    );
  });
});

describe('sortEvaluationInstruments', () => {
  it('puts selectable instruments first, then sorts each group A to Z', () => {
    const sorted = sortEvaluationInstruments([
      instrument('ZETA', false),
      instrument('TCS', true),
      instrument('ALPHA', false),
      instrument('INFY', true),
    ]);

    expect(sorted.map((row) => row.symbol)).toEqual(['INFY', 'TCS', 'ALPHA', 'ZETA']);
  });

  it('treats provider-gap eligibility as selectable', () => {
    const providerGap = { ...instrument('BETA', true), status: 'eligible_with_provider_gaps' };
    const sorted = sortEvaluationInstruments([instrument('ALPHA', false), providerGap]);

    expect(sorted.map((row) => row.symbol)).toEqual(['BETA', 'ALPHA']);
  });

  it('does not mutate the input array', () => {
    const input = [instrument('ZETA', false), instrument('ALPHA', true)];
    sortEvaluationInstruments(input);

    expect(input.map((row) => row.symbol)).toEqual(['ZETA', 'ALPHA']);
  });
});
