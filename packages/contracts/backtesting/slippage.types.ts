/** Versioned adverse-price model: ticks of slippage plus ticks of spread per side. */
export interface SlippageModelPayload {
  readonly model: 'nse-cash-intraday';
  readonly version: number;
  readonly slippageTicks: number;
  readonly spreadTicks: number;
  readonly stressMultiplier: number;
}

/** Resolved adverse movement for one side of a simulated fill. */
export interface AdversePriceModel {
  readonly tickSize: number;
  readonly slippageTicks: number;
  readonly spreadTicks: number;
  readonly stressMultiplier: number;
  readonly adverseTicks: number;
}
