/** Cross-app contracts: constants, types and pure utilities shared by api, web and worker. */

export * from './domain/index.js';

export { IS_PUBLIC_KEY, SESSION_COOKIE } from './auth/auth.constants.js';
export type {
  AuthenticatedUser,
  LoginResult,
  PublicUser,
  SessionUser,
} from './auth/auth.types.js';
export { userInitials } from './auth/auth.utils.js';

export { CREDENTIAL_TYPES } from './accounts/accounts.constants.js';
export type {
  Account,
  AccountAccess,
  AccountPermission,
  AccountSummary,
  EquitySnapshot,
  TradingSession,
} from './accounts/accounts.types.js';

export type {
  CorporateAction,
  Instrument,
  InstrumentCoverageDetail,
  InstrumentCoverageMonth,
  InstrumentCoverageRow,
  InstrumentMapping,
} from './instruments/instruments.types.js';
export {
  CORPORATE_ACTION_TYPES,
  DATA_STATUSES,
  FETCH_STATUSES,
  INSTRUMENT_SEGMENTS,
} from './instruments/instruments.constants.js';

export type {
  CoverageActionCopy,
  CoverageDayDetail,
  CoverageRow,
  CoverageSignal,
} from './coverage/coverage.types.js';
export { COVERAGE_GAP_STATUSES } from './coverage/coverage.constants.js';
export {
  coverageCancelCopy,
  coverageFetchCopy,
  coverageRecomputeCopy,
} from './coverage/coverage.utils.js';

export type {
  EvaluationExclusion,
  EvaluationIndexReadiness,
  EvaluationInstrumentEligibility,
  EvaluationInstrumentList,
  EvaluationResult,
  EvaluationRun,
  EvaluationRunDetail,
  EvaluationRunSummary,
  ResearchSignal,
  ResearchSignalDetail,
  RunnableVersion,
  Strategy,
  StrategyActivation,
  StrategyBinding,
  StrategyDetail,
  StrategyRuntime,
  StrategySummary,
  StrategyVersion,
} from './strategies/strategies.types.js';
export { DEFAULT_PARAMETER_SCHEMA } from './strategies/strategies.constants.js';
export {
  evaluationInstrumentReadinessHint,
  sortEvaluationInstruments,
} from './strategies/strategies.utils.js';

export type {
  ConfigurationDiff,
  ConfigurationSummary,
  ConfigurationVersion,
  ConfigurationVersionReference,
} from './configuration/configuration.types.js';
export {
  BINDING_ROLES,
  CONFIGURATION_TYPES,
  DEFAULT_RISK_PAYLOAD,
} from './configuration/configuration.constants.js';

export type {
  AuditDetail,
  AuditRow,
  AuditSummary,
} from './audit/audit.types.js';

export type {
  ProviderBudgetStatus,
  ProviderStatus,
  SystemSetting,
} from './settings/settings.types.js';

export type {
  HealthCheck,
  HealthResponse,
  SystemStatus,
} from './system/system.types.js';

export type { Overview } from './overview/overview.types.js';

export type {
  IssueGapRun,
  IssuePreview,
  IssueSummary,
  IssueSummaryRow,
  SystemIssue,
} from './issues/issues.types.js';
export {
  ENUM_ISSUE_FIELDS,
  GROUPED_ISSUE_KEYS,
  INTERNAL_ISSUE_FIELDS,
  ISSUE_DATE_ONLY_PATTERN,
  ISSUE_DESCRIPTIONS,
  ISSUE_FALLBACK_DESCRIPTION,
  ISSUE_FIELD_LABELS,
  ISSUE_TIMESTAMP_PATTERN,
  KIND_OPTIONS,
  SCOPE_OPTIONS,
  SEVERITY_OPTIONS,
  SOURCE_OPTIONS,
} from './issues/issues.constants.js';
export {
  asRecord,
  formatIssueScalar,
  isGapRunList,
  isInternalIssueField,
  isRenderableIssueField,
  issueDescription,
  issueError,
  issueFieldLabel,
  issuePreview,
  issueWindow,
} from './issues/issues.utils.js';

export type {
  JobDetail,
  JobEvent,
  JobListResponse,
  JobProgress,
  JobRun,
  JobRunSummary,
  JobStage,
  JobStats,
} from './jobs/jobs.types.js';
export {
  API_CALLS_LIVE_REFRESH_MS,
  JOB_PANEL_HEIGHT,
  JOB_PANEL_MAX_HEIGHT_PX,
  JOB_PANEL_MIN_HEIGHT_PX,
  JOB_STATUS_OPTIONS,
  JOBS_SOCKET_NAMESPACE,
  TIMELINE_EVENT_WINDOW,
} from './jobs/jobs.constants.js';
export { eventFigures, progressFromEvent } from './jobs/jobs.utils.js';

export type {
  ApiCallOutcomeCount,
  ApiCallScope,
  ApiCallSummary,
  ApiOutcomeMeta,
  ExternalApiCall,
  ExternalApiCallPage,
} from './api-calls/api-calls.types.js';
export {
  API_OPERATION_HINTS,
  API_OPERATION_LABELS,
  API_OUTCOME_META,
  API_OUTCOME_OPTIONS,
  API_OUTCOME_ORDER,
  API_PARAM_LABELS,
  API_SCOPE_GROUP_HINTS,
  API_SCOPE_GROUP_LABELS,
  API_SERVICE_LABELS,
  API_SERVICE_OPTIONS,
} from './api-calls/api-calls.constants.js';
export {
  apiOperationHint,
  apiOperationLabel,
  apiOutcomeMeta,
  apiParamLabel,
  apiServiceLabel,
} from './api-calls/api-calls.utils.js';

export type { ApiRequestInit, RequestMeta } from './http/http.types.js';
export {
  API_PROXY_BASE,
  AUTH_PROXY_BASE,
  DEFAULT_API_BASE_URL,
  HEALTH_TIMEOUT_MS,
  SESSION_EXPIRED_PATH,
} from './http/http.constants.js';
export { ApiError, UnauthorizedError, apiErrorMessage } from './http/api-error.js';
export {
  apiMessage,
  formString,
  parseOriginList,
  toList,
  upstreamUrl,
} from './http/http.utils.js';

export type {
  BackLink,
  CoverageDaySearchParams,
  DetailSearchParams,
  InstrumentListSearchParams,
  JobDetailSearchParams,
  JobsListSearchParams,
  RouteMeta,
  RouteSearchParams,
} from './navigation/navigation.types.js';
export {
  COVERAGE_DAY_META,
  COVERAGE_DAY_PATTERN,
  DETAIL_ROUTES,
  EVALUATION_RUN_META,
  EVALUATION_RUN_PATTERN,
  EVALUATIONS_META,
  EVALUATIONS_PATTERN,
  FALLBACK_ROUTE_META,
  FROM_PARAM,
  MAX_RETURN_PATH_LENGTH,
  ORIGIN_PATHS,
  ROUTES,
  SAFE_RETURN_PATH_PATTERN,
  STRATEGY_EVALUATIONS_PATTERN,
} from './navigation/navigation.constants.js';
export {
  backLinkFor,
  detailHref,
  originHref,
  routeMetaFor,
  safeReturnPath,
  searchParamsToQuery,
  withQueryParam,
} from './navigation/navigation.utils.js';

export type { PaginationHrefInput } from './pagination/pagination.types.js';
export {
  DEFAULT_AFTER_PARAM,
  DEFAULT_BEFORE_PARAM,
  DEFAULT_OFFSET_PARAM,
  PAGINATION_KEYS,
} from './pagination/pagination.constants.js';
export {
  paginationHref,
  readCursorValue,
  readLimit,
  readOffset,
} from './pagination/pagination.utils.js';

export {
  formatAction,
  formatSettingKey,
  humanize,
  label,
} from './labels/labels.utils.js';

export {
  DISPLAY_LOCALE,
  DISPLAY_TIME_ZONE,
  MISSING_VALUE,
} from './format/format.constants.js';
export {
  atNoonDate,
  formatClock,
  formatDate,
  formatDateTime,
  formatDuration,
  formatFraction,
  formatLocalDate,
  formatLocalDateTime,
  formatMoney,
  formatNumber,
  formatShortDate,
  parseIsoDate,
  parseLocalDateTimeValue,
  prettyJson,
  toIsoDate,
  toLocalDateTimeValue,
} from './format/format.utils.js';

export {
  DEFAULT_STATUS_TONE,
  STATUS_TONES,
} from './status/status.constants.js';
export { displayStatus, statusTone } from './status/status.utils.js';

export type {
  ApiCallRow,
  CheckResult,
  FetchScope,
  JsonDiffEntry,
  ScopedInstrument,
} from './api/api.types.js';
export {
  CLOSED_JOB_EVENT_TYPES,
  CREDENTIAL_ALGORITHM,
  CREDENTIAL_ENVELOPE_VERSION,
  CREDENTIAL_NONCE_BYTES,
  CREDENTIAL_TAG_BYTES,
  ISO_DATE_PATTERN,
  MAX_EVALUATION_DAYS,
  TERMINAL_EVALUATION_STATUSES,
  TERMINAL_JOB_STATUSES,
} from './api/api.constants.js';
export type {
  BackwardPageInput,
  CursorKey,
  CursorPageInput,
  TimelinePageInput,
} from './api/pagination.types.js';

export {
  API_CALL_RETENTION_DAYS,
  EMA_LOOKBACK_SESSIONS,
  EXTERNAL_API_RECORDER_FLUSH_MS,
  EXTERNAL_API_RECORDER_MAX_BATCH,
  EXTERNAL_API_RECORDER_MAX_BUFFER,
  FINALIZE_LOOKBACK_SESSIONS,
  LIVE_QUEUE_STATES,
  RATE_LIMIT_ACQUIRE_SCRIPT,
  RATE_LIMIT_KEYS,
} from './worker/worker.constants.js';
export { abandonedQueuedJobStatus } from './worker/worker.utils.js';
export type {
  ChunkInput,
  IssueSource,
  RecordIssueInput,
  RecoveredQueuedJob,
} from './worker/worker.types.js';

export type {
  FormMutation,
  LoginFieldErrors,
  MultiSelectOption,
  SelectFilterOption,
  SkeletonColumn,
  StatGridColumns,
  StatTone,
  TableActionIcon,
  TableActionTone,
} from './ui/ui.types.js';
export {
  BADGE_TONE_CLASSES,
  DATE_RANGE_PRESET_DAYS,
  EMAIL_PATTERN,
  EVENT_TYPE_DOT_CLASSES,
  EVENT_TYPE_TEXT_CLASSES,
  JOB_PANEL_HEIGHT_CLASSES,
  KEY_VALUE_COLUMN_CLASSES,
  LIVE_REFRESH_MS,
  LOGIN_TIMEOUT_MS,
  MODE_EXPLANATIONS,
  PICKER_HOUR_OPTIONS,
  PICKER_MINUTE_OPTIONS,
  REFRESH_COALESCE_MS,
  SELECT_EMPTY_VALUE,
  STAGE_TONE_CLASSES,
  STAT_GRID_COLUMN_CLASSES,
  STAT_TONE_CLASSES,
  TABLE_ACTION_TONE_CLASSES,
  TOAST_FLAGS,
  TOAST_SUCCESS_FLAGS,
} from './ui/ui.constants.js';
export { signedValueTone } from './ui/ui.utils.js';
