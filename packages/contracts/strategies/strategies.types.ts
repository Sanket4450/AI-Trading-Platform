export interface Strategy {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: string;
  latestVersion: number | null;
  latestVersionStatus: string | null;
  versionCount: number;
  activeActivations: number;
  runtimeStatus?: string;
  lastEvaluationId?: string | null;
  lastEvaluationStatus?: string | null;
  lastEvaluationAt?: string | null;
}

export interface StrategyRuntime {
  status: string;
  code: string;
  codeRef: string | null;
  implementation: string | null;
  implementationVersion: string | null;
  schemaMatches: boolean | null;
  parameterNames: string[];
  error: string | null;
}

export interface StrategyBinding {
  id: string;
  strategyVersionId: string;
  configurationVersionId: string;
  role: string;
  boundAt: string;
  configType: string;
  scopeKey: string;
  configVersion: number;
  payloadHash: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface StrategyActivation {
  id: string;
  strategyVersionId: string;
  accountId: string;
  accountCode: string;
  mode: string;
  status: string;
  activatedAt: string;
  deactivatedAt: string | null;
}

export interface StrategyVersion {
  id: string;
  strategyId: string;
  version: number;
  codeRef: string;
  parameterSchema: Record<string, unknown>;
  status: string;
  changelog: string | null;
  releasedAt: string | null;
  createdAt: string;
  bindings: StrategyBinding[];
  activations: StrategyActivation[];
  runtimeStatus?: string;
  runtimeError?: string | null;
}

export interface StrategyDetail extends Strategy {
  versions: StrategyVersion[];
  runtime: StrategyRuntime;
}

export interface StrategySummary {
  total: number;
  versions: number;
  activeActivations: number;
}

export interface RunnableVersion {
  id: string;
  version: number;
  codeRef: string;
  runtimeStatus: string;
  parameterHash: string | null;
}

export interface EvaluationRunSummary {
  instrumentDays: number;
  instrumentsWithSignals: number;
  entries: number;
  exits: number;
  skippedDays: number;
  noSignalDays: number;
  excludedDays: number;
  excludedInstruments: number;
}

export interface EvaluationRun {
  id: string;
  strategyVersionId: string;
  version: number;
  codeRef: string;
  configurationVersionId: string;
  riskConfigurationVersionId: string | null;
  fromDate: string;
  toDate: string;
  initialCapital: string;
  status: string;
  note: string | null;
  jobRunId: string | null;
  error: Record<string, unknown> | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  entries?: number;
  exits?: number;
  instrumentDays?: number;
}

export interface EvaluationRunDetail extends EvaluationRun {
  strategyId: string;
  strategyCode: string;
  strategyName: string;
  parameterVersion: number;
  parameterHash: string;
  riskVersion: number | null;
  runtime: StrategyRuntime;
  summary: EvaluationRunSummary;
}

export interface EvaluationResult {
  id: string;
  tradingDate: string;
  instrumentId: string;
  symbol: string;
  name: string;
  status: string;
  reasonCode: string | null;
  diagnostics: Record<string, unknown>;
  signalCount: number;
}

export interface EvaluationInstrumentEligibility {
  id: string;
  symbol: string;
  name: string;
  status: string;
  selectable: boolean;
  tradingDays: number;
  completeDays: number;
  providerGapDays: number;
  unresolvedDays: number;
  firstUnresolvedDate: string | null;
  lastUnresolvedDate: string | null;
}

export interface EvaluationIndexReadiness {
  id: string | null;
  symbol: string | null;
  status: string;
  tradingDays: number;
  completeDays: number;
  providerGapDays: number;
  unresolvedDays: number;
}

export interface EvaluationInstrumentList {
  fromDate: string;
  toDate: string;
  tradingDays: number;
  eligibleCount: number;
  instruments: EvaluationInstrumentEligibility[];
  index: EvaluationIndexReadiness;
}

export interface EvaluationExclusion {
  id: string;
  tradingDate: string;
  instrumentId: string;
  symbol: string;
  name: string;
  scope: string;
  reasonCode: string;
  evidence: Record<string, unknown>;
}

export interface ResearchSignal {
  id: string;
  evaluationRunId: string | null;
  strategyVersionId: string;
  instrumentId: string;
  symbol: string;
  name: string;
  signalAt: string;
  candleStart: string;
  direction: string;
  signalType: string;
  referencePrice: string;
  entryPrice: string | null;
  stopPrice: string | null;
  targetPrice: string | null;
  quantity: string | null;
  evidence?: Record<string, unknown>;
  status: string;
}

export interface ResearchSignalDetail extends ResearchSignal {
  version: number;
  evidence: Record<string, unknown>;
  createdAt: string;
}
