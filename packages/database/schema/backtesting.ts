/**
 * R1/R4 schema: backtesting
 *
 * Generated from context/r1-implementation-plan.html, extended by the R4 backtest plan and
 * reviewed by hand. Cross-table foreign keys, partial unique indexes, partitions and the
 * materialized view live in packages/database/migrations/*.sql because they are easier to
 * express and audit as explicit SQL.
 */

import { sql } from 'drizzle-orm';
import {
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

export const backtestRuns = pgTable(
  'backtest_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    strategyVersionId: uuid('strategy_version_id').notNull(),
    configurationVersionId: uuid('configuration_version_id').notNull(),
    riskConfigurationVersionId: uuid('risk_configuration_version_id'),
    costModelConfigurationVersionId: uuid('cost_model_configuration_version_id'),
    slippageModelConfigurationVersionId: uuid('slippage_model_configuration_version_id'),
    accountId: uuid('account_id'),
    name: varchar('name', { length: 160 }).notNull(),
    datasetFrom: date('dataset_from').notNull(),
    datasetTo: date('dataset_to').notNull(),
    initialCapital: numeric('initial_capital', { precision: 20, scale: 2 }).notNull(),
    costModelVersion: varchar('cost_model_version', { length: 30 }).notNull(),
    slippageModelVersion: varchar('slippage_model_version', { length: 30 }).notNull(),
    status: varchar('status', { length: 20 }).notNull(),
    mode: varchar('mode', { length: 20 }).default('single').notNull(),
    suiteVersion: varchar('suite_version', { length: 30 }),
    parameterHash: char('parameter_hash', { length: 64 }),
    universe: jsonb('universe')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    parameters: jsonb('parameters')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    error: jsonb('error'),
    errorMessage: text('error_message'),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_backtest_runs_strategy_version_id').on(table.strategyVersionId),
    uniqueIndex('uq_backtest_runs_active')
      .on(table.strategyVersionId)
      .where(sql`${table.status} in ('queued','running')`),
    check('chk_backtest_runs_dataset_from_1', sql`${table.datasetTo} >= ${table.datasetFrom}`),
    check('chk_backtest_runs_initial_capital_2', sql`${table.initialCapital} > 0`),
    check(
      'chk_backtest_runs_status_3',
      sql`${table.status} in ('queued', 'running', 'completed', 'failed', 'cancelled')`,
    ),
    check(
      'chk_backtest_runs_started_at_4',
      sql`${table.finishedAt} is null or ${table.startedAt} is null or ${table.finishedAt} >= ${table.startedAt}`,
    ),
    check('chk_backtest_runs_mode', sql`${table.mode} in ('single', 'suite')`),
    check('chk_backtest_runs_universe', sql`jsonb_typeof(${table.universe}) = 'object'`),
    check(
      'chk_backtest_runs_error',
      sql`${table.error} is null or jsonb_typeof(${table.error}) = 'object'`,
    ),
  ],
);

export const backtestWindows = pgTable(
  'backtest_windows',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    backtestRunId: uuid('backtest_run_id').notNull(),
    windowIndex: integer('window_index').notNull(),
    windowType: varchar('window_type', { length: 20 }).notNull(),
    fromDate: date('from_date').notNull(),
    toDate: date('to_date').notNull(),
    parameters: jsonb('parameters')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    summary: jsonb('summary')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    status: varchar('status', { length: 20 }).notNull(),
    error: jsonb('error'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_backtest_windows_index').on(table.backtestRunId, table.windowIndex),
    check('chk_backtest_windows_window_index_1', sql`${table.windowIndex} >= 0`),
    check(
      'chk_backtest_windows_window_type_2',
      sql`${table.windowType} in ('development', 'validation', 'holdout', 'walk_forward', 'stress', 'custom')`,
    ),
    check('chk_backtest_windows_from_date_3', sql`${table.toDate} >= ${table.fromDate}`),
    check(
      'chk_backtest_windows_status_4',
      sql`${table.status} in ('queued', 'running', 'completed', 'failed', 'skipped')`,
    ),
    check(
      'chk_backtest_windows_time',
      sql`${table.finishedAt} is null or ${table.startedAt} is null or ${table.finishedAt} >= ${table.startedAt}`,
    ),
    check(
      'chk_backtest_windows_error',
      sql`${table.error} is null or jsonb_typeof(${table.error}) = 'object'`,
    ),
    check('chk_backtest_windows_summary', sql`jsonb_typeof(${table.summary}) = 'object'`),
  ],
);

export const backtestTrades = pgTable(
  'backtest_trades',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    backtestRunId: uuid('backtest_run_id').notNull(),
    windowId: uuid('window_id').notNull(),
    instrumentId: uuid('instrument_id').notNull(),
    entryAt: timestamp('entry_at', { withTimezone: true }).notNull(),
    exitAt: timestamp('exit_at', { withTimezone: true }).notNull(),
    direction: varchar('direction', { length: 10 }).notNull(),
    quantity: numeric('quantity', { precision: 20, scale: 4 }).notNull(),
    entryPrice: numeric('entry_price', { precision: 20, scale: 4 }).notNull(),
    exitPrice: numeric('exit_price', { precision: 20, scale: 4 }).notNull(),
    grossPnl: numeric('gross_pnl', { precision: 20, scale: 2 }).notNull(),
    costsTotal: numeric('costs_total', { precision: 20, scale: 2 }).default('0').notNull(),
    costs: jsonb('costs')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    entrySlippageTicks: numeric('entry_slippage_ticks', { precision: 10, scale: 4 }),
    exitSlippageTicks: numeric('exit_slippage_ticks', { precision: 10, scale: 4 }),
    initialStop: numeric('initial_stop', { precision: 20, scale: 4 }),
    target: numeric('target', { precision: 20, scale: 4 }),
    exitReason: varchar('exit_reason', { length: 30 }).notNull(),
    signalSnapshot: jsonb('signal_snapshot')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_backtest_trades_backtest_run_id').on(table.backtestRunId),
    index('idx_backtest_trades_instrument_id').on(table.instrumentId),
    uniqueIndex('uq_backtest_trade_window_entry').on(
      table.backtestRunId,
      table.windowId,
      table.instrumentId,
      table.entryAt,
    ),
    check('chk_backtest_trades_entry_at_1', sql`${table.exitAt} is null or ${table.exitAt} > ${table.entryAt}`),
    check('chk_backtest_trades_direction_2', sql`${table.direction} in ('long', 'short')`),
    check('chk_backtest_trades_quantity_3', sql`${table.quantity} > 0`),
    check('chk_backtest_trades_entry_price_4', sql`${table.entryPrice} > 0`),
    check('chk_backtest_trades_exit_price_5', sql`${table.exitPrice} > 0`),
    check('chk_backtest_trades_initial_stop_6', sql`${table.initialStop} > 0`),
    check('chk_backtest_trades_target_7', sql`${table.target} > 0`),
    check(
      'chk_backtest_trades_exit_reason_8',
      sql`${table.exitReason} in ('target', 'stop', 'eod', 'risk', 'strategy_exit')`,
    ),
    check('chk_backtest_trades_costs', sql`jsonb_typeof(${table.costs}) = 'object'`),
  ],
);

export const backtestOrderIntents = pgTable(
  'backtest_order_intents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    backtestRunId: uuid('backtest_run_id').notNull(),
    windowId: uuid('window_id').notNull(),
    instrumentId: uuid('instrument_id').notNull(),
    tradeId: uuid('trade_id'),
    intentType: varchar('intent_type', { length: 10 }).notNull(),
    side: varchar('side', { length: 4 }).notNull(),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull(),
    candleStart: timestamp('candle_start', { withTimezone: true }).notNull(),
    limitPrice: numeric('limit_price', { precision: 20, scale: 4 }),
    quantity: numeric('quantity', { precision: 20, scale: 4 }).notNull(),
    status: varchar('status', { length: 20 }).notNull(),
    reasonCode: varchar('reason_code', { length: 40 }).notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    fillPrice: numeric('fill_price', { precision: 20, scale: 4 }),
    slippageTicks: numeric('slippage_ticks', { precision: 10, scale: 4 }),
    spreadTicks: numeric('spread_ticks', { precision: 10, scale: 4 }),
    costs: jsonb('costs')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    evidence: jsonb('evidence')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_backtest_order_intent_request').on(
      table.backtestRunId,
      table.windowId,
      table.instrumentId,
      table.intentType,
      table.requestedAt,
    ),
    index('idx_backtest_order_intents_timeline').on(
      table.backtestRunId,
      table.windowId,
      table.requestedAt,
    ),
    index('idx_backtest_order_intents_status').on(table.backtestRunId, table.status),
    index('idx_backtest_order_intents_instrument').on(table.backtestRunId, table.instrumentId),
    check(
      'chk_backtest_order_intents_type',
      sql`${table.intentType} in ('entry', 'stop', 'target', 'eod')`,
    ),
    check('chk_backtest_order_intents_side', sql`${table.side} in ('buy', 'sell')`),
    check(
      'chk_backtest_order_intents_side_matches_type',
      sql`(${table.intentType} = 'entry' and ${table.side} = 'buy') or (${table.intentType} <> 'entry' and ${table.side} = 'sell')`,
    ),
    check(
      'chk_backtest_order_intents_status',
      sql`${table.status} in ('filled', 'unfilled', 'cancelled', 'rejected')`,
    ),
    check(
      'chk_backtest_order_intents_reason',
      sql`${table.reasonCode} in ('filled', 'protection_breach', 'no_fill_in_bar', 'invalid_stop', 'unsizeable', 'missing_exit_bar')`,
    ),
    check('chk_backtest_order_intents_quantity', sql`${table.quantity} > 0`),
    check(
      'chk_backtest_order_intents_limit',
      sql`${table.limitPrice} is null or ${table.limitPrice} > 0`,
    ),
    check(
      'chk_backtest_order_intents_filled',
      sql`(${table.status} = 'filled' and ${table.fillPrice} is not null and ${table.fillPrice} > 0 and ${table.resolvedAt} is not null) or (${table.status} <> 'filled' and ${table.fillPrice} is null)`,
    ),
    check(
      'chk_backtest_order_intents_time',
      sql`${table.resolvedAt} is null or ${table.resolvedAt} >= ${table.requestedAt}`,
    ),
    check('chk_backtest_order_intents_costs', sql`jsonb_typeof(${table.costs}) = 'object'`),
    check(
      'chk_backtest_order_intents_evidence',
      sql`jsonb_typeof(${table.evidence}) = 'object'`,
    ),
  ],
);

export const backtestEquityCurve = pgTable(
  'backtest_equity_curve',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    backtestRunId: uuid('backtest_run_id').notNull(),
    windowId: uuid('window_id').notNull(),
    curveDate: date('curve_date').notNull(),
    equity: numeric('equity', { precision: 20, scale: 2 }).notNull(),
    cash: numeric('cash', { precision: 20, scale: 2 }).notNull(),
    openPnl: numeric('open_pnl', { precision: 20, scale: 2 }).default('0').notNull(),
    drawdownPct: numeric('drawdown_pct', { precision: 10, scale: 6 }).notNull(),
    exposure: numeric('exposure', { precision: 20, scale: 2 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_backtest_equity_window_point').on(
      table.backtestRunId,
      table.windowId,
      table.curveDate,
    ),
    check('chk_backtest_equity_curve_drawdown_pct_1', sql`${table.drawdownPct} >= 0`),
    check('chk_backtest_equity_curve_exposure_2', sql`${table.exposure} >= 0`),
  ],
);

export const backtestMetrics = pgTable(
  'backtest_metrics',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    backtestRunId: uuid('backtest_run_id').notNull(),
    windowId: uuid('window_id'),
    metricKey: varchar('metric_key', { length: 60 }).notNull(),
    metricValue: numeric('metric_value', { precision: 28, scale: 10 }).notNull(),
    metricUnit: varchar('metric_unit', { length: 20 }),
    metricGroup: varchar('metric_group', { length: 30 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_backtest_metrics_window_key')
      .on(table.backtestRunId, table.windowId, table.metricKey)
      .where(sql`${table.windowId} is not null`),
    uniqueIndex('uq_backtest_metrics_run_key')
      .on(table.backtestRunId, table.metricKey)
      .where(sql`${table.windowId} is null`),
    index('idx_backtest_metrics_window_group').on(
      table.backtestRunId,
      table.windowId,
      table.metricGroup,
    ),
  ],
);

export const strategyPromotionReviews = pgTable(
  'strategy_promotion_reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    strategyVersionId: uuid('strategy_version_id').notNull(),
    backtestRunId: uuid('backtest_run_id'),
    reviewType: varchar('review_type', { length: 20 }).notNull(),
    status: varchar('status', { length: 20 }).notNull(),
    thresholds: jsonb('thresholds')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    results: jsonb('results')
      .default(sql`'{}'::jsonb`)
      .notNull(),
    reviewedBy: uuid('reviewed_by'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_strategy_promotion_reviews_strategy_version_id').on(table.strategyVersionId),
    uniqueIndex('uq_promotion_review_run_type')
      .on(table.strategyVersionId, table.backtestRunId, table.reviewType)
      .where(sql`${table.backtestRunId} is not null`),
    check(
      'chk_strategy_promotion_reviews_review_type_1',
      sql`${table.reviewType} in ('development', 'validation', 'holdout', 'walk_forward', 'stress', 'paper', 'live_pilot')`,
    ),
    check(
      'chk_strategy_promotion_reviews_status_2',
      sql`${table.status} in ('draft', 'passed', 'failed', 'waived')`,
    ),
  ],
);
