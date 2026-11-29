import { describe, expect, it } from 'vitest';
import {
  assessPreflight,
  assessPreflightDay,
  type PreflightIssue,
} from './preflight.js';

const omission: PreflightIssue = {
  ruleId: 'DQ-027',
  source: 'ingestion',
  kind: 'provider_gap',
  severity: 'critical',
  tradingDate: '2026-09-01',
  blocksPreflightWhenCritical: true,
  classification: 'provider_omission',
};

const gap: PreflightIssue = {
  ruleId: 'DQ-002',
  source: 'validation',
  kind: 'gap',
  severity: 'critical',
  tradingDate: '2026-09-01',
  blocksPreflightWhenCritical: true,
};

const corporateAction: PreflightIssue = {
  ruleId: 'DQ-020',
  source: 'reconciliation',
  kind: 'corporate_action_mismatch',
  severity: 'critical',
  tradingDate: '2026-09-01',
  blocksPreflightWhenCritical: true,
  classification: 'unconfirmed_action',
};

describe('day-scoped preflight', () => {
  it('ignores every issue on a day the run does not need', () => {
    const result = assessPreflightDay({
      tradingDate: '2026-09-01',
      required: false,
      issues: [omission, gap, corporateAction],
    });
    expect(result.status).toBe('eligible');
    expect(result.blockers).toEqual([]);
  });

  it('excludes a needed day with a permanent provider omission', () => {
    const result = assessPreflightDay({
      tradingDate: '2026-09-01',
      required: true,
      issues: [omission, gap],
    });
    expect(result.status).toBe('excluded');
    expect(result.exclusions).toEqual([omission]);
    expect(result.blockers).toEqual([]);
  });

  it('blocks a needed day with an actionable critical finding', () => {
    const result = assessPreflightDay({
      tradingDate: '2026-09-01',
      required: true,
      issues: [corporateAction],
    });
    expect(result.status).toBe('blocked');
    expect(result.blockers).toEqual([corporateAction]);
  });

  it('does not let a permanent omission on another day hide a real blocker', () => {
    const result = assessPreflightDay({
      tradingDate: '2026-09-01',
      required: true,
      issues: [{ ...omission, tradingDate: '2026-08-28' }, gap],
    });
    expect(result.status).toBe('blocked');
    expect(result.blockers).toEqual([gap]);
  });

  it('blocks a required day on an instrument-wide critical finding', () => {
    const result = assessPreflightDay({
      tradingDate: '2026-09-01',
      required: true,
      issues: [
        {
          ruleId: 'DQ-017',
          source: 'ingestion',
          kind: 'mapping_missing',
          severity: 'critical',
          tradingDate: null,
          blocksPreflightWhenCritical: true,
        },
      ],
    });
    expect(result.status).toBe('blocked');
  });

  it('does not block on warnings', () => {
    const result = assessPreflightDay({
      tradingDate: '2026-09-01',
      required: true,
      issues: [{ ...corporateAction, severity: 'warning' }],
    });
    expect(result.status).toBe('eligible');
  });

  it('assesses a batch without requiring every day in the range', () => {
    const results = assessPreflight({
      days: [
        { tradingDate: '2026-08-28', required: false },
        { tradingDate: '2026-09-01', required: true },
      ],
      issues: [omission, gap],
    });
    expect(results.map((result) => result.status)).toEqual(['eligible', 'excluded']);
  });
});
