import type {
  Bar,
  EvaluationReasonCode,
  StrategyInstrument,
  StrategyInstrumentResult,
  StrategyResultDiagnostics,
  StrategySignal,
} from '../domain/index.js';
import type {
  FiveMinuteBar,
  StrategyEntryFill,
  StrategyEntryOrder,
  StrategyExitFill,
  StrategyExitOrder,
} from '../trading-engine/index.js';

export interface Candidate {
  readonly bar: FiveMinuteBar;
  readonly vwap: number;
  readonly market: { close: number; emaFast: number; emaSlow: number };
  readonly volume: { slot: string; median: number; ratio: number };
}

export interface InstrumentAnalysis {
  readonly instrument: StrategyInstrument;
  readonly bars: readonly Bar[];
  readonly fiveMinute: readonly FiveMinuteBar[];
  readonly byStart: ReadonlyMap<number, FiveMinuteBar>;
  readonly openingRange: { high: number; low: number } | null;
  readonly candidates: readonly Candidate[];
  readonly candidateByStart: ReadonlyMap<number, Candidate>;
  readonly skippedReason: EvaluationReasonCode | null;
  readonly noSignalReason: EvaluationReasonCode | null;
  readonly diagnosticsCandidates: StrategyResultDiagnostics['candidates'];
  readonly note?: string;
}

export interface OpenPosition {
  readonly instrument: StrategyInstrument;
  readonly entrySignal: StrategySignal;
  readonly entryFill: StrategyEntryFill;
  readonly decisionBar: FiveMinuteBar;
  readonly nextExitAt: Date;
}

export interface ExitResult {
  readonly signal: StrategySignal;
  readonly bar: Bar;
  readonly price: number;
  readonly fill: StrategyExitFill;
  readonly order: StrategyExitOrder;
}

/** One submitted entry order and the execution port's decision. */
export interface OrbEntryExecution {
  readonly order: StrategyEntryOrder;
  readonly fill: StrategyEntryFill;
}

/** One closed exit order and the execution port's fill. */
export interface OrbExitExecution {
  readonly order: StrategyExitOrder;
  readonly fill: StrategyExitFill;
}

/**
 * R4 session output. `signals` and `results` stay identical to R3; the execution
 * arrays carry the filled and cancelled orders that later stages persist.
 */
export interface OrbSessionResult {
  readonly signals: readonly StrategySignal[];
  readonly results: readonly StrategyInstrumentResult[];
  readonly entryExecutions: readonly OrbEntryExecution[];
  readonly exitExecutions: readonly OrbExitExecution[];
}
