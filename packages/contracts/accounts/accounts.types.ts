export interface Account {
  id: string;
  code: string;
  displayName: string;
  brokerProviderId: string;
  brokerUserRef: string | null;
  mode: string;
  isActive: boolean;
  openedAt: string | null;
  latestEquityAt: string | null;
  permissionCount: number;
  credentialExpiry: string | null;
  openSessionCount: number;
}

export interface AccountPermission {
  id: string;
  instrumentId: string;
  symbol: string;
  name: string;
  isTradable: boolean;
  productAllowlist: string[];
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface AccountAccess {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  role: string;
  grantedAt: string;
  expiresAt: string | null;
}

export interface EquitySnapshot {
  id: string;
  accountId: string;
  capturedAt: string;
  tradingDate: string;
  snapshotType: string;
  availableCash: string | null;
  source: string;
}

export interface TradingSession {
  id: string;
  tradingDate: string;
  mode: string;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  openingEquity: string | null;
  closingEquity: string | null;
  killSwitchEngaged: boolean;
}

export interface AccountSummary {
  total: number;
  active: number;
  permissionTotal: number;
  credentialsTracked: number;
}
