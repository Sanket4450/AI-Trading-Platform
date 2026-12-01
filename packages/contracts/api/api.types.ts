/** Instrument scope resolved for a provider fetch. */
export interface ScopedInstrument {
  instrumentId: string;
  symbol: string;
  name: string;
  tickSize: string;
  listedOn: string | null;
  delistedOn: string | null;
  isActive: boolean;
  externalKey: string | null;
}

export interface FetchScope {
  instrument: ScopedInstrument;
  from: string;
  to: string;
}

/** Result of one system-control diagnostic. */
export interface CheckResult {
  status: 'healthy' | 'unhealthy';
  latencyMs: number | null;
  error?: string;
}

/** One entry in a configuration-version diff. */
export interface JsonDiffEntry {
  path: string;
  left: unknown;
  right: unknown;
}

/** Minimal external-API call row used by the ledger mapper. */
export interface ApiCallRow {
  id: number;
  jobRunId: string | null;
  jobName: string | null;
  instrumentId: string | null;
  instrumentSymbol: string | null;
  startedAt: Date;
  latencyMs: number;
  service: string;
  operation: string;
  requestScope: unknown;
  statusCode: number | null;
  outcome: string;
  errorBody: string | null;
}
