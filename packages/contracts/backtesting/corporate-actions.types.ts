import type {
  BacktestDateRange,
  BacktestInstrumentExclusion,
} from './backtesting.types.js';

export type CorporateActionType =
  | 'split'
  | 'bonus'
  | 'dividend'
  | 'merger'
  | 'demerger'
  | 'rights'
  | 'symbol_change';
export type CorporateActionStatus = 'announced' | 'confirmed' | 'applied';
export type CorporateActionTreatment = 'adjust' | 'noop' | 'exclude';

/** The subset of a `corporate_actions` row the pure engine needs. */
export interface CorporateActionRecord {
  readonly instrumentId: string;
  readonly symbol: string;
  readonly actionType: string;
  readonly status: string;
  readonly exDate: string;
  readonly priceAdjustmentFactor: string | number | null;
  readonly volumeAdjustmentFactor: string | number | null;
}

export interface CorporateActionDecision {
  readonly treatment: CorporateActionTreatment;
  readonly reason: 'corporate_action_unadjusted' | null;
}

export interface CorporateActionAdjustment {
  readonly instrumentId: string;
  readonly actionType: 'split' | 'bonus';
  readonly exDate: string;
  readonly priceFactor: number;
  readonly volumeFactor: number;
}

export interface CorporateActionAssessmentInput {
  readonly actions: readonly CorporateActionRecord[];
  readonly window: BacktestDateRange;
  /** Prior trading sessions in the warm-up, supplied by the calendar-aware caller. */
  readonly warmupDates: readonly string[];
}

export interface CorporateActionAssessment {
  readonly adjustments: readonly CorporateActionAdjustment[];
  readonly exclusions: readonly BacktestInstrumentExclusion[];
}

export interface CorporateActionResult {
  readonly priceFactor: number;
  readonly volumeFactor: number;
}
