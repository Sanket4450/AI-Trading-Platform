import type { Bar } from '../domain/index.js';

/**
 * Pure execution seam shared by the R3 reference evaluator and the R4 simulated engine.
 * The port decides only whether and at what price an order filled; strategy rules decide
 * whether to trade.
 */

export type StrategyExecutionDecision = 'filled' | 'cancelled' | 'rejected';
export type StrategyExecutionReasonCode =
  | 'filled'
  | 'protection_breach'
  | 'no_fill_in_bar'
  | 'invalid_stop'
  | 'unsizeable'
  | 'missing_exit_bar';
export type StrategyExitType = 'stop' | 'target' | 'eod';

/** Pricing inputs the session book needs before it can place a simulated order. */
export interface StrategyExecutionPricing {
  /** Adverse ticks per side, including any stress multiplier. */
  readonly adverseTicks: number;
  /** Conservative buy-side ad-valorem rate used by the cash constraint. */
  readonly estimatedBuyCostRate: number;
}

export interface StrategyEntryOrder {
  readonly instrumentId: string;
  readonly signalAt: Date;
  readonly decisionBarStart: Date;
  readonly decisionBarClose: number;
  readonly decisionBarLow: number;
  readonly stopPrice: number;
  readonly quantity: number;
  /** Protection cap computed from the decision close and the adverse-price model. */
  readonly limitPrice: number;
  readonly tickSize: number;
  /** First one-minute bar after the signal; null when the data set has no next bar. */
  readonly nextBar: Bar | null;
}

export interface StrategyEntryFill {
  readonly decision: StrategyExecutionDecision;
  readonly instrumentId: string;
  readonly signalAt: Date;
  readonly candleStart: Date | null;
  readonly quantity: number;
  readonly limitPrice: number;
  readonly fillPrice: number | null;
  readonly reasonCode: StrategyExecutionReasonCode;
  readonly slippageTicks: number;
  readonly spreadTicks: number;
  readonly stopPrice: number;
  readonly targetPrice: number | null;
}

export interface StrategyExitOrder {
  readonly instrumentId: string;
  readonly exitType: StrategyExitType;
  readonly entryAt: Date;
  readonly entryPrice: number;
  readonly stopPrice: number;
  readonly targetPrice: number;
  readonly quantity: number;
  readonly tickSize: number;
  /** Trigger or end-of-day bar. */
  readonly candleStart: Date;
  readonly bar: Bar;
  /** Fallback EOD sells the last bar's close instead of the 15:15 open. */
  readonly eodUseClose?: boolean;
}

export interface StrategyExitFill {
  readonly instrumentId: string;
  readonly exitType: StrategyExitType;
  readonly candleStart: Date;
  readonly quantity: number;
  readonly fillPrice: number;
  readonly reasonCode: 'filled' | 'missing_exit_bar';
  readonly slippageTicks: number;
  readonly spreadTicks: number;
}

export interface StrategyExecutionFillSet {
  readonly entry: StrategyEntryFill;
  readonly exit: StrategyExitFill;
}

export interface StrategyExecutionPort {
  readonly pricing: StrategyExecutionPricing;
  enter(order: StrategyEntryOrder): StrategyEntryFill;
  markExit(order: StrategyExitOrder): StrategyExitFill | null;
  eod(order: StrategyExitOrder): StrategyExitFill | null;
  /** Net P&L after costs for intraday compounding; null when the port has no accounting. */
  netPnl(fills: StrategyExecutionFillSet): number | null;
}
