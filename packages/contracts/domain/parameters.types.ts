export type OrbStopMode = 'breakout_candle_low_minus_tick';

export interface OrbParameters {
  readonly strategy?: string;
  readonly openingRangeStart: string;
  readonly openingRangeEnd: string;
  readonly signalTimeframe: '5m';
  readonly entryWindowStart: string;
  readonly entryWindowEnd: string;
  readonly emaFastPeriod: number;
  readonly emaSlowPeriod: number;
  readonly volumeLookbackSessions: number;
  readonly volumeRatioMin: number;
  readonly targetRMultiple: number;
  readonly maxEntriesPerDay: number;
  readonly maxOpenPositions: number;
  readonly eodExitTime: string;
  readonly vwapConfirmation?: boolean;
  readonly stopMode?: OrbStopMode;
  readonly maxEntriesPerStockPerSession?: number;
  readonly priceProtection?: boolean;
  readonly entryProtectionTicks?: number;
  readonly emaLookbackBars?: number;
  readonly marketInstrumentSymbol?: string;
  readonly marketInstrumentExchange?: string;
}

export type ResolvedOrbParameters = Required<Omit<OrbParameters, 'strategy'>> & {
  readonly strategy: string;
};
