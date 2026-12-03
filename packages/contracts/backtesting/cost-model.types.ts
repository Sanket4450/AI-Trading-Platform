/** NSE cash-intraday statutory cost model. Rates are versioned configuration, not law. */
export interface CostModelPayload {
  readonly model: 'nse-cash-intraday';
  readonly version: number;
  readonly brokeragePct: number;
  readonly brokerageCapPerOrder: number;
  readonly sttSellPct: number;
  readonly exchangePct: number;
  readonly sebiPct: number;
  readonly stampBuyPct: number;
  readonly gstPct: number;
  readonly dpChargePerSell: number;
}

export type CostLegSide = 'buy' | 'sell';

/** Rounded paise components for one fill leg. */
export interface CostLegBreakdown {
  readonly brokerage: number;
  readonly stt: number;
  readonly exchange: number;
  readonly sebi: number;
  readonly stamp: number;
  readonly gst: number;
  readonly dp: number;
  readonly total: number;
}

/** Entry and exit legs for a closed round trip. */
export interface CostSet {
  readonly entry: CostLegBreakdown;
  readonly exit: CostLegBreakdown;
  readonly total: number;
}

/** One fill leg handed to the statutory cost model. */
export interface CostLegInput {
  readonly side: CostLegSide;
  readonly quantity: number;
  readonly price: number;
  readonly model: CostModelPayload;
}

/** A completed round trip handed to the statutory cost model. */
export interface CostSetInput {
  readonly quantity: number;
  readonly entryPrice: number;
  readonly exitPrice: number;
  readonly model: CostModelPayload;
}
