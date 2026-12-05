export interface ConfigurationVersionReference {
  id: string;
  configType: string;
  scopeKey: string;
  version: number;
}

export interface ConfigurationVersion {
  id: string;
  configType: string;
  scopeKey: string;
  version: number;
  payload: Record<string, unknown>;
  payloadHash: string;
  schemaVersion: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  supersedesId: string | null;
  createdBy: string | null;
  createdByName?: string | null;
  supersedes?: ConfigurationVersionReference | null;
  createdAt: string;
  bindings?: {
    id: string;
    strategyVersionId: string;
    role: string;
    strategyCode: string;
    strategyVersion: number;
    boundAt: string;
  }[];
}

export interface ConfigurationDiff {
  left: ConfigurationVersion;
  right: ConfigurationVersion;
  changes: { path: string; left: unknown; right: unknown }[];
}

export interface ConfigurationSummary {
  total: number;
  configTypes: number;
  scopeKeys: number;
}
