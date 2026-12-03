/**
 * R1 schema: strategy
 *
 * Generated from context/r1-implementation-plan.html and then reviewed by hand.
 * Cross-table foreign keys, partial unique indexes, partitions and the
 * materialized view live in packages/database/migrations/*.sql because they
 * are easier to express and audit as explicit SQL.
 */

import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
export const strategies = pgTable(
  'strategies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 60 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    status: varchar('status', { length: 20 }).notNull(),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_strategies_code').on(table.code),
    check(
      'chk_strategies_status_1',
      sql`${table.status} in ('draft', 'research', 'active', 'retired')`,
    ),
  ],
);

export const strategyVersions = pgTable(
  'strategy_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    strategyId: uuid('strategy_id').notNull(),
    version: integer('version').notNull(),
    codeRef: varchar('code_ref', { length: 120 }).notNull(),
    parameterSchema: jsonb('parameter_schema').notNull(),
    status: varchar('status', { length: 20 }).notNull(),
    changelog: text('changelog'),
    releasedAt: timestamp('released_at', { withTimezone: true }),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_strategy_versions_number').on(table.strategyId, table.version),
    check('chk_strategy_versions_version_1', sql`${table.version} > 0`),
    check(
      'chk_strategy_versions_status_2',
      sql`${table.status} in ('draft', 'validated', 'active', 'retired')`,
    ),
  ],
);

export const configurationVersions = pgTable(
  'configuration_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    configType: varchar('config_type', { length: 30 }).notNull(),
    scopeKey: varchar('scope_key', { length: 80 }).notNull(),
    version: integer('version').notNull(),
    payload: jsonb('payload').notNull(),
    payloadHash: char('payload_hash', { length: 64 }).notNull(),
    schemaVersion: varchar('schema_version', { length: 20 }).notNull(),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    supersedesId: uuid('supersedes_id'),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_configuration_versions_number').on(
      table.configType,
      table.scopeKey,
      table.version,
    ),
    index('idx_configuration_versions_scope_key').on(table.scopeKey),
    index('idx_configuration_versions_payload_hash').on(table.payloadHash),
    check(
      'chk_configuration_versions_config_type_1',
      sql`${table.configType} in ('strategy', 'risk', 'system', 'cost_model', 'slippage_model')`,
    ),
    check('chk_configuration_versions_version_2', sql`${table.version} > 0`),
    check(
      'chk_configuration_versions_effective_from_3',
      sql`${table.effectiveTo} is null or ${table.effectiveTo} > ${table.effectiveFrom}`,
    ),
  ],
);

export const strategyConfigBindings = pgTable(
  'strategy_config_bindings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    strategyVersionId: uuid('strategy_version_id').notNull(),
    configurationVersionId: uuid('configuration_version_id').notNull(),
    role: varchar('role', { length: 30 }).notNull(),
    boundAt: timestamp('bound_at', { withTimezone: true }).defaultNow().notNull(),
    boundBy: uuid('bound_by'),
  },
  (table) => [
    uniqueIndex('uq_strategy_config_binding').on(
      table.strategyVersionId,
      table.configurationVersionId,
      table.role,
    ),
    index('idx_strategy_config_bindings_configuration_version_id').on(table.configurationVersionId),
    check(
      'chk_strategy_config_bindings_role_1',
      sql`${table.role} in ('parameters', 'risk', 'execution', 'cost', 'slippage')`,
    ),
  ],
);

export const strategyActivations = pgTable(
  'strategy_activations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    strategyVersionId: uuid('strategy_version_id').notNull(),
    accountId: uuid('account_id').notNull(),
    mode: varchar('mode', { length: 20 }).notNull(),
    status: varchar('status', { length: 20 }).notNull(),
    activatedAt: timestamp('activated_at', { withTimezone: true }).notNull(),
    deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
    activatedBy: uuid('activated_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_strategy_activations_strategy_version_id').on(table.strategyVersionId),
    index('idx_strategy_activations_account_id').on(table.accountId),
    check(
      'chk_strategy_activations_mode_1',
      sql`${table.mode} in ('research', 'backtesting', 'paper', 'live')`,
    ),
    check(
      'chk_strategy_activations_status_2',
      sql`${table.status} in ('scheduled', 'active', 'paused', 'stopped')`,
    ),
    check(
      'chk_strategy_activations_activated_at_3',
      sql`${table.deactivatedAt} is null or ${table.deactivatedAt} > ${table.activatedAt}`,
    ),
  ],
);

export const tradingSessions = pgTable(
  'trading_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id').notNull(),
    tradingDate: date('trading_date').notNull(),
    mode: varchar('mode', { length: 20 }).notNull(),
    status: varchar('status', { length: 20 }).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    openingEquity: numeric('opening_equity', { precision: 20, scale: 2 }),
    closingEquity: numeric('closing_equity', { precision: 20, scale: 2 }),
    killSwitchEngaged: boolean('kill_switch_engaged').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_trading_sessions_account_date_mode').on(
      table.accountId,
      table.tradingDate,
      table.mode,
    ),
    index('idx_trading_sessions_trading_date').on(table.tradingDate),
    check(
      'chk_trading_sessions_mode_1',
      sql`${table.mode} in ('offline', 'research', 'backtesting', 'paper', 'live')`,
    ),
    check(
      'chk_trading_sessions_status_2',
      sql`${table.status} in ('scheduled', 'open', 'closed', 'aborted')`,
    ),
    check(
      'chk_trading_sessions_started_at_3',
      sql`${table.endedAt} is null or ${table.endedAt} > ${table.startedAt}`,
    ),
  ],
);

export const riskEvents = pgTable(  'risk_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tradingSessionId: uuid('trading_session_id').notNull(),
    accountId: uuid('account_id').notNull(),
    strategyVersionId: uuid('strategy_version_id'),
    instrumentId: uuid('instrument_id'),
    eventType: varchar('event_type', { length: 50 }).notNull(),
    severity: varchar('severity', { length: 20 }).notNull(),
    ruleCode: varchar('rule_code', { length: 60 }),
    observedValue: numeric('observed_value', { precision: 20, scale: 4 }),
    limitValue: numeric('limit_value', { precision: 20, scale: 4 }),
    details: jsonb('details')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_risk_events_trading_session_id').on(table.tradingSessionId),
    check(
      'chk_risk_events_event_type_1',
      sql`${table.eventType} in ('limit_breach', 'trade_blocked', 'kill_switch', 'stale_data', 'protective_order_failure', 'reconciliation_mismatch', 'manual_override', 'data_quality_block')`,
    ),
    check('chk_risk_events_severity_2', sql`${table.severity} in ('info', 'warning', 'critical')`),
  ],
);

/** One operator-initiated research run. Pins every input that could change later. */
export const strategyEvaluationRuns = pgTable(
  'strategy_evaluation_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    strategyVersionId: uuid('strategy_version_id').notNull(),
    configurationVersionId: uuid('configuration_version_id').notNull(),
    riskConfigurationVersionId: uuid('risk_configuration_version_id'),
    accountId: uuid('account_id').notNull(),
    fromDate: date('from_date').notNull(),
    toDate: date('to_date').notNull(),
    initialCapital: numeric('initial_capital', { precision: 20, scale: 2 }).notNull(),
    universe: jsonb('universe').notNull(),
    status: varchar('status', { length: 20 }).default('queued').notNull(),
    note: text('note'),
    jobRunId: uuid('job_run_id'),
    error: jsonb('error'),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_evaluation_runs_version_created').on(table.strategyVersionId, table.createdAt),
    index('idx_evaluation_runs_status').on(table.status),
    index('idx_evaluation_runs_job').on(table.jobRunId),
    uniqueIndex('uq_evaluation_runs_active')
      .on(table.strategyVersionId)
      .where(sql`${table.status} in ('queued','running')`),
    check('chk_evaluation_runs_dates', sql`${table.fromDate} <= ${table.toDate}`),
    check('chk_evaluation_runs_capital', sql`${table.initialCapital} > 0`),
    check(
      'chk_evaluation_runs_time',
      sql`${table.finishedAt} is null or ${table.startedAt} is null or ${table.finishedAt} >= ${table.startedAt}`,
    ),
    check(
      'chk_evaluation_runs_status',
      sql`${table.status} in ('queued','running','completed','failed','cancelled')`,
    ),
    check('chk_evaluation_runs_universe', sql`jsonb_typeof(${table.universe}) = 'object'`),
    check(
      'chk_evaluation_runs_error',
      sql`${table.error} is null or jsonb_typeof(${table.error}) = 'object'`,
    ),
  ],
);

/** One row per run, trading date and instrument: the "why no trade" ledger. */
export const strategyEvaluationResults = pgTable(
  'strategy_evaluation_results',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    evaluationRunId: uuid('evaluation_run_id').notNull(),
    tradingDate: date('trading_date').notNull(),
    instrumentId: uuid('instrument_id').notNull(),
    status: varchar('status', { length: 20 }).notNull(),
    reasonCode: varchar('reason_code', { length: 40 }),
    diagnostics: jsonb('diagnostics').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_evaluation_result_day').on(
      table.evaluationRunId,
      table.tradingDate,
      table.instrumentId,
    ),
    index('idx_evaluation_results_day').on(table.evaluationRunId, table.tradingDate),
    index('idx_evaluation_results_status').on(table.evaluationRunId, table.status),
    index('idx_evaluation_results_reason').on(table.evaluationRunId, table.reasonCode),
    index('idx_evaluation_results_instrument').on(table.instrumentId),
    check(
      'chk_evaluation_results_status',
      sql`${table.status} in ('signal','no_signal','skipped')`,
    ),
    check(
      'chk_evaluation_results_reason',
      sql`(${table.status} = 'signal' and ${table.reasonCode} is null) or (${table.status} <> 'signal' and ${table.reasonCode} is not null)`,
    ),
    check(
      'chk_evaluation_results_diagnostics',
      sql`jsonb_typeof(${table.diagnostics}) = 'object'`,
    ),
  ],
);

/**
 * Instrument-days removed from a run because they are classified provider omissions. They are not
 * results: nothing was evaluated and nothing may be inferred from the missing bars.
 */
export const strategyEvaluationExclusions = pgTable(
  'strategy_evaluation_exclusions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    evaluationRunId: uuid('evaluation_run_id').notNull(),
    tradingDate: date('trading_date').notNull(),
    instrumentId: uuid('instrument_id').notNull(),
    scope: varchar('scope', { length: 20 }).notNull(),
    reasonCode: varchar('reason_code', { length: 40 }).notNull(),
    evidence: jsonb('evidence').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_evaluation_exclusion_day').on(
      table.evaluationRunId,
      table.tradingDate,
      table.instrumentId,
    ),
    index('idx_evaluation_exclusions_day').on(table.evaluationRunId, table.tradingDate),
    index('idx_evaluation_exclusions_instrument').on(table.instrumentId),
    check(
      'chk_evaluation_exclusions_scope',
      sql`${table.scope} in ('instrument','market')`,
    ),
    check(
      'chk_evaluation_exclusions_reason',
      sql`${table.reasonCode} in ('provider_omission')`,
    ),
    check(
      'chk_evaluation_exclusions_evidence',
      sql`jsonb_typeof(${table.evidence}) = 'object'`,
    ),
  ],
);
