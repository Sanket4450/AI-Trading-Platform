import './load-env.js';
import postgres from 'postgres';
import { env } from '@ai-trading/configuration';
import {
  canonicalJson,
  hashPayload,
  ORB_CODE_REF,
  ORB_PARAMETER_SCHEMA,
} from '@ai-trading/domain';
import {
  COST_MODEL_NSE_INTRADAY,
  COST_MODEL_SCOPE_KEY,
  COST_MODEL_VERSION,
  SLIPPAGE_MODEL_NSE_INTRADAY,
  SLIPPAGE_MODEL_SCOPE_KEY,
  SLIPPAGE_MODEL_VERSION,
} from '@ai-trading/contracts/backtesting';

const connectionString = env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required to verify the database');
}

const sql = postgres(connectionString, { max: 1, onnotice: () => undefined });

try {
  const [schema] = await sql<{ logical_tables: number; matviews: number }[]>`
    SELECT
      count(*) FILTER (
        WHERE relkind IN ('r', 'p')
          AND relname <> 'schema_migrations'
          AND NOT EXISTS (SELECT 1 FROM pg_inherits WHERE inhrelid = c.oid)
      )::int AS logical_tables,
      count(*) FILTER (WHERE relkind = 'm')::int AS matviews
    FROM pg_class c
    WHERE relnamespace = 'public'::regnamespace
  `;

  const [constraints] = await sql<{ foreign_keys: number; checks: number }[]>`
    SELECT
      count(*) FILTER (WHERE contype = 'f')::int AS foreign_keys,
      count(*) FILTER (WHERE contype = 'c')::int AS checks
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace
  `;

  const [candlePartitions] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM pg_inherits
    WHERE inhparent = 'market_candles_1m'::regclass
  `;
  const [quotePartitions] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM pg_inherits
    WHERE inhparent = 'market_quote_snapshots'::regclass
  `;

  const [orders] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM orders`;
  const [fills] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM fills`;
  const [positions] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM positions`;
  const [missingBindings] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count
    FROM strategy_versions sv
    WHERE NOT EXISTS (
      SELECT 1 FROM strategy_config_bindings b
      WHERE b.strategy_version_id = sv.id AND b.role = 'parameters'
    )
  `;

  const [syncTargets] = await sql<{
    targets: number;
    status_rows: number;
    missing_mappings: number;
  }[]>`
    SELECT
      (SELECT count(*)::int FROM instruments WHERE is_sync_target) AS targets,
      (SELECT count(*)::int
         FROM instruments i
         JOIN instrument_data_status s ON s.instrument_id = i.id
        WHERE i.is_sync_target) AS status_rows,
      (SELECT count(*)::int
         FROM instruments i
        WHERE i.is_sync_target
          AND NOT EXISTS (
            SELECT 1 FROM instrument_provider_mappings p
            WHERE p.instrument_id = i.id AND p.is_primary AND p.valid_to IS NULL
          )) AS missing_mappings
  `;

  const [tickSizes] = await sql<{ invalid: number }[]>`
    SELECT count(*)::int AS invalid FROM instruments WHERE tick_size <= 0 OR tick_size > 5
  `;

  const [calendar] = await sql<{ days: number }[]>`
    SELECT count(DISTINCT tc.trading_date)::int AS days
    FROM trading_calendar tc
    JOIN exchanges e ON e.id = tc.exchange_id
    WHERE e.code = 'NSE'
      AND tc.trading_date BETWEEN '2022-01-01' AND '2027-12-31'
  `;

  const [r2Objects] = await sql<{ tables: number; indexes: number }[]>`
    SELECT
      (SELECT count(*)::int
         FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'instrument_data_status') AS tables,
      (SELECT count(*)::int
         FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname IN ('uq_raw_payload_request_hash', 'uq_job_runs_active_backfill',
                            'uq_system_issues_dedupe', 'idx_job_runs_status_started')) AS indexes
  `;

  const [seed] = await sql<
    {
      users: number;
      accounts: number;
      instruments: number;
      mappings: number;
      sync_targets: number;
      status_rows: number;
      strategies: number;
      strategy_versions: number;
      configurations: number;
      bindings: number;
      permissions: number;
    }[]
  >`
    SELECT
      (SELECT count(*)::int FROM users) AS users,
      (SELECT count(*)::int FROM accounts) AS accounts,
      (SELECT count(*)::int FROM instruments) AS instruments,
      (SELECT count(*)::int FROM instrument_provider_mappings) AS mappings,
      (SELECT count(*)::int FROM instruments WHERE is_sync_target) AS sync_targets,
      (SELECT count(*)::int FROM instrument_data_status) AS status_rows,
      (SELECT count(*)::int FROM strategies) AS strategies,
      (SELECT count(*)::int FROM strategy_versions) AS strategy_versions,
      (SELECT count(*)::int FROM configuration_versions) AS configurations,
      (SELECT count(*)::int FROM strategy_config_bindings) AS bindings,
      (SELECT count(*)::int FROM account_instrument_permissions) AS permissions
  `;

  const [r3Objects] = await sql<{ tables: number; indexes: number }[]>`
    SELECT
      (SELECT count(*)::int
         FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN ('strategy_evaluation_runs', 'strategy_evaluation_results',
                             'strategy_evaluation_exclusions')) AS tables,
      (SELECT count(*)::int
         FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname IN ('uq_evaluation_runs_active', 'uq_evaluation_result_day',
                            'uq_evaluation_exclusion_day',
                            'uq_signals_research_decision', 'uq_signals_live_decision')) AS indexes
  `;

  const [signalShape] = await sql<{ columns: number; checks: number; nullable: boolean }[]>`
    SELECT
      (SELECT count(*)::int
         FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'signals'
          AND column_name IN ('evaluation_run_id', 'trading_session_id')) AS columns,
      (SELECT count(*)::int
         FROM pg_constraint
        WHERE conrelid = 'signals'::regclass
          AND conname IN ('chk_signals_scope', 'chk_signals_quantity_whole',
                          'chk_signals_evidence_object')) AS checks,
      (SELECT is_nullable = 'YES'
         FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'signals'
          AND column_name = 'trading_session_id' LIMIT 1) AS nullable
  `;

  const [droppedColumns] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (table_name, column_name) IN (
        ('providers', 'capabilities'),
        ('raw_provider_payloads', 'http_method'),
        ('raw_provider_payloads', 'http_status'),
        ('market_candles_1m', 'created_at'),
        ('risk_decisions', 'created_at'),
        ('orders', 'order_ref_id'),
        ('reconciliations', 'raw_payload_id')
      )
  `;

  const runnableVersionRows = await sql<
    {
      id: string;
      version: number;
      code_ref: string;
      status: string;
      parameter_schema: unknown;
      bindings: number;
      runnable_versions: number;
    }[]
  >`
    SELECT sv.id, sv.version, sv.code_ref, sv.status, sv.parameter_schema,
           (SELECT count(*)::int FROM strategy_config_bindings b
             WHERE b.strategy_version_id = sv.id AND b.role = 'parameters') AS bindings,
           (SELECT count(*)::int
              FROM strategy_versions rv
              JOIN strategies rs ON rs.id = rv.strategy_id
             WHERE rs.code = 'orb-15m' AND rv.code_ref = ${ORB_CODE_REF}) AS runnable_versions
    FROM strategy_versions sv
    JOIN strategies s ON s.id = sv.strategy_id
    WHERE s.code = 'orb-15m' AND sv.code_ref = ${ORB_CODE_REF}
    ORDER BY sv.version
    LIMIT 1
  `;
  const runnableVersion = runnableVersionRows[0] ?? null;
  const runnableSchemaMatches = runnableVersion
    ? canonicalJson(runnableVersion.parameter_schema) === canonicalJson(ORB_PARAMETER_SCHEMA)
    : false;

  const [r4Schema] = await sql<
    {
      intents_table: number;
      intent_indexes: number;
      trade_columns: number;
      trade_derived: number;
      trade_window_not_null: boolean;
      trade_exit_not_null: boolean;
      trade_unique_index: number;
      window_columns: number;
      run_name_column: number;
      run_columns: number;
      run_active_index: number;
      metric_indexes: number;
      metric_window_column: number;
      equity_window_not_null: boolean;
      equity_index: number;
      review_index: number;
    }[]
  >`
    SELECT
      (SELECT count(*)::int FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'backtest_order_intents') AS intents_table,
      (SELECT count(*)::int FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname IN ('uq_backtest_order_intent_request',
                            'idx_backtest_order_intents_timeline',
                            'idx_backtest_order_intents_status',
                            'idx_backtest_order_intents_instrument')) AS intent_indexes,
      (SELECT count(*)::int FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'backtest_trades'
          AND column_name IN ('costs', 'entry_slippage_ticks', 'exit_slippage_ticks')) AS trade_columns,
      (SELECT count(*)::int FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'backtest_trades'
          AND column_name IN ('net_pnl', 'r_multiple')) AS trade_derived,
      (SELECT is_nullable = 'NO' FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'backtest_trades'
          AND column_name = 'window_id') AS trade_window_not_null,
      (SELECT is_nullable = 'NO' FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'backtest_trades'
          AND column_name = 'exit_at') AS trade_exit_not_null,
      (SELECT count(*)::int FROM pg_indexes
        WHERE schemaname = 'public' AND indexname = 'uq_backtest_trade_window_entry') AS trade_unique_index,
      (SELECT count(*)::int FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'backtest_windows'
          AND column_name IN ('started_at', 'finished_at', 'error', 'summary')) AS window_columns,
      (SELECT count(*)::int FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'backtest_runs'
          AND column_name = 'name') AS run_name_column,
      (SELECT count(*)::int FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'backtest_runs'
          AND column_name IN ('risk_configuration_version_id',
                              'cost_model_configuration_version_id',
                              'slippage_model_configuration_version_id',
                              'parameter_hash', 'universe', 'mode', 'suite_version', 'error')) AS run_columns,
      (SELECT count(*)::int FROM pg_indexes
        WHERE schemaname = 'public' AND indexname = 'uq_backtest_runs_active') AS run_active_index,
      (SELECT count(*)::int FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname IN ('uq_backtest_metrics_window_key',
                            'uq_backtest_metrics_run_key',
                            'idx_backtest_metrics_window_group')) AS metric_indexes,
      (SELECT count(*)::int FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'backtest_metrics'
          AND column_name = 'window_id') AS metric_window_column,
      (SELECT is_nullable = 'NO' FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'backtest_equity_curve'
          AND column_name = 'window_id') AS equity_window_not_null,
      (SELECT count(*)::int FROM pg_indexes
        WHERE schemaname = 'public' AND indexname = 'uq_backtest_equity_window_point') AS equity_index,
      (SELECT count(*)::int FROM pg_indexes
        WHERE schemaname = 'public' AND indexname = 'uq_promotion_review_run_type') AS review_index
  `;

  const [r4Constraints] = await sql<
    {
      config_types: string | null;
      binding_roles: string | null;
      window_types: string | null;
      window_dates: string | null;
      run_dates: string | null;
      run_mode: string | null;
      run_universe: string | null;
    }[]
  >`
    SELECT
      (SELECT pg_get_constraintdef(oid) FROM pg_constraint
        WHERE conname = 'chk_configuration_versions_config_type_1') AS config_types,
      (SELECT pg_get_constraintdef(oid) FROM pg_constraint
        WHERE conname = 'chk_strategy_config_bindings_role_1') AS binding_roles,
      (SELECT pg_get_constraintdef(oid) FROM pg_constraint
        WHERE conname = 'chk_backtest_windows_window_type_2') AS window_types,
      (SELECT pg_get_constraintdef(oid) FROM pg_constraint
        WHERE conname = 'chk_backtest_windows_from_date_3') AS window_dates,
      (SELECT pg_get_constraintdef(oid) FROM pg_constraint
        WHERE conname = 'chk_backtest_runs_dataset_from_1') AS run_dates,
      (SELECT pg_get_constraintdef(oid) FROM pg_constraint
        WHERE conname = 'chk_backtest_runs_mode') AS run_mode,
      (SELECT pg_get_constraintdef(oid) FROM pg_constraint
        WHERE conname = 'chk_backtest_runs_universe') AS run_universe
  `;

  const r4ConfigRows = await sql<
    {
      config_type: string;
      scope_key: string;
      version: number;
      payload: unknown;
      payload_hash: string;
      role: string | null;
    }[]
  >`
    SELECT cv.config_type, cv.scope_key, cv.version, cv.payload, cv.payload_hash, b.role
    FROM configuration_versions cv
    LEFT JOIN strategy_config_bindings b
      ON b.configuration_version_id = cv.id
     AND b.strategy_version_id = ${runnableVersion?.id ?? null}::uuid
    WHERE (cv.config_type = 'cost_model'
           AND cv.scope_key = ${COST_MODEL_SCOPE_KEY}
           AND cv.version = ${COST_MODEL_VERSION})
       OR (cv.config_type = 'slippage_model'
           AND cv.scope_key = ${SLIPPAGE_MODEL_SCOPE_KEY}
           AND cv.version = ${SLIPPAGE_MODEL_VERSION})
  `;
  const costConfig = r4ConfigRows.find((row) => row.config_type === 'cost_model') ?? null;
  const slippageConfig = r4ConfigRows.find((row) => row.config_type === 'slippage_model') ?? null;
  const r4ConfigsMatch =
    r4ConfigRows.length === 2 &&
    costConfig !== null &&
    slippageConfig !== null &&
    costConfig.role === 'cost' &&
    slippageConfig.role === 'slippage' &&
    costConfig.payload_hash === hashPayload(COST_MODEL_NSE_INTRADAY) &&
    slippageConfig.payload_hash === hashPayload(SLIPPAGE_MODEL_NSE_INTRADAY) &&
    costConfig.payload_hash === hashPayload(costConfig.payload) &&
    slippageConfig.payload_hash === hashPayload(slippageConfig.payload);

  const [indexInstruments] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count
    FROM instruments
    WHERE trading_symbol = 'NIFTY 50'
      AND segment = 'NSE_INDEX'
      AND instrument_type = 'INDEX'
      AND is_active = true
  `;

  const [jobNameCheck] = await sql<{ definition: string | null }[]>`
    SELECT pg_get_constraintdef(oid) AS definition
    FROM pg_constraint
    WHERE conname = 'chk_job_runs_name'
    LIMIT 1
  `;

  const [jobStageCheck] = await sql<{ definition: string | null }[]>`
    SELECT pg_get_constraintdef(oid) AS definition
    FROM pg_constraint
    WHERE conname = 'chk_job_run_events_stage'
    LIMIT 1
  `;

  const checks = [
    { name: '60 logical tables', ok: schema.logical_tables === 60, value: schema.logical_tables },
    { name: 'materialized view present', ok: schema.matviews >= 1, value: schema.matviews },
    {
      name: 'candle partitions >= 63',
      ok: candlePartitions.count >= 63,
      value: candlePartitions.count,
    },
    {
      name: 'quote partitions >= 15',
      ok: quotePartitions.count >= 15,
      value: quotePartitions.count,
    },
    { name: 'no live orders', ok: orders.count === 0, value: orders.count },
    { name: 'no live fills', ok: fills.count === 0, value: fills.count },
    { name: 'no live positions', ok: positions.count === 0, value: positions.count },
    {
      name: 'every strategy version has parameters binding',
      ok: missingBindings.count === 0,
      value: missingBindings.count,
    },
    {
      name: '51 instruments are sync targets',
      ok: syncTargets.targets === 51,
      value: syncTargets.targets,
    },
    {
      name: 'every sync target has a status row',
      ok: syncTargets.status_rows === 51,
      value: syncTargets.status_rows,
    },
    {
      name: 'every sync target has a primary mapping',
      ok: syncTargets.missing_mappings === 0,
      value: syncTargets.missing_mappings,
    },
    { name: 'tick sizes are valid', ok: tickSizes.invalid === 0, value: tickSizes.invalid },
    { name: 'calendar covers 2022–2027', ok: calendar.days === 2191, value: calendar.days },
    {
      name: 'R2 tables and indexes exist',
      ok: r2Objects.tables === 1 && r2Objects.indexes === 4,
      value: `${r2Objects.tables} tables / ${r2Objects.indexes} indexes`,
    },
    {
      name: 'R3 evaluation tables and indexes exist',
      ok: r3Objects.tables === 3 && r3Objects.indexes === 5,
      value: `${r3Objects.tables} tables / ${r3Objects.indexes} indexes`,
    },
    {
      name: 'signals has the research scope and checks',
      ok: signalShape.columns === 2 && signalShape.checks === 3 && signalShape.nullable,
      value: `${signalShape.columns} columns / ${signalShape.checks} checks / nullable ${signalShape.nullable}`,
    },
    {
      name: 'seven R3 dead columns are absent',
      ok: droppedColumns.count === 0,
      value: droppedColumns.count,
    },
    {
      name: 'orb-15m has exactly one runnable version that is active and bound',
      ok:
        runnableVersion?.code_ref === ORB_CODE_REF &&
        runnableVersion.status === 'active' &&
        runnableVersion.bindings === 1 &&
        runnableVersion.runnable_versions === 1 &&
        runnableSchemaMatches,
      value: runnableVersion
        ? `v${runnableVersion.version} / ${runnableVersion.code_ref} / ${runnableVersion.status} / versions ${runnableVersion.runnable_versions} / bindings ${runnableVersion.bindings} / schema ${runnableSchemaMatches ? 'match' : 'DIFF'}`
        : 'missing',
    },
    {
      name: 'exactly one NIFTY 50 index instrument',
      ok: indexInstruments.count === 1,
      value: indexInstruments.count,
    },
    {
      name: 'job_runs accepts strategy-evaluation and backtest-execution',
      ok:
        (jobNameCheck.definition?.includes('strategy-evaluation') ?? false) &&
        (jobNameCheck.definition?.includes('backtest-execution') ?? false),
      value: jobNameCheck.definition ? 'present' : 'missing',
    },
    {
      name: 'job_run_events accepts the windows stage',
      ok: jobStageCheck.definition?.includes("'windows'") ?? false,
      value: jobStageCheck.definition ? 'present' : 'missing',
    },
    {
      name: 'R4 backtest tables, columns and indexes exist',
      ok:
        r4Schema.intents_table === 1 &&
        r4Schema.intent_indexes === 4 &&
        r4Schema.trade_columns === 3 &&
        r4Schema.trade_derived === 0 &&
        r4Schema.trade_window_not_null &&
        r4Schema.trade_exit_not_null &&
        r4Schema.trade_unique_index === 1 &&
        r4Schema.window_columns === 4 &&
        r4Schema.run_name_column === 0 &&
        r4Schema.run_columns === 8 &&
        r4Schema.run_active_index === 1 &&
        r4Schema.metric_indexes === 3 &&
        r4Schema.metric_window_column === 1 &&
        r4Schema.equity_window_not_null &&
        r4Schema.equity_index === 1 &&
        r4Schema.review_index === 1,
      value: `${r4Schema.intents_table} intents / ${r4Schema.intent_indexes} intent idx / ${r4Schema.run_columns} run cols / ${r4Schema.metric_indexes} metric idx`,
    },
    {
      name: 'R4 configuration checks accept cost and slippage families',
      ok:
        (r4Constraints.config_types?.includes('cost_model') ?? false) &&
        (r4Constraints.config_types?.includes('slippage_model') ?? false) &&
        (r4Constraints.binding_roles?.includes("'cost'") ?? false) &&
        (r4Constraints.binding_roles?.includes("'slippage'") ?? false),
      value: `${r4Constraints.config_types ? 'config types present' : 'missing'} / ${r4Constraints.binding_roles ? 'roles present' : 'missing'}`,
    },
    {
      name: 'R4 backtest constraints cover mode, universe and windows',
      ok:
        (r4Constraints.window_types?.includes("'custom'") ?? false) &&
        (r4Constraints.window_dates?.includes('>=') ?? false) &&
        (r4Constraints.run_dates?.includes('>=') ?? false) &&
        (r4Constraints.run_mode?.includes("'suite'") ?? false) &&
        (r4Constraints.run_universe?.includes('jsonb_typeof') ?? false),
      value: [
        r4Constraints.window_types ? 'window types' : 'missing window types',
        r4Constraints.window_dates ? 'window dates' : 'missing window dates',
        r4Constraints.run_mode ? 'run mode' : 'missing run mode',
      ].join(' / '),
    },
    {
      name: 'cost and slippage models are seeded and bound to the runnable version',
      ok: r4ConfigsMatch,
      value: r4ConfigRows.length
        ? r4ConfigRows
            .map((row) => `${row.config_type}:v${row.version}:${row.role ?? 'unbound'}`)
            .join(', ')
        : 'missing',
    },
  ];

  console.log('R4 database verification');
  console.table({
    'logical tables': schema.logical_tables,
    matviews: schema.matviews,
    'foreign keys': constraints.foreign_keys,
    'check constraints': constraints.checks,
    'candle partitions': candlePartitions.count,
    'quote partitions': quotePartitions.count,
    'live orders': orders.count,
    'live fills': fills.count,
    'live positions': positions.count,
    'sync targets': syncTargets.targets,
    'status rows': syncTargets.status_rows,
    'calendar days': calendar.days,
  });
  console.table(seed);
  console.table(
    checks.map((check) => ({ check: check.name, ok: check.ok ? 'yes' : 'NO', value: check.value })),
  );

  const failed = checks.filter((check) => !check.ok);
  if (failed.length > 0) {
    process.exitCode = 1;
    throw new Error(`Verification failed: ${failed.map((check) => check.name).join(', ')}`);
  }
} finally {
  await sql.end({ timeout: 5 });
}
