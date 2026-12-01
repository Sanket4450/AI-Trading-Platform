export interface Instrument {
  id: string;
  exchangeId: string;
  exchangeCode: string;
  tradingSymbol: string;
  name: string;
  shortName: string | null;
  isin: string | null;
  segment: string;
  instrumentType: string;
  tickSize: string;
  freezeQuantity: string | null;
  isActive: boolean;
  isSyncTarget: boolean;
  listedOn: string | null;
  delistedOn: string | null;
  mappingCount: number;
}

export interface InstrumentMapping {
  id: string;
  providerId: string;
  providerCode: string;
  providerName: string;
  externalKey: string;
  exchangeToken: string | null;
  providerSymbol: string | null;
  providerSegment: string | null;
  isPrimary: boolean;
  validFrom: string;
  validTo: string | null;
}

export interface CorporateAction {
  id: string;
  instrumentId: string;
  symbol: string;
  actionType: string;
  exDate: string;
  ratioNumerator: string | null;
  ratioDenominator: string | null;
  dividendPerShare: string | null;
  priceAdjustmentFactor: string;
  volumeAdjustmentFactor: string;
  source: string;
  status: string;
  notes: string | null;
}

export interface InstrumentCoverageRow {
  instrumentId: string;
  symbol: string;
  name: string;
  isin: string | null;
  segment: string;
  instrumentType: string;
  tickSize: string;
  isActive: boolean;
  listedOn: string | null;
  delistedOn: string | null;
  targetFrom: string | null;
  targetTo: string | null;
  fetchStatus: string | null;
  dataStatus: string | null;
  expectedDays: number | null;
  completeDays: number | null;
  partialDays: number | null;
  missingDays: number | null;
  openCriticalIssues: number | null;
  openWarningIssues: number | null;
  lastSuccessAt: string | null;
  computedAt: string | null;
  /** Live queued/running historical-backfill job, or null when nothing is in flight. */
  activeJobId: string | null;
  /** Live queued/running coverage-recompute job, or null when nothing is in flight. */
  activeRecomputeJobId: string | null;
  mappingCount: number;
}

export interface InstrumentCoverageMonth {
  month: string;
  complete: number;
  partial: number;
  missing: number;
}

export interface InstrumentCoverageDetail extends InstrumentCoverageRow {
  months: InstrumentCoverageMonth[];
}
