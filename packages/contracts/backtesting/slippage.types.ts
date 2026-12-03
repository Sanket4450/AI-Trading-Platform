import type { CostModelPayload } from './cost-model.types.js';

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

/** Versioned inputs used to build the R4 simulated execution port. */
export interface SimulatedExecutionConfig {
  readonly slippageModel: SlippageModelPayload;
  readonly costModel: CostModelPayload;
  /** Scenario multiplier on base adverse ticks; 1 = baseline, 1.5 = stress. */
  readonly adverseMultiplier?: number;
}
