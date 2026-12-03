import type { BacktestMetricKey } from './metrics.types.js';
import type { CostLegBreakdown } from './cost-model.types.js';
import { COST_MODEL_NSE_INTRADAY } from './cost-model.constants.js';
import { SLIPPAGE_MODEL_NSE_INTRADAY } from './slippage.constants.js';

/**
 * Reviewed synthetic fixtures for the R4 engine tests. They encode the expected
 * fills, costs, corporate-action treatments and empty-window metrics from the plan.
 */

export interface FillBarFixture {
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
}

export interface EntryFillScenario {
  readonly label: string;
  readonly decisionClose: number;
  readonly tickSize: number;
  readonly protectionTicks: number;
  readonly adverseTicks: number;
  readonly nextBar: FillBarFixture;
  readonly expected: {
    readonly status: 'filled' | 'cancelled';
    readonly reasonCode: 'filled' | 'protection_breach' | 'no_fill_in_bar';
    readonly fillPrice: number | null;
    readonly limitPrice: number;
  };
}

export interface ExitFillScenario {
  readonly label: string;
  readonly exitType: 'stop' | 'target' | 'eod';
  readonly entryPrice: number;
  readonly stopPrice: number;
  readonly targetPrice: number;
  readonly tickSize: number;
  readonly adverseTicks: number;
  readonly bar: FillBarFixture;
  /** The fallback EOD path sells the last bar's close rather than the 15:15 open. */
  readonly eodUseClose?: boolean;
  readonly expected: {
    readonly reason: 'stop' | 'target' | 'eod';
    readonly price: number;
  };
}

export interface CorporateActionScenario {
  readonly label: string;
  readonly actionType: string;
  readonly status: string;
  readonly exDate: string;
  readonly priceAdjustmentFactor: string;
  readonly volumeAdjustmentFactor: string;
  readonly expected: {
    readonly treatment: 'adjust' | 'exclude' | 'noop';
    readonly reason: string | null;
  };
}

export const COST_MODEL_WORKED_EXAMPLE = {
  label: 'Buy 100 at 100.00, sell 100 at 101.00',
  model: COST_MODEL_NSE_INTRADAY,
  quantity: 100,
  entryPrice: 100,
  exitPrice: 101,
  expected: {
    entry: {
      brokerage: 3,
      stt: 0,
      exchange: 0.3,
      sebi: 0.01,
      stamp: 0.3,
      gst: 0.6,
      dp: 0,
      total: 4.21,
    } satisfies CostLegBreakdown,
    exit: {
      brokerage: 3.03,
      stt: 2.53,
      exchange: 0.3,
      sebi: 0.01,
      stamp: 0,
      gst: 0.6,
      dp: 0,
      total: 6.47,
    } satisfies CostLegBreakdown,
    total: 10.68,
  },
  grossPnl: 100,
  netPnl: 89.32,
} as const;

export const SLIPPAGE_FIXTURES = {
  model: SLIPPAGE_MODEL_NSE_INTRADAY,
  baselineAdverseTicks: 2,
  stressMultiplier: 1.5,
  stressAdverseTicks: 3,
} as const;

export const ENTRY_FILL_FIXTURES: readonly EntryFillScenario[] = [
  {
    label: 'normal fill at the protection cap',
    decisionClose: 100,
    tickSize: 0.05,
    protectionTicks: 1,
    adverseTicks: 2,
    nextBar: { open: 100.05, high: 100.3, low: 100, close: 100.2 },
    expected: { status: 'filled', reasonCode: 'filled', fillPrice: 100.15, limitPrice: 100.15 },
  },
  {
    label: 'protection breach cancels and never chases',
    decisionClose: 100,
    tickSize: 0.05,
    protectionTicks: 1,
    adverseTicks: 2,
    nextBar: { open: 100.2, high: 100.4, low: 100.15, close: 100.3 },
    expected: {
      status: 'cancelled',
      reasonCode: 'protection_breach',
      fillPrice: null,
      limitPrice: 100.15,
    },
  },
  {
    label: 'bar high caps the entry below the protection limit',
    decisionClose: 100,
    tickSize: 0.05,
    protectionTicks: 1,
    adverseTicks: 2,
    nextBar: { open: 100, high: 100.1, low: 99.98, close: 100.05 },
    expected: { status: 'filled', reasonCode: 'filled', fillPrice: 100.1, limitPrice: 100.15 },
  },
];

export const EXIT_FILL_FIXTURES: readonly ExitFillScenario[] = [
  {
    label: 'gap-down stop fills at the adverse open',
    exitType: 'stop',
    entryPrice: 100.15,
    stopPrice: 98,
    targetPrice: 103.4,
    tickSize: 0.05,
    adverseTicks: 2,
    bar: { open: 97.5, high: 98.2, low: 97.4, close: 97.8 },
    expected: { reason: 'stop', price: 97.4 },
  },
  {
    label: 'stop touched inside the bar',
    exitType: 'stop',
    entryPrice: 100.15,
    stopPrice: 98,
    targetPrice: 103.4,
    tickSize: 0.05,
    adverseTicks: 2,
    bar: { open: 99, high: 99.5, low: 97.9, close: 98.1 },
    expected: { reason: 'stop', price: 97.9 },
  },
  {
    label: 'target touched from below',
    exitType: 'target',
    entryPrice: 100.15,
    stopPrice: 98,
    targetPrice: 103.4,
    tickSize: 0.05,
    adverseTicks: 2,
    bar: { open: 100.5, high: 103.6, low: 100.4, close: 103.5 },
    expected: { reason: 'target', price: 103.3 },
  },
  {
    label: 'stop wins when one bar touches both stop and target',
    exitType: 'stop',
    entryPrice: 100.15,
    stopPrice: 98,
    targetPrice: 103.4,
    tickSize: 0.05,
    adverseTicks: 2,
    bar: { open: 100, high: 104, low: 97, close: 100 },
    expected: { reason: 'stop', price: 97.9 },
  },
  {
    label: 'gap-up target fills at the adverse open',
    exitType: 'target',
    entryPrice: 100.15,
    stopPrice: 98,
    targetPrice: 103.4,
    tickSize: 0.05,
    adverseTicks: 2,
    bar: { open: 104, high: 104.5, low: 103.8, close: 104.2 },
    expected: { reason: 'target', price: 103.9 },
  },
  {
    label: '15:15 end-of-day bar',
    exitType: 'eod',
    entryPrice: 100.15,
    stopPrice: 98,
    targetPrice: 103.4,
    tickSize: 0.05,
    adverseTicks: 2,
    bar: { open: 101, high: 101.3, low: 100.8, close: 101.1 },
    expected: { reason: 'eod', price: 100.9 },
  },
  {
    label: 'end-of-day fallback uses the last bar before 15:15',
    exitType: 'eod',
    entryPrice: 100.15,
    stopPrice: 98,
    targetPrice: 103.4,
    tickSize: 0.05,
    adverseTicks: 2,
    bar: { open: 100.9, high: 101, low: 100.7, close: 100.95 },
    eodUseClose: true,
    expected: { reason: 'eod', price: 100.85 },
  },
];

export const CORPORATE_ACTION_FIXTURES: readonly CorporateActionScenario[] = [
  {
    label: 'confirmed split with a usable factor is adjusted',
    actionType: 'split',
    status: 'confirmed',
    exDate: '2025-06-02',
    priceAdjustmentFactor: '0.5',
    volumeAdjustmentFactor: '2',
    expected: { treatment: 'adjust', reason: null },
  },
  {
    label: 'bonus volume is adjusted with the price factor',
    actionType: 'bonus',
    status: 'applied',
    exDate: '2025-07-01',
    priceAdjustmentFactor: '0.5',
    volumeAdjustmentFactor: '2',
    expected: { treatment: 'adjust', reason: null },
  },
  {
    label: 'dividend does not adjust OHLC and does not exclude',
    actionType: 'dividend',
    status: 'confirmed',
    exDate: '2025-08-01',
    priceAdjustmentFactor: '1',
    volumeAdjustmentFactor: '1',
    expected: { treatment: 'noop', reason: null },
  },
  {
    label: 'merger excludes the instrument from the window',
    actionType: 'merger',
    status: 'confirmed',
    exDate: '2025-09-01',
    priceAdjustmentFactor: '1',
    volumeAdjustmentFactor: '1',
    expected: { treatment: 'exclude', reason: 'corporate_action_unadjusted' },
  },
  {
    label: 'split with a 1 factor is unadjustable and excludes the instrument',
    actionType: 'split',
    status: 'confirmed',
    exDate: '2025-10-01',
    priceAdjustmentFactor: '1',
    volumeAdjustmentFactor: '1',
    expected: { treatment: 'exclude', reason: 'corporate_action_unadjusted' },
  },
];

export const NO_TRADE_WINDOW_FIXTURE = {
  initialCapital: 100_000,
  tradingDays: 3,
  equity: [100_000, 100_000, 100_000],
  expectedMetrics: {
    trade_count: 0,
    win_count: 0,
    loss_count: 0,
    win_rate: 0,
    net_expectancy: 0,
    max_drawdown_pct: 0,
    return_pct: 0,
    profit_factor: null,
    average_r_multiple: null,
    trading_days: 3,
  } satisfies Partial<Record<BacktestMetricKey, number | null>>,
} as const;
