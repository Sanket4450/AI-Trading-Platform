import type {
  Bar,
  EvaluationReasonCode,
  StrategyInstrument,
  StrategyResultDiagnostics,
  StrategySignal,
} from '../domain/index.js';
import type { FiveMinuteBar } from '../trading-engine/index.js';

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
  readonly decisionBar: FiveMinuteBar;
  readonly nextExitAt: Date;
}

export interface ExitResult {
  readonly signal: StrategySignal;
  readonly bar: Bar;
  readonly price: number;
}

