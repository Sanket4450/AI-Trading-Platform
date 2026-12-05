/**
 * Plain-data vocabulary for R4 research backtests. Nothing here imports a database,
 * a queue or a framework.
 */

import type { BacktestMetricRow, BacktestMetricValues } from './metrics.types.js';
import type {
  HoldoutUsage,
  PromotionGateKey,
  PromotionReviewResults,
  PromotionReviewStatus,
  PromotionReviewType,
} from './promotion.types.js';

export type BacktestRunMode = 'single' | 'suite';
export type BacktestRunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
export type BacktestWindowType =
  'development' | 'validation' | 'holdout' | 'walk_forward' | 'stress' | 'custom';
export type BacktestWindowStatus = 'queued' | 'running' | 'completed' | 'failed' | 'skipped';

export type BacktestUniverseBasis = 'current_constituents';
export type BacktestTickSizeBasis = 'current';

export type BacktestInstrumentExclusionReason = 'corporate_action_unadjusted';

/** An instrument removed from one window because the action cannot be reconstructed. */
export interface BacktestInstrumentExclusion {
  readonly instrumentId: string;
  readonly symbol: string;
  readonly actionType: string;
  readonly exDate: string;
  readonly reason: BacktestInstrumentExclusionReason;
  readonly priceAdjustmentFactor: string | null;
  readonly volumeAdjustmentFactor: string | null;
}

export interface BacktestUniverseSnapshot {
  readonly basis: BacktestUniverseBasis;
  readonly marketInstrumentId: string | null;
  readonly marketSymbol: string | null;
  readonly instrumentIds: readonly string[];
  readonly instrumentCount: number;
  readonly note?: string;
}

export interface BacktestRunParameters {
  readonly suiteVersion: string | null;
  readonly mode: BacktestRunMode;
  readonly universeBasis: BacktestUniverseBasis;
  readonly tickSizeBasis: BacktestTickSizeBasis;
  readonly costModelVersion: string;
  readonly slippageModelVersion: string;
  readonly parameterHash: string | null;
}

export type BacktestSkipReason =
  | 'no_trading_days'
  | 'corporate_action_unadjusted'
  | 'special_session'
  | 'coverage_missing'
  | 'coverage_partial'
  | 'index_insufficient_coverage'
  | 'index_data_gap'
  | 'provider_omission'
  | 'exit_window_incomplete';

/** Bounded per-window counters. Never one row per skipped instrument-day. */
export interface BacktestWindowSummary {
  readonly tradingDays: number;
  readonly evaluatedDays: number;
  readonly skippedDays: number;
  readonly entryAttempts: number;
  readonly entryFills: number;
  readonly entryUnfilled: number;
  readonly exclusions: number;
  readonly skipsByReason: Readonly<Record<string, number>>;
}

export interface BacktestWindowError {
  readonly code: string;
  readonly message: string;
  readonly day?: string;
  readonly windowId?: string;
}

export interface BacktestWindowParameters {
  readonly suiteVersion: string | null;
  readonly slippageMultiplier: number;
  readonly costModelVersion: string;
  readonly slippageModelVersion: string;
  readonly instrumentExclusions: readonly BacktestInstrumentExclusion[];
}

export interface BacktestDateRange {
  readonly fromDate: string;
  readonly toDate: string;
}

export type BacktestOrderIntentType = 'entry' | 'stop' | 'target' | 'eod';
export type BacktestOrderIntentSide = 'buy' | 'sell';
export type BacktestOrderIntentStatus = 'filled' | 'unfilled' | 'cancelled' | 'rejected';
export type BacktestOrderIntentReasonCode =
  | 'filled'
  | 'protection_breach'
  | 'no_fill_in_bar'
  | 'invalid_stop'
  | 'unsizeable'
  | 'missing_exit_bar';

export interface BacktestOrderIntent {
  readonly id: string;
  readonly backtestRunId: string;
  readonly windowId: string;
  readonly windowType: BacktestWindowType;
  readonly instrumentId: string;
  readonly symbol: string;
  readonly tradeId: string | null;
  readonly intentType: BacktestOrderIntentType;
  readonly side: BacktestOrderIntentSide;
  readonly requestedAt: string;
  readonly candleStart: string;
  readonly limitPrice: number | null;
  readonly quantity: number;
  readonly status: BacktestOrderIntentStatus;
  readonly reasonCode: BacktestOrderIntentReasonCode;
  readonly resolvedAt: string | null;
  readonly fillPrice: number | null;
  readonly slippageTicks: number | null;
  readonly spreadTicks: number | null;
}

export interface BacktestTrade {
  readonly id: string;
  readonly backtestRunId: string;
  readonly windowId: string;
  readonly windowType: BacktestWindowType;
  readonly instrumentId: string;
  readonly symbol: string;
  readonly direction: 'long' | 'short';
  readonly entryAt: string;
  readonly exitAt: string;
  readonly quantity: number;
  readonly entryPrice: number;
  readonly exitPrice: number;
  readonly grossPnl: number;
  readonly costsTotal: number;
  readonly costs: Record<string, unknown>;
  readonly entrySlippageTicks: number | null;
  readonly exitSlippageTicks: number | null;
  readonly initialStop: number | null;
  readonly target: number | null;
  readonly exitReason: string;
}

export interface BacktestEquityPoint {
  readonly windowId: string;
  readonly curveDate: string;
  readonly equity: number;
  readonly cash: number;
  readonly openPnl: number;
  readonly drawdownPct: number;
  readonly exposure: number;
}

export type BacktestSingleWindowType = 'development' | 'validation' | 'holdout' | 'custom';

/** Counts shown on the `/backtests` summary cards. */
export interface BacktestRunSummary {
  readonly total: number;
  readonly queued: number;
  readonly running: number;
  readonly completed: number;
  readonly failed: number;
  readonly cancelled: number;
  /** Runs created in the last 24 hours that reached a terminal status. */
  readonly completed24h: number;
  readonly failed24h: number;
  readonly cancelled24h: number;
  readonly single: number;
  readonly suite: number;
}

/** List/detail row. Decimal database columns are strings, matching the existing API. */
export interface BacktestRun {
  readonly id: string;
  readonly strategyId: string;
  readonly strategyVersionId: string;
  readonly version: number;
  readonly codeRef: string;
  readonly configurationVersionId: string;
  readonly riskConfigurationVersionId: string | null;
  readonly costModelConfigurationVersionId: string | null;
  readonly slippageModelConfigurationVersionId: string | null;
  readonly accountId: string | null;
  readonly datasetFrom: string;
  readonly datasetTo: string;
  readonly initialCapital: string;
  readonly costModelVersion: string;
  readonly slippageModelVersion: string;
  readonly mode: BacktestRunMode;
  readonly suiteVersion: string | null;
  readonly status: BacktestRunStatus;
  readonly parameterHash: string | null;
  readonly universe: Record<string, unknown>;
  readonly parameters: Record<string, unknown>;
  readonly error: BacktestWindowError | null;
  readonly createdAt: string;
  readonly startedAt: string | null;
  readonly finishedAt: string | null;
  readonly jobRunId: string | null;
  readonly windowsTotal?: number;
  readonly windowsCompleted?: number;
}

export interface BacktestConfigurationSnapshot {
  readonly configurationVersionId: string;
  readonly configType: string;
  readonly scopeKey: string;
  readonly version: number;
  readonly payloadHash: string;
}

export interface BacktestRunConfigurations {
  readonly parameters: BacktestConfigurationSnapshot;
  readonly risk: BacktestConfigurationSnapshot | null;
  readonly cost: BacktestConfigurationSnapshot | null;
  readonly slippage: BacktestConfigurationSnapshot | null;
}

export interface BacktestWindow {
  readonly id: string;
  readonly backtestRunId: string;
  readonly windowIndex: number;
  readonly windowType: BacktestWindowType;
  readonly fromDate: string;
  readonly toDate: string;
  readonly status: BacktestWindowStatus;
  readonly parameters: BacktestWindowParameters;
  readonly summary: BacktestWindowSummary;
  readonly error: BacktestWindowError | null;
  readonly startedAt: string | null;
  readonly finishedAt: string | null;
  readonly metrics?: BacktestMetricValues;
}

export interface BacktestRunDetail extends BacktestRun {
  readonly strategyCode: string;
  readonly strategyName: string;
  readonly parameterVersion: number;
  readonly riskVersion: number | null;
  readonly costModelConfigVersion: number | null;
  readonly slippageModelConfigVersion: number | null;
  readonly configurations: BacktestRunConfigurations;
  readonly universeSnapshot: BacktestUniverseSnapshot | null;
  readonly windows: readonly BacktestWindow[];
  readonly summaryMetrics: BacktestMetricValues;
}

export interface BacktestPromotionReview {
  readonly id: string;
  readonly strategyVersionId: string;
  readonly backtestRunId: string | null;
  readonly reviewType: PromotionReviewType;
  readonly status: PromotionReviewStatus;
  readonly thresholds: Record<string, unknown>;
  readonly results: PromotionReviewResults;
  readonly reviewedBy: string | null;
  readonly reviewedAt: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
}

export interface BacktestGateWaiverInput {
  readonly gateKey: PromotionGateKey;
  readonly note: string;
}

export interface BacktestPromotionConfirmation {
  readonly status: PromotionReviewStatus;
  readonly note?: string;
  readonly gateWaivers?: readonly BacktestGateWaiverInput[];
}

/** Shared create input; the Nest DTO validates the same fields at the API boundary. */
export interface BacktestCreateInput {
  readonly mode: BacktestRunMode;
  readonly strategyVersionId: string;
  readonly configurationVersionId?: string;
  readonly riskConfigurationVersionId?: string;
  readonly costModelConfigurationVersionId?: string;
  readonly slippageModelConfigurationVersionId?: string;
  readonly initialCapital: number;
  readonly instrumentIds?: readonly string[];
  readonly fromDate?: string;
  readonly toDate?: string;
  readonly windowType?: BacktestSingleWindowType;
  readonly note?: string;
  readonly stressSlippageMultiplier?: number;
}

/** Promotion-review detail view; keep the holdout warning visible on the dashboard. */
export interface BacktestHoldoutUsage extends HoldoutUsage {
  readonly strategyVersionId: string;
}

/** `GET /backtests/:id/metrics`: run-level when `windowId` is null, otherwise one window. */
export interface BacktestMetricsResponse {
  readonly windowId: string | null;
  readonly metrics: BacktestMetricValues;
  readonly rows: readonly BacktestMetricRow[];
}
