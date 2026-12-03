-- 0027_r4_backtest_artifacts_deletable
--
-- R4 `prepare` replaces a run's artifacts on every attempt and the create flow rolls back a
-- run when the queue add fails. Backtest rows are research artifacts, not live financial
-- records, so the R1 no-delete guard is removed from the R4 tables only. Forward-only.

DROP TRIGGER IF EXISTS "trg_backtest_runs_no_delete" ON "backtest_runs";
DROP TRIGGER IF EXISTS "trg_backtest_windows_no_delete" ON "backtest_windows";
DROP TRIGGER IF EXISTS "trg_backtest_trades_no_delete" ON "backtest_trades";
DROP TRIGGER IF EXISTS "trg_backtest_equity_curve_no_delete" ON "backtest_equity_curve";
DROP TRIGGER IF EXISTS "trg_backtest_metrics_no_delete" ON "backtest_metrics";
DROP TRIGGER IF EXISTS "trg_strategy_promotion_reviews_no_delete" ON "strategy_promotion_reviews";
