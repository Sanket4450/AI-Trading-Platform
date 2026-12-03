import type { CostModelPayload } from './cost-model.types.js';

/** The OHLC slice the fill model reads; timestamps stay with the caller. */
export interface BacktestBarPrices {
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
}

export type BacktestEntryFillStatus = 'filled' | 'cancelled';
export type BacktestEntryFillReason = 'filled' | 'protection_breach' | 'no_fill_in_bar';
export type BacktestEntryRejection = 'invalid_stop' | 'unsizeable';
export type BacktestExitReason = 'stop' | 'target' | 'eod';

export interface EntryProtectionInput {
  readonly decisionClose: number;
  readonly tickSize: number;
  readonly protectionTicks: number;
  readonly adverseTicks: number;
}

export interface EntryFillInput extends EntryProtectionInput {
  readonly nextBar: BacktestBarPrices;
}

/** Entry fill when the protection cap is already computed by the caller. */
export interface EntryFillAtLimitInput {
  readonly limitPrice: number;
  readonly nextBar: BacktestBarPrices;
  readonly tickSize: number;
  readonly adverseTicks: number;
}

export interface EntryFillResult {
  readonly status: BacktestEntryFillStatus;
  readonly reasonCode: BacktestEntryFillReason;
  readonly limitPrice: number;
  readonly fillPrice: number | null;
}

export interface EntrySizingInput {
  readonly equity: number;
  readonly riskPerTradePct: number;
  readonly entryCap: number;
  readonly stopPrice: number;
  readonly costModel: CostModelPayload;
}

export interface EntrySizingResult {
  readonly quantity: number;
  readonly riskPerShareAtCap: number;
  readonly riskBudget: number;
  readonly byRisk: number;
  readonly byCash: number;
  readonly estimatedCostRate: number;
  readonly rejection: BacktestEntryRejection | null;
}

export interface TargetPriceInput {
  readonly fillPrice: number;
  readonly stopPrice: number;
  readonly targetRMultiple: number;
  readonly tickSize: number;
}

export interface ExitFillInput {
  readonly exitType: BacktestExitReason;
  readonly stopPrice: number;
  readonly targetPrice: number;
  readonly tickSize: number;
  readonly adverseTicks: number;
  readonly bar: BacktestBarPrices;
  /** The fallback EOD path sells the last bar's close rather than the 15:15 open. */
  readonly eodUseClose?: boolean;
}

export interface ExitMonitorInput {
  readonly stopPrice: number;
  readonly targetPrice: number;
  readonly tickSize: number;
  readonly adverseTicks: number;
  readonly bar: BacktestBarPrices;
}

export interface ExitMonitorBarsInput {
  readonly stopPrice: number;
  readonly targetPrice: number;
  readonly tickSize: number;
  readonly adverseTicks: number;
  readonly bars: readonly BacktestBarPrices[];
}

export interface ExitFillResult {
  readonly reason: BacktestExitReason;
  readonly price: number;
}

export interface EntrySlippageInput extends EntryFillInput {
  readonly fillPrice: number;
  readonly quantity: number;
}

export interface ExitSlippageInput extends ExitFillInput {
  readonly fillPrice: number;
  readonly quantity: number;
}
