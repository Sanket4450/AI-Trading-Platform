export interface SystemSetting {
  key: string;
  value: unknown;
  description: string | null;
  updatedBy: string | null;
  updatedAt: string;
}

export interface ProviderBudgetStatus {
  availableSecond: number;
  availableMinute: number;
  available30Minutes: number;
  pausedUntil: string | null;
}

export interface ProviderStatus {
  provider: string;
  networkEnabled: boolean;
  apiKeyConfigured: boolean;
  tokenConfigured: boolean;
  baseUrl: string;
  budget: ProviderBudgetStatus | null;
  lastSuccessfulSyncAt: string | null;
  lastSuccessfulBackfillAt: string | null;
  lastSuccessfulIntradayAt: string | null;
  failedRuns24h: number;
  runningChunks: number;
  queuedChunks: number;
  payloadCount: number;
  payloadBytes: string | number;
  oldestPayloadAt: string | null;
}
