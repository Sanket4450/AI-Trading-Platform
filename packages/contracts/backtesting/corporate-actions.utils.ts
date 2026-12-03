import type { Bar } from '../domain/market.types.js';
import type { BacktestInstrumentExclusion } from './backtesting.types.js';
import { roundPriceValue } from './backtesting.utils.js';
import {
  ADJUSTABLE_CORPORATE_ACTIONS,
  EFFECTIVE_CORPORATE_ACTION_STATUSES,
  UNRECONSTRUCTABLE_CORPORATE_ACTIONS,
} from './corporate-actions.constants.js';
import type {
  CorporateActionAdjustment,
  CorporateActionAssessment,
  CorporateActionAssessmentInput,
  CorporateActionDecision,
  CorporateActionRecord,
  CorporateActionResult,
} from './corporate-actions.types.js';
import { compareIsoDates, rangeContainsDate } from './windows.utils.js';

const ADJUSTABLE_ACTIONS = new Set<string>(ADJUSTABLE_CORPORATE_ACTIONS);
const UNRECONSTRUCTABLE_ACTIONS = new Set<string>(UNRECONSTRUCTABLE_CORPORATE_ACTIONS);
const EFFECTIVE_STATUSES = new Set<string>(EFFECTIVE_CORPORATE_ACTION_STATUSES);

/** Values are only applied while confirmed or applied; announced rows are not effective yet. */
export function isEffectiveCorporateActionStatus(status: string): boolean {
  return EFFECTIVE_STATUSES.has(status);
}

/**
 * Splits and bonuses with usable factors are adjusted; everything that cannot be
 * reconstructed from OHLC alone excludes the instrument from the window.
 */
export function classifyCorporateAction(
  action: Pick<
    CorporateActionRecord,
    'actionType' | 'status' | 'priceAdjustmentFactor' | 'volumeAdjustmentFactor'
  >,
): CorporateActionDecision {
  if (!isEffectiveCorporateActionStatus(action.status)) {
    return { treatment: 'noop', reason: null };
  }
  if (action.actionType === 'dividend') {
    return { treatment: 'noop', reason: null };
  }
  if (ADJUSTABLE_ACTIONS.has(action.actionType)) {
    const price = parseFactor(action.priceAdjustmentFactor);
    const volume = parseFactor(action.volumeAdjustmentFactor);
    if (isUsableFactor(price) && isUsableFactor(volume)) {
      return { treatment: 'adjust', reason: null };
    }
    return { treatment: 'exclude', reason: 'corporate_action_unadjusted' };
  }
  if (UNRECONSTRUCTABLE_ACTIONS.has(action.actionType)) {
    return { treatment: 'exclude', reason: 'corporate_action_unadjusted' };
  }
  return { treatment: 'exclude', reason: 'corporate_action_unadjusted' };
}

/** Divide the window into adjustment factors and bounded instrument exclusions. */
export function assessCorporateActions(
  input: CorporateActionAssessmentInput,
): CorporateActionAssessment {
  const sorted = [...input.actions].sort(
    (left, right) =>
      left.instrumentId.localeCompare(right.instrumentId) ||
      compareIsoDates(left.exDate, right.exDate) ||
      left.actionType.localeCompare(right.actionType),
  );
  const warmup = new Set(input.warmupDates);
  const excluded = new Set<string>();
  const exclusions: BacktestInstrumentExclusion[] = [];
  const adjustments: CorporateActionAdjustment[] = [];

  for (const action of sorted) {
    if (!isEffectiveCorporateActionStatus(action.status)) continue;
    if (!rangeContainsDate(input.window, action.exDate) && !warmup.has(action.exDate)) continue;

    const decision = classifyCorporateAction(action);
    if (decision.treatment === 'exclude') {
      if (excluded.has(action.instrumentId)) continue;
      excluded.add(action.instrumentId);
      exclusions.push({
        instrumentId: action.instrumentId,
        symbol: action.symbol,
        actionType: action.actionType,
        exDate: action.exDate,
        reason: 'corporate_action_unadjusted',
        priceAdjustmentFactor: factorText(action.priceAdjustmentFactor),
        volumeAdjustmentFactor: factorText(action.volumeAdjustmentFactor),
      });
      continue;
    }
    if (decision.treatment === 'adjust') {
      adjustments.push({
        instrumentId: action.instrumentId,
        actionType: action.actionType as 'split' | 'bonus',
        exDate: action.exDate,
        priceFactor: parseFactor(action.priceAdjustmentFactor) as number,
        volumeFactor: parseFactor(action.volumeAdjustmentFactor) as number,
      });
    }
  }

  return {
    adjustments: adjustments.filter((adjustment) => !excluded.has(adjustment.instrumentId)),
    exclusions,
  };
}

/** Multiply every action that is still ahead of the bar date. */
export function corporateActionFactorsAt(
  date: string,
  adjustments: readonly CorporateActionAdjustment[],
): CorporateActionResult {
  let priceFactor = 1;
  let volumeFactor = 1;
  for (const adjustment of adjustments) {
    if (compareIsoDates(adjustment.exDate, date) <= 0) continue;
    priceFactor *= adjustment.priceFactor;
    volumeFactor *= adjustment.volumeFactor;
  }
  return {
    priceFactor: roundPriceValue(priceFactor),
    volumeFactor: roundPriceValue(volumeFactor),
  };
}

export function adjustPriceForCorporateActions(
  price: number,
  date: string,
  adjustments: readonly CorporateActionAdjustment[],
): number {
  return roundPriceValue(price * corporateActionFactorsAt(date, adjustments).priceFactor);
}

export function adjustVolumeForCorporateActions(
  volume: number,
  date: string,
  adjustments: readonly CorporateActionAdjustment[],
): number {
  return roundPriceValue(volume * corporateActionFactorsAt(date, adjustments).volumeFactor);
}

export function adjustBarForCorporateActions(
  bar: Bar,
  tradingDate: string,
  adjustments: readonly CorporateActionAdjustment[],
): Bar {
  const factors = corporateActionFactorsAt(tradingDate, adjustments);
  if (factors.priceFactor === 1 && factors.volumeFactor === 1) return bar;
  return {
    ...bar,
    open: roundPriceValue(bar.open * factors.priceFactor),
    high: roundPriceValue(bar.high * factors.priceFactor),
    low: roundPriceValue(bar.low * factors.priceFactor),
    close: roundPriceValue(bar.close * factors.priceFactor),
    volume: roundPriceValue(bar.volume * factors.volumeFactor),
    ...(bar.vwap === undefined
      ? {}
      : { vwap: roundPriceValue(bar.vwap * factors.priceFactor) }),
  };
}

export function adjustBarsForCorporateActions(
  bars: readonly Bar[],
  tradingDate: string,
  adjustments: readonly CorporateActionAdjustment[],
): Bar[] {
  return bars.map((bar) => adjustBarForCorporateActions(bar, tradingDate, adjustments));
}

export function adjustVolumeSampleForCorporateActions<
  T extends { readonly tradingDate: string; readonly volume: number },
>(sample: T, adjustments: readonly CorporateActionAdjustment[]): T {
  return {
    ...sample,
    volume: adjustVolumeForCorporateActions(
      sample.volume,
      sample.tradingDate,
      adjustments,
    ),
  };
}

function parseFactor(value: string | number | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isUsableFactor(factor: number | null): factor is number {
  return factor !== null && factor > 0 && factor !== 1;
}

function factorText(value: string | number | null): string | null {
  if (value === null) return null;
  return String(value);
}
