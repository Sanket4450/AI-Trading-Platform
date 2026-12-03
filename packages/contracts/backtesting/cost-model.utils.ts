import { roundCurrency } from './backtesting.utils.js';
import type {
  CostLegBreakdown,
  CostLegInput,
  CostModelPayload,
  CostSet,
  CostSetInput,
} from './cost-model.types.js';

/** `nse-cash-intraday@1`; the pinned configuration id remains the source of truth. */
export function costModelLabel(model: Pick<CostModelPayload, 'model' | 'version'>): string {
  return `${model.model}@${model.version}`;
}

export function isCostModelPayload(value: unknown): value is CostModelPayload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  return (
    payload.model === 'nse-cash-intraday' &&
    typeof payload.version === 'number' &&
    typeof payload.brokeragePct === 'number' &&
    typeof payload.brokerageCapPerOrder === 'number' &&
    typeof payload.sttSellPct === 'number' &&
    typeof payload.exchangePct === 'number' &&
    typeof payload.sebiPct === 'number' &&
    typeof payload.stampBuyPct === 'number' &&
    typeof payload.gstPct === 'number' &&
    typeof payload.dpChargePerSell === 'number'
  );
}

/**
 * Buy-side ad-valorem rate used by the cash constraint. The brokerage cap is deliberately
 * ignored so the estimate stays conservative for small orders.
 */
export function estimatedBuyCostRate(model: CostModelPayload): number {
  assertCostModel(model);
  return (
    model.brokeragePct +
    model.exchangePct +
    model.sebiPct +
    model.stampBuyPct +
    model.gstPct * (model.brokeragePct + model.exchangePct + model.sebiPct)
  );
}

/** Statutory cost for one fill leg, rounded to paise before GST and before the total. */
export function computeCostLeg(input: CostLegInput): CostLegBreakdown {
  assertCostModel(input.model);
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new RangeError('quantity must be a positive finite number');
  }
  if (!Number.isFinite(input.price) || input.price <= 0) {
    throw new RangeError('price must be a positive finite number');
  }

  const model = input.model;
  const notional = input.price * input.quantity;
  const brokerage = roundCurrency(
    Math.min(notional * model.brokeragePct, model.brokerageCapPerOrder),
  );
  const stt = input.side === 'sell' ? roundCurrency(notional * model.sttSellPct) : 0;
  const exchange = roundCurrency(notional * model.exchangePct);
  const sebi = roundCurrency(notional * model.sebiPct);
  const stamp = input.side === 'buy' ? roundCurrency(notional * model.stampBuyPct) : 0;
  const dp = input.side === 'sell' ? roundCurrency(model.dpChargePerSell) : 0;
  const gst = roundCurrency((brokerage + exchange + sebi) * model.gstPct);
  const total = roundCurrency(brokerage + stt + exchange + sebi + stamp + gst + dp);

  return { brokerage, stt, exchange, sebi, stamp, gst, dp, total };
}

/** Entry and exit legs plus their sum for one closed round trip. */
export function computeCostSet(input: CostSetInput): CostSet {
  const entry = computeCostLeg({
    side: 'buy',
    quantity: input.quantity,
    price: input.entryPrice,
    model: input.model,
  });
  const exit = computeCostLeg({
    side: 'sell',
    quantity: input.quantity,
    price: input.exitPrice,
    model: input.model,
  });
  return {
    entry,
    exit,
    total: roundCurrency(entry.total + exit.total),
  };
}

function assertCostModel(model: CostModelPayload): void {
  if (!isCostModelPayload(model)) {
    throw new TypeError('Invalid NSE cash-intraday cost model payload');
  }
  const rates: Array<[string, number]> = [
    ['brokeragePct', model.brokeragePct],
    ['brokerageCapPerOrder', model.brokerageCapPerOrder],
    ['sttSellPct', model.sttSellPct],
    ['exchangePct', model.exchangePct],
    ['sebiPct', model.sebiPct],
    ['stampBuyPct', model.stampBuyPct],
    ['gstPct', model.gstPct],
    ['dpChargePerSell', model.dpChargePerSell],
  ];
  for (const [name, value] of rates) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`Cost model ${name} must be a non-negative finite number`);
    }
  }
}
