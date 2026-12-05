-- 0028_drop_backtest_run_name
--
-- Custom backtest run names are removed; runs are identified by strategy version,
-- mode and dataset. Forward-only; 0001-0027 are never edited.

ALTER TABLE "backtest_runs" DROP COLUMN "name";
