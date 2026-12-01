import { describe, expect, it } from 'vitest';
import type { EvaluationInstrumentEligibility } from './strategies.types.js';
import { sortEvaluationInstruments } from './strategies.utils.js';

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
