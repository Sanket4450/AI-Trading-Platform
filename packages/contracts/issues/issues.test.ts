import { describe, expect, it } from 'vitest';
import {
  formatIssueScalar,
  isGapRunList,
  isRenderableIssueField,
  issueDescription,
  issueFieldLabel,
  issueWindow,
} from './issues.utils.js';

describe('issue formatting', () => {
  it('explains each issue kind in plain language', () => {
    expect(issueDescription('coverage_shortfall')).toContain('No minute bars');
    expect(issueDescription('missing_bar')).toContain('one-minute bar');
    expect(issueDescription('gap')).toContain('Consecutive');
    expect(issueDescription('provider_gap')).toContain('provider omission');
    expect(issueDescription('not_a_real_kind')).toContain('needs review');
  });

  it('renders affected periods in IST without raw ISO timestamps', () => {
    const window = issueWindow({
      tradingDate: '2022-03-07',
      windowStart: '2022-03-07T03:45:00.000Z',
      windowEnd: '2022-03-07T10:00:00.000Z',
    });
    expect(window).toContain('7 Mar 2022');
    expect(window).toContain('09:15');
    expect(window).toContain('15:30');
    expect(window).not.toContain('T');

    const range = issueWindow({ from: '2022-03-01', to: '2022-03-31' });
    expect(range).toContain('1 Mar 2022');
    expect(range).toContain('31 Mar 2022');
  });

  it('formats values in operator terms', () => {
    expect(formatIssueScalar('maxGapMinutes', 5)).toBe('5 min');
    expect(formatIssueScalar('stockGapPct', 12.5)).toBe('12.5%');
    expect(formatIssueScalar('impliedFactor', 2)).toBe('2×');
    expect(formatIssueScalar('missingOpen', true)).toBe('Yes');
    expect(formatIssueScalar('candleStart', '2022-03-07T03:54:00.000Z')).not.toContain('T');
    expect(formatIssueScalar('tradingDate', '2022-03-07')).toBe('7 Mar 2022');
  });

  it('turns payload keys into readable labels', () => {
    expect(issueFieldLabel('expectedBars')).toBe('Expected bars');
    expect(issueFieldLabel('maxGapMinutes')).toBe('Largest gap');
    expect(issueFieldLabel('gapRunCount')).toBe('Missing stretches');
    expect(issueFieldLabel('observedGranularity')).toBe('Observed price step');
  });

  it('recognizes gap runs and hides raw structures', () => {
    expect(
      isGapRunList([
        { start: '2022-03-07T03:54:00.000Z', end: '2022-03-07T03:55:00.000Z', minutes: 2 },
      ]),
    ).toBe(true);
    expect(isGapRunList([[1, 2, 3]])).toBe(false);
    expect(isRenderableIssueField('runs', [{ start: 'a', end: 'b', minutes: 1 }])).toBe(true);
    expect(isRenderableIssueField('ruleId', 'DQ-002')).toBe(false);
    expect(isRenderableIssueField('sample', [['2022-03-07', 1, 2]])).toBe(false);
    expect(isRenderableIssueField('sample', ['2022-03-07T03:54:00.000Z'])).toBe(true);
  });
});
