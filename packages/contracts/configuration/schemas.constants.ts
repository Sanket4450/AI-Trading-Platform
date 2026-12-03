import { COST_MODEL_NAME } from '../backtesting/cost-model.constants.js';
import { SLIPPAGE_MODEL_NAME } from '../backtesting/slippage.constants.js';

export const riskConfigurationSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'riskPerTradePct',
    'dailyLossLimitPct',
    'maxOpenPositions',
    'maxEntriesPerDay',
    'maxDrawdownPct',
    'killSwitchEnabled',
  ],
  properties: {
    riskPerTradePct: { type: 'number', exclusiveMinimum: 0, maximum: 1 },
    dailyLossLimitPct: { type: 'number', exclusiveMinimum: 0, maximum: 1 },
    maxOpenPositions: { type: 'integer', minimum: 1 },
    maxEntriesPerDay: { type: 'integer', minimum: 1 },
    maxDrawdownPct: { type: 'number', minimum: 0, maximum: 1 },
    killSwitchEnabled: { type: 'boolean' },
    staleDataSeconds: { type: 'integer', minimum: 1 },
    requireProtectiveOrder: { type: 'boolean' },
  },
} as const;

export const systemConfigurationSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['tradingMode', 'marketTimezone', 'dataStartDate', 'baseCurrency'],
  properties: {
    tradingMode: { type: 'string', enum: ['offline', 'research', 'backtesting'] },
    marketTimezone: { type: 'string' },
    dataStartDate: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    baseCurrency: { type: 'string', enum: ['INR'] },
  },
} as const;

/** Pinned NSE cash-intraday statutory model; a rate change creates a new version. */
export const costModelConfigurationSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'model',
    'version',
    'brokeragePct',
    'brokerageCapPerOrder',
    'sttSellPct',
    'exchangePct',
    'sebiPct',
    'stampBuyPct',
    'gstPct',
    'dpChargePerSell',
  ],
  properties: {
    model: { type: 'string', enum: [COST_MODEL_NAME] },
    version: { type: 'integer', minimum: 1 },
    brokeragePct: { type: 'number', minimum: 0, maximum: 1 },
    brokerageCapPerOrder: { type: 'number', minimum: 0 },
    sttSellPct: { type: 'number', minimum: 0, maximum: 1 },
    exchangePct: { type: 'number', minimum: 0, maximum: 1 },
    sebiPct: { type: 'number', minimum: 0, maximum: 1 },
    stampBuyPct: { type: 'number', minimum: 0, maximum: 1 },
    gstPct: { type: 'number', minimum: 0, maximum: 1 },
    dpChargePerSell: { type: 'number', minimum: 0 },
  },
} as const;

/** Pinned adverse-price model; a tick change creates a new version. */
export const slippageModelConfigurationSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['model', 'version', 'slippageTicks', 'spreadTicks', 'stressMultiplier'],
  properties: {
    model: { type: 'string', enum: [SLIPPAGE_MODEL_NAME] },
    version: { type: 'integer', minimum: 1 },
    slippageTicks: { type: 'integer', minimum: 0, maximum: 100 },
    spreadTicks: { type: 'integer', minimum: 0, maximum: 100 },
    stressMultiplier: { type: 'number', minimum: 1, maximum: 10 },
  },
} as const;
