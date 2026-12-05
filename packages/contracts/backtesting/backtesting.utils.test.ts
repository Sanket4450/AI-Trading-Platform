import { describe, expect, it } from 'vitest';
import {
  backtestMetricLabel,
  backtestMetricUnit,
  formatBacktestMetricValue,
  isTerminalBacktestRunStatus,
} from './backtesting.utils.js';

describe('backtest metric formatting', () => {
  it('uses the catalog label and unit', () => {
    expect(backtestMetricLabel('net_pnl')).toBe('Net P&L');
    expect(backtestMetricUnit('max_drawdown_pct')).toBe('ratio');
    expect(backtestMetricUnit('unknown')).toBe('count');
  });

  it('formats a missing value without inventing one', () => {
    expect(formatBacktestMetricValue(null, 'currency')).toBe('—');
    expect(formatBacktestMetricValue(undefined, 'ratio')).toBe('—');
  });

  it('formats currency, ratios and duration units', () => {
    expect(formatBacktestMetricValue(1234.5, 'currency')).toContain('1,234.50');
    expect(formatBacktestMetricValue(0.0525, 'ratio')).toBe('5.25%');
    expect(formatBacktestMetricValue(12, 'days')).toBe('12 d');
    expect(formatBacktestMetricValue(35, 'minutes')).toBe('35 min');
  });

  it('treats completed, failed and cancelled as terminal', () => {
    expect(isTerminalBacktestRunStatus('completed')).toBe(true);
    expect(isTerminalBacktestRunStatus('failed')).toBe(true);
    expect(isTerminalBacktestRunStatus('cancelled')).toBe(true);
    expect(isTerminalBacktestRunStatus('running')).toBe(false);
  });
});
