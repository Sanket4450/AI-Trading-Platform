-- 0026_r4_backtesting
--
-- R4 shared backtesting and simulated execution. Forward-only. The reserved R1 backtest tables
-- are empty, so the destructive tightening below is guarded. 0001-0025 are never edited.

-- 1. Guards -------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM backtest_trades) THEN
    RAISE EXCEPTION 'backtest_trades is not empty; migration 0026 requires the reserved table to be empty';
  END IF;
  IF EXISTS (SELECT 1 FROM backtest_equity_curve) THEN
    RAISE EXCEPTION 'backtest_equity_curve is not empty; migration 0026 requires the reserved table to be empty';
  END IF;
END $$;

-- 2. Configuration families and binding roles ---------------------------------

ALTER TABLE "configuration_versions"
  DROP CONSTRAINT "chk_configuration_versions_config_type_1";
ALTER TABLE "configuration_versions"
  ADD CONSTRAINT "chk_configuration_versions_config_type_1"
  CHECK ("config_type" IN ('strategy', 'risk', 'system', 'cost_model', 'slippage_model'));

ALTER TABLE "strategy_config_bindings"
  DROP CONSTRAINT "chk_strategy_config_bindings_role_1";
ALTER TABLE "strategy_config_bindings"
  ADD CONSTRAINT "chk_strategy_config_bindings_role_1"
  CHECK ("role" IN ('parameters', 'risk', 'execution', 'cost', 'slippage'));

-- 3. backtest_runs ------------------------------------------------------------

ALTER TABLE "backtest_runs"
  ADD COLUMN "risk_configuration_version_id" uuid,
  ADD COLUMN "cost_model_configuration_version_id" uuid,
  ADD COLUMN "slippage_model_configuration_version_id" uuid,
  ADD COLUMN "parameter_hash" char(64),
  ADD COLUMN "universe" jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN "mode" varchar(20) NOT NULL DEFAULT 'single',
  ADD COLUMN "suite_version" varchar(30),
  ADD COLUMN "error" jsonb;

ALTER TABLE "backtest_runs"
  ADD CONSTRAINT "fk_backtest_runs_risk_configuration_version_id"
    FOREIGN KEY ("risk_configuration_version_id")
    REFERENCES "configuration_versions"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "fk_backtest_runs_cost_model_configuration_version_id"
    FOREIGN KEY ("cost_model_configuration_version_id")
    REFERENCES "configuration_versions"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "fk_backtest_runs_slippage_model_configuration_version_id"
    FOREIGN KEY ("slippage_model_configuration_version_id")
    REFERENCES "configuration_versions"("id") ON DELETE RESTRICT;

ALTER TABLE "backtest_runs"
  DROP CONSTRAINT "chk_backtest_runs_dataset_from_1";
ALTER TABLE "backtest_runs"
  ADD CONSTRAINT "chk_backtest_runs_dataset_from_1"
  CHECK ("dataset_to" >= "dataset_from");

ALTER TABLE "backtest_runs"
  ADD CONSTRAINT "chk_backtest_runs_mode" CHECK ("mode" IN ('single', 'suite')),
  ADD CONSTRAINT "chk_backtest_runs_universe" CHECK (jsonb_typeof("universe") = 'object'),
  ADD CONSTRAINT "chk_backtest_runs_error"
    CHECK ("error" IS NULL OR jsonb_typeof("error") = 'object');

CREATE UNIQUE INDEX "uq_backtest_runs_active"
  ON "backtest_runs" ("strategy_version_id")
  WHERE "status" IN ('queued', 'running');

-- 4. backtest_windows ---------------------------------------------------------

ALTER TABLE "backtest_windows"
  ADD COLUMN "started_at" timestamptz,
  ADD COLUMN "finished_at" timestamptz,
  ADD COLUMN "error" jsonb,
  ADD COLUMN "summary" jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE "backtest_windows"
  DROP CONSTRAINT "chk_backtest_windows_window_type_2";
ALTER TABLE "backtest_windows"
  ADD CONSTRAINT "chk_backtest_windows_window_type_2"
  CHECK ("window_type" IN ('development', 'validation', 'holdout', 'walk_forward', 'stress', 'custom'));

ALTER TABLE "backtest_windows"
  DROP CONSTRAINT "chk_backtest_windows_from_date_3";
ALTER TABLE "backtest_windows"
  ADD CONSTRAINT "chk_backtest_windows_from_date_3"
  CHECK ("to_date" >= "from_date");

ALTER TABLE "backtest_windows"
  ADD CONSTRAINT "chk_backtest_windows_time"
    CHECK ("finished_at" IS NULL OR "started_at" IS NULL OR "finished_at" >= "started_at"),
  ADD CONSTRAINT "chk_backtest_windows_error"
    CHECK ("error" IS NULL OR jsonb_typeof("error") = 'object'),
  ADD CONSTRAINT "chk_backtest_windows_summary"
    CHECK (jsonb_typeof("summary") = 'object');

-- 5. backtest_trades ----------------------------------------------------------

ALTER TABLE "backtest_trades"
  DROP CONSTRAINT "fk_backtest_trades_window_id";
ALTER TABLE "backtest_trades" ALTER COLUMN "window_id" SET NOT NULL;
ALTER TABLE "backtest_trades"
  ADD CONSTRAINT "fk_backtest_trades_window_id"
  FOREIGN KEY ("window_id") REFERENCES "backtest_windows"("id") ON DELETE CASCADE;

ALTER TABLE "backtest_trades" ALTER COLUMN "exit_at" SET NOT NULL;

ALTER TABLE "backtest_trades" DROP COLUMN IF EXISTS "net_pnl";
ALTER TABLE "backtest_trades" DROP COLUMN IF EXISTS "r_multiple";

ALTER TABLE "backtest_trades"
  ADD COLUMN "costs" jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN "entry_slippage_ticks" numeric(10, 4),
  ADD COLUMN "exit_slippage_ticks" numeric(10, 4);

ALTER TABLE "backtest_trades"
  ADD CONSTRAINT "chk_backtest_trades_costs" CHECK (jsonb_typeof("costs") = 'object');

CREATE UNIQUE INDEX "uq_backtest_trade_window_entry"
  ON "backtest_trades" ("backtest_run_id", "window_id", "instrument_id", "entry_at");

-- 6. backtest_order_intents ---------------------------------------------------

CREATE TABLE "backtest_order_intents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "backtest_run_id" uuid NOT NULL,
  "window_id" uuid NOT NULL,
  "instrument_id" uuid NOT NULL,
  "trade_id" uuid,
  "intent_type" varchar(10) NOT NULL,
  "side" varchar(4) NOT NULL,
  "requested_at" timestamp with time zone NOT NULL,
  "candle_start" timestamp with time zone NOT NULL,
  "limit_price" numeric(20, 4),
  "quantity" numeric(20, 4) NOT NULL,
  "status" varchar(20) NOT NULL,
  "reason_code" varchar(40) NOT NULL,
  "resolved_at" timestamp with time zone,
  "fill_price" numeric(20, 4),
  "slippage_ticks" numeric(10, 4),
  "spread_ticks" numeric(10, 4),
  "costs" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "evidence" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "chk_backtest_order_intents_type"
    CHECK ("intent_type" IN ('entry', 'stop', 'target', 'eod')),
  CONSTRAINT "chk_backtest_order_intents_side"
    CHECK ("side" IN ('buy', 'sell')),
  CONSTRAINT "chk_backtest_order_intents_side_matches_type"
    CHECK (("intent_type" = 'entry' AND "side" = 'buy')
        OR ("intent_type" <> 'entry' AND "side" = 'sell')),
  CONSTRAINT "chk_backtest_order_intents_status"
    CHECK ("status" IN ('filled', 'unfilled', 'cancelled', 'rejected')),
  CONSTRAINT "chk_backtest_order_intents_reason"
    CHECK ("reason_code" IN ('filled', 'protection_breach', 'no_fill_in_bar',
                             'invalid_stop', 'unsizeable', 'missing_exit_bar')),
  CONSTRAINT "chk_backtest_order_intents_quantity" CHECK ("quantity" > 0),
  CONSTRAINT "chk_backtest_order_intents_limit"
    CHECK ("limit_price" IS NULL OR "limit_price" > 0),
  CONSTRAINT "chk_backtest_order_intents_filled"
    CHECK (("status" = 'filled' AND "fill_price" IS NOT NULL AND "fill_price" > 0
            AND "resolved_at" IS NOT NULL)
        OR ("status" <> 'filled' AND "fill_price" IS NULL)),
  CONSTRAINT "chk_backtest_order_intents_time"
    CHECK ("resolved_at" IS NULL OR "resolved_at" >= "requested_at"),
  CONSTRAINT "chk_backtest_order_intents_costs"
    CHECK (jsonb_typeof("costs") = 'object'),
  CONSTRAINT "chk_backtest_order_intents_evidence"
    CHECK (jsonb_typeof("evidence") = 'object')
);

ALTER TABLE "backtest_order_intents"
  ADD CONSTRAINT "fk_backtest_order_intents_backtest_run_id"
    FOREIGN KEY ("backtest_run_id") REFERENCES "backtest_runs"("id") ON DELETE CASCADE,
  ADD CONSTRAINT "fk_backtest_order_intents_window_id"
    FOREIGN KEY ("window_id") REFERENCES "backtest_windows"("id") ON DELETE CASCADE,
  ADD CONSTRAINT "fk_backtest_order_intents_instrument_id"
    FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE NO ACTION,
  ADD CONSTRAINT "fk_backtest_order_intents_trade_id"
    FOREIGN KEY ("trade_id") REFERENCES "backtest_trades"("id") ON DELETE SET NULL;

CREATE UNIQUE INDEX "uq_backtest_order_intent_request"
  ON "backtest_order_intents" ("backtest_run_id", "window_id", "instrument_id",
                               "intent_type", "requested_at");
CREATE INDEX "idx_backtest_order_intents_timeline"
  ON "backtest_order_intents" ("backtest_run_id", "window_id", "requested_at");
CREATE INDEX "idx_backtest_order_intents_status"
  ON "backtest_order_intents" ("backtest_run_id", "status");
CREATE INDEX "idx_backtest_order_intents_instrument"
  ON "backtest_order_intents" ("backtest_run_id", "instrument_id");

-- 7. backtest_equity_curve ----------------------------------------------------

ALTER TABLE "backtest_equity_curve" ADD COLUMN "window_id" uuid;
ALTER TABLE "backtest_equity_curve" ALTER COLUMN "window_id" SET NOT NULL;
ALTER TABLE "backtest_equity_curve"
  ADD CONSTRAINT "fk_backtest_equity_curve_window_id"
  FOREIGN KEY ("window_id") REFERENCES "backtest_windows"("id") ON DELETE CASCADE;

DROP INDEX "uq_backtest_equity_point";
CREATE UNIQUE INDEX "uq_backtest_equity_window_point"
  ON "backtest_equity_curve" ("backtest_run_id", "window_id", "curve_date");

-- 8. backtest_metrics ---------------------------------------------------------

ALTER TABLE "backtest_metrics" ADD COLUMN "window_id" uuid;
ALTER TABLE "backtest_metrics"
  ADD CONSTRAINT "fk_backtest_metrics_window_id"
  FOREIGN KEY ("window_id") REFERENCES "backtest_windows"("id") ON DELETE CASCADE;

DROP INDEX "uq_backtest_metrics_key";
CREATE UNIQUE INDEX "uq_backtest_metrics_window_key"
  ON "backtest_metrics" ("backtest_run_id", "window_id", "metric_key")
  WHERE "window_id" IS NOT NULL;
CREATE UNIQUE INDEX "uq_backtest_metrics_run_key"
  ON "backtest_metrics" ("backtest_run_id", "metric_key")
  WHERE "window_id" IS NULL;
CREATE INDEX "idx_backtest_metrics_window_group"
  ON "backtest_metrics" ("backtest_run_id", "window_id", "metric_group");

-- 9. strategy_promotion_reviews ----------------------------------------------

CREATE UNIQUE INDEX "uq_promotion_review_run_type"
  ON "strategy_promotion_reviews" ("strategy_version_id", "backtest_run_id", "review_type")
  WHERE "backtest_run_id" IS NOT NULL;

-- 10. Job ledger checks -------------------------------------------------------

ALTER TABLE "job_runs" DROP CONSTRAINT "chk_job_runs_name";
ALTER TABLE "job_runs"
  ADD CONSTRAINT "chk_job_runs_name"
  CHECK ("job_name" IN (
    'instrument-sync', 'calendar-sync', 'historical-backfill', 'historical-finalize',
    'intraday-sync', 'coverage-recompute', 'coverage-rebuild', 'quality-scan',
    'ingestion-reconcile', 'refresh-materialized-view', 'ensure-partitions',
    'strategy-evaluation', 'backtest-execution'));

ALTER TABLE "job_run_events" DROP CONSTRAINT "chk_job_run_events_stage";
ALTER TABLE "job_run_events"
  ADD CONSTRAINT "chk_job_run_events_stage"
  CHECK ("stage" IN (
    'prepare', 'fetch', 'normalize', 'persist', 'fixture', 'reconcile', 'chunks',
    'repair', 'instruments', 'clear', 'scan', 'stale', 'sweep', 'issues',
    'refresh', 'ensure', 'evaluate', 'windows', 'finalize'));
