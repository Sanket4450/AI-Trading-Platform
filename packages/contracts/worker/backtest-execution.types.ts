import type { Bar, OrbParameters, StrategyInstrument, VolumeSlotSample } from '../domain/index.js';

/** Raw session data the R3 and R4 workers load once per trading day. */
export interface StrategySessionDayRequest {
  readonly day: {
    readonly tradingDate: string;
    readonly isTradingDay: boolean;
    readonly sessionOpen: Date | null;
    readonly sessionClose: Date | null;
    readonly description?: string | null;
  };
  readonly instrumentIds: readonly string[];
  readonly indexInstrument: StrategyInstrument;
  readonly parameters: OrbParameters;
  readonly priorDays: readonly { readonly tradingDate: string }[];
}

export interface StrategySessionDataOmission {
  readonly instrumentId: string;
  readonly tradingDate: string;
  readonly issueId: string;
  readonly attempts: number | null;
  readonly classification: string | null;
  readonly firstSeenAt: Date;
  readonly lastSeenAt: Date;
}

export interface StrategySessionDataCoverage {
  readonly instrumentId: string;
  readonly tradingDate: string;
  readonly expectedBars: number;
  readonly storedBars: number;
}

export interface StrategySessionDayData {
  readonly coverageByInstrument: ReadonlyMap<string, StrategySessionDataCoverage>;
  readonly omissions: readonly StrategySessionDataOmission[];
  readonly omissionByInstrument: ReadonlyMap<string, StrategySessionDataOmission>;
  readonly barsByInstrument: ReadonlyMap<string, readonly Bar[]>;
  readonly indexBars: readonly Bar[];
  readonly indexHistory: readonly Bar[];
  readonly volumeHistory: ReadonlyMap<string, readonly VolumeSlotSample[]>;
  readonly priorDates: readonly string[];
}

export interface StrategyDaySkip {
  readonly instrumentId: string;
  readonly reason: string;
  readonly coverage: {
    readonly expectedBars: number | null;
    readonly storedBars: number | null;
    readonly indexExpectedBars: number | null;
    readonly indexStoredBars: number | null;
  };
}

export interface StrategyDayAssessment {
  readonly marketSkipReason: string | null;
  readonly eligible: readonly StrategyInstrument[];
  readonly skips: readonly StrategyDaySkip[];
  readonly unverifiableExit: readonly string[];
}
