import { ORB_PARAMETER_DEFAULTS } from './parameters.constants.js';
import type { OrbParameters, ResolvedOrbParameters } from './parameters.types.js';

export * from './parameters.constants.js';
export type * from './parameters.types.js';

/** Applies the implementation defaults to an already validated payload. */
export function resolveOrbParameters(parameters: OrbParameters): ResolvedOrbParameters {
  return {
    ...ORB_PARAMETER_DEFAULTS,
    ...parameters,
    strategy: parameters.strategy ?? ORB_PARAMETER_DEFAULTS.strategy,
    vwapConfirmation: parameters.vwapConfirmation ?? ORB_PARAMETER_DEFAULTS.vwapConfirmation,
    stopMode: parameters.stopMode ?? ORB_PARAMETER_DEFAULTS.stopMode,
    maxEntriesPerStockPerSession:
      parameters.maxEntriesPerStockPerSession ??
      ORB_PARAMETER_DEFAULTS.maxEntriesPerStockPerSession,
    priceProtection: parameters.priceProtection ?? ORB_PARAMETER_DEFAULTS.priceProtection,
    entryProtectionTicks:
      parameters.entryProtectionTicks ?? ORB_PARAMETER_DEFAULTS.entryProtectionTicks,
    emaLookbackBars: parameters.emaLookbackBars ?? ORB_PARAMETER_DEFAULTS.emaLookbackBars,
    marketInstrumentSymbol:
      parameters.marketInstrumentSymbol ?? ORB_PARAMETER_DEFAULTS.marketInstrumentSymbol,
    marketInstrumentExchange:
      parameters.marketInstrumentExchange ?? ORB_PARAMETER_DEFAULTS.marketInstrumentExchange,
  };
}
