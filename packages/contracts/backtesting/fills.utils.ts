import { ceilToTick, floorToTick, nearestTick } from '../trading-engine/indicators.utils.js';
import { roundCurrency } from './backtesting.utils.js';
import { estimatedBuyCostRate } from './cost-model.utils.js';
import type {
  BacktestBarPrices,
  EntryFillAtLimitInput,
  EntryFillInput,
  EntryFillResult,
  EntryProtectionInput,
  EntrySizingInput,
  EntrySizingResult,
  EntrySlippageInput,
  ExitFillInput,
  ExitFillResult,
  ExitMonitorBarsInput,
  ExitMonitorInput,
  ExitSlippageInput,
  TargetPriceInput,
} from './fills.types.js';

/** Protection cap: decision close plus protection and adverse ticks, rounded up. */
export function entryLimitPrice(input: EntryProtectionInput): number {
  assertPositiveFinite(input.decisionClose, 'decisionClose');
  assertTickSize(input.tickSize);
  assertNonNegativeFinite(input.protectionTicks, 'protectionTicks');
  assertNonNegativeFinite(input.adverseTicks, 'adverseTicks');
  return ceilToTick(
    input.decisionClose + (input.protectionTicks + input.adverseTicks) * input.tickSize,
    input.tickSize,
  );
}

/** The next one-minute bar decides the entry; a gap through the cap never chases. */
export function simulateEntryFill(input: EntryFillInput): EntryFillResult {
  return entryFillAtAdverse(input, input.adverseTicks);
}

/** Entry fill against a protection cap the caller already rounded. */
export function simulateEntryFillAtLimit(input: EntryFillAtLimitInput): EntryFillResult {
  assertPositiveFinite(input.limitPrice, 'limitPrice');
  assertBarPrices(input.nextBar);
  assertTickSize(input.tickSize);
  assertNonNegativeFinite(input.adverseTicks, 'adverseTicks');
  if (input.nextBar.open > input.limitPrice) {
    return {
      status: 'cancelled',
      reasonCode: 'protection_breach',
      limitPrice: input.limitPrice,
      fillPrice: null,
    };
  }

  const raw = input.nextBar.open + input.adverseTicks * input.tickSize;
  const fillPrice = Math.min(
    input.limitPrice,
    floorToTick(input.nextBar.high, input.tickSize),
    ceilToTick(raw, input.tickSize),
  );
  if (fillPrice > input.nextBar.high || fillPrice < input.nextBar.low || fillPrice <= 0) {
    return {
      status: 'cancelled',
      reasonCode: 'no_fill_in_bar',
      limitPrice: input.limitPrice,
      fillPrice: null,
    };
  }
  return { status: 'filled', reasonCode: 'filled', limitPrice: input.limitPrice, fillPrice };
}

/** Position size at the protection cap, so fill prices cannot leak look-ahead. */
export function sizeEntry(input: EntrySizingInput): EntrySizingResult {
  assertNonNegativeFinite(input.equity, 'equity');
  assertNonNegativeFinite(input.riskPerTradePct, 'riskPerTradePct');
  assertPositiveFinite(input.entryCap, 'entryCap');
  assertPositiveFinite(input.stopPrice, 'stopPrice');
  const estimatedCostRate = estimatedBuyCostRate(input.costModel);
  const riskPerShareAtCap = input.entryCap - input.stopPrice;
  if (riskPerShareAtCap <= 0) {
    return {
      quantity: 0,
      riskPerShareAtCap,
      riskBudget: input.equity * input.riskPerTradePct,
      byRisk: 0,
      byCash: 0,
      estimatedCostRate,
      rejection: 'invalid_stop',
    };
  }

  const riskBudget = input.equity * input.riskPerTradePct;
  const byRisk = Math.floor(riskBudget / riskPerShareAtCap);
  const byCash = Math.floor(input.equity / (input.entryCap * (1 + estimatedCostRate)));
  const sized = Math.min(byRisk, byCash);
  const quantity = sized >= 1 ? sized : 0;
  return {
    quantity,
    riskPerShareAtCap,
    riskBudget,
    byRisk,
    byCash,
    estimatedCostRate,
    rejection: quantity < 1 ? 'unsizeable' : null,
  };
}

/** The target follows the actual fill, not the decision reference price. */
export function targetPriceForFill(input: TargetPriceInput): number {
  assertPositiveFinite(input.fillPrice, 'fillPrice');
  assertPositiveFinite(input.stopPrice, 'stopPrice');
  assertNonNegativeFinite(input.targetRMultiple, 'targetRMultiple');
  assertTickSize(input.tickSize);
  const riskPerShare = input.fillPrice - input.stopPrice;
  if (riskPerShare <= 0) {
    throw new RangeError('fillPrice must be greater than stopPrice');
  }
  return nearestTick(input.fillPrice + input.targetRMultiple * riskPerShare, input.tickSize);
}

/** Stop, target or EOD fill for a single bar; null when the bar does not trigger it. */
export function simulateExitFill(input: ExitFillInput): ExitFillResult | null {
  assertExitInput(input);
  switch (input.exitType) {
    case 'stop':
      return stopFill(input);
    case 'target':
      return targetFill(input);
    case 'eod':
      return eodFill(input);
  }
}

/** Exit monitoring is stop-first so a bar touching both never books the target. */
export function monitorExitBar(input: ExitMonitorInput): ExitFillResult | null {
  assertExitInput({ ...input, exitType: 'stop' });
  const exitInput = { ...input, exitType: 'stop' as const };
  const stop = stopFill(exitInput);
  if (stop) return stop;
  return targetFill({ ...input, exitType: 'target' as const });
}

/** First trigger in the supplied bar sequence; an empty sequence means the path is missing. */
export function monitorExitBars(input: ExitMonitorBarsInput): ExitFillResult | null {
  for (const bar of input.bars) {
    const exit = monitorExitBar({
      stopPrice: input.stopPrice,
      targetPrice: input.targetPrice,
      tickSize: input.tickSize,
      adverseTicks: input.adverseTicks,
      bar,
    });
    if (exit) return exit;
  }
  return null;
}

/** Adverse price movement relative to the same fill with zero adverse ticks. */
export function entrySlippageCost(input: EntrySlippageInput): number {
  assertPositiveFinite(input.fillPrice, 'fillPrice');
  assertPositiveFinite(input.quantity, 'quantity');
  const counterfactual = entryFillAtAdverse(input, 0);
  if (counterfactual.status !== 'filled' || counterfactual.fillPrice === null) return 0;
  return roundCurrency(Math.max(0, (input.fillPrice - counterfactual.fillPrice) * input.quantity));
}

/** Adverse price movement on a sell leg relative to zero adverse ticks. */
export function exitSlippageCost(input: ExitSlippageInput): number {
  assertPositiveFinite(input.fillPrice, 'fillPrice');
  assertPositiveFinite(input.quantity, 'quantity');
  assertExitInput(input);
  const counterfactual = exitCounterfactualPrice(input);
  if (counterfactual === null) return 0;
  return roundCurrency(Math.max(0, (counterfactual - input.fillPrice) * input.quantity));
}

function entryFillAtAdverse(input: EntryFillInput, adverseTicks: number): EntryFillResult {
  assertBarPrices(input.nextBar);
  assertTickSize(input.tickSize);
  assertNonNegativeFinite(adverseTicks, 'adverseTicks');
  const limitPrice = entryLimitPrice(input);
  return simulateEntryFillAtLimit({
    limitPrice,
    nextBar: input.nextBar,
    tickSize: input.tickSize,
    adverseTicks,
  });
}

function stopFill(input: ExitFillInput): ExitFillResult | null {
  if (input.bar.low > input.stopPrice) return null;
  const raw = Math.min(input.bar.open, input.stopPrice) - input.adverseTicks * input.tickSize;
  const price = floorToTick(Math.max(input.bar.low, raw), input.tickSize);
  if (price <= 0) throw new RangeError('stop fill price must be positive');
  return { reason: 'stop', price };
}

function targetFill(input: ExitFillInput): ExitFillResult | null {
  if (input.bar.high < input.targetPrice) return null;
  const raw = Math.max(input.bar.open, input.targetPrice) - input.adverseTicks * input.tickSize;
  const price = floorToTick(Math.min(input.bar.high, raw), input.tickSize);
  if (price <= 0) throw new RangeError('target fill price must be positive');
  return { reason: 'target', price };
}

function eodFill(input: ExitFillInput): ExitFillResult {
  const reference = input.eodUseClose ? input.bar.close : input.bar.open;
  const raw = reference - input.adverseTicks * input.tickSize;
  const price = floorToTick(Math.max(input.bar.low, raw), input.tickSize);
  if (price <= 0) throw new RangeError('EOD fill price must be positive');
  return { reason: 'eod', price };
}

function exitCounterfactualPrice(input: ExitFillInput): number | null {
  switch (input.exitType) {
    case 'stop':
      if (input.bar.low > input.stopPrice) return null;
      return floorToTick(
        Math.max(input.bar.low, Math.min(input.bar.open, input.stopPrice)),
        input.tickSize,
      );
    case 'target':
      if (input.bar.high < input.targetPrice) return null;
      return floorToTick(
        Math.min(input.bar.high, Math.max(input.bar.open, input.targetPrice)),
        input.tickSize,
      );
    case 'eod': {
      const reference = input.eodUseClose ? input.bar.close : input.bar.open;
      return floorToTick(Math.max(input.bar.low, reference), input.tickSize);
    }
  }
}

function assertExitInput(input: ExitFillInput): void {
  assertPositiveFinite(input.stopPrice, 'stopPrice');
  assertPositiveFinite(input.targetPrice, 'targetPrice');
  assertTickSize(input.tickSize);
  assertNonNegativeFinite(input.adverseTicks, 'adverseTicks');
  assertBarPrices(input.bar);
}

function assertBarPrices(bar: BacktestBarPrices): void {
  assertPositiveFinite(bar.open, 'bar.open');
  assertPositiveFinite(bar.high, 'bar.high');
  assertPositiveFinite(bar.low, 'bar.low');
  assertPositiveFinite(bar.close, 'bar.close');
  if (bar.high < bar.low) throw new RangeError('bar.high must be greater than or equal to bar.low');
  if (bar.open > bar.high || bar.open < bar.low) {
    throw new RangeError('bar.open must lie inside the bar range');
  }
}

function assertTickSize(tickSize: number): void {
  if (!Number.isFinite(tickSize) || tickSize <= 0) {
    throw new RangeError('tickSize must be a positive finite number');
  }
}

function assertPositiveFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number`);
  }
}

function assertNonNegativeFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative finite number`);
  }
}
