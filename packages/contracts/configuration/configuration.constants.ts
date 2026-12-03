/** Configuration document families accepted by the version API. */
export const CONFIGURATION_TYPES = [
  'strategy',
  'risk',
  'system',
  'cost_model',
  'slippage_model',
] as const;

export const BINDING_ROLES = ['parameters', 'risk', 'execution', 'cost', 'slippage'] as const;

/** Seed payload offered when an operator creates a risk version from the settings screen. */
export const DEFAULT_RISK_PAYLOAD = JSON.stringify(
  {
    riskPerTradePct: 0.005,
    dailyLossLimitPct: 0.01,
    maxOpenPositions: 1,
    maxEntriesPerDay: 2,
    maxDrawdownPct: 0.08,
    killSwitchEnabled: true,
  },
  null,
  2,
);
