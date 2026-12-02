-- Merge the legacy R1 strategy version into the runnable R3 version.
--
-- R1 seeded orb-15m version 1 with code_ref 'r1-seed'. R3 added version 2 pointing at
-- opening-range-breakout@1.0.0. Strategy versions are immutable by trigger, so this one-time
-- migration deliberately disables that trigger for the merge and re-enables it in the same
-- transaction. Nothing happens on a fresh database or one that was already seeded runnable.

DO $$
DECLARE
  legacy_id uuid;
  runnable_id uuid;
  runnable_code_ref varchar(120);
  runnable_schema jsonb;
  runnable_changelog text;
  runnable_released_at timestamptz;
BEGIN
  SELECT sv.id
    INTO legacy_id
  FROM strategy_versions sv
  JOIN strategies s ON s.id = sv.strategy_id
  WHERE s.code = 'orb-15m'
    AND sv.version = 1
    AND sv.code_ref = 'r1-seed';

  SELECT sv.id, sv.code_ref, sv.parameter_schema, sv.changelog, sv.released_at
    INTO runnable_id, runnable_code_ref, runnable_schema, runnable_changelog, runnable_released_at
  FROM strategy_versions sv
  JOIN strategies s ON s.id = sv.strategy_id
  WHERE s.code = 'orb-15m'
    AND sv.code_ref = 'opening-range-breakout@1.0.0'
    AND sv.version <> 1
  ORDER BY sv.version
  LIMIT 1;

  IF legacy_id IS NULL OR runnable_id IS NULL THEN
    RETURN;
  END IF;

  -- Keep every binding the runnable version had without duplicating the legacy version's rows.
  INSERT INTO strategy_config_bindings
    (id, strategy_version_id, configuration_version_id, role, bound_at, bound_by)
  SELECT gen_random_uuid(), legacy_id, b.configuration_version_id, b.role, b.bound_at, b.bound_by
  FROM strategy_config_bindings b
  WHERE b.strategy_version_id = runnable_id
    AND NOT EXISTS (
      SELECT 1
      FROM strategy_config_bindings existing
      WHERE existing.strategy_version_id = legacy_id
        AND existing.configuration_version_id = b.configuration_version_id
        AND existing.role = b.role
    );

  -- Re-point every reference so no history is lost when the duplicate version is removed.
  UPDATE signals SET strategy_version_id = legacy_id WHERE strategy_version_id = runnable_id;
  UPDATE strategy_evaluation_runs
    SET strategy_version_id = legacy_id
    WHERE strategy_version_id = runnable_id;
  UPDATE strategy_activations
    SET strategy_version_id = legacy_id
    WHERE strategy_version_id = runnable_id;
  UPDATE risk_events SET strategy_version_id = legacy_id WHERE strategy_version_id = runnable_id;
  UPDATE orders SET strategy_version_id = legacy_id WHERE strategy_version_id = runnable_id;
  UPDATE positions SET strategy_version_id = legacy_id WHERE strategy_version_id = runnable_id;
  UPDATE round_trip_trades
    SET strategy_version_id = legacy_id
    WHERE strategy_version_id = runnable_id;
  UPDATE backtest_runs SET strategy_version_id = legacy_id WHERE strategy_version_id = runnable_id;
  UPDATE strategy_promotion_reviews
    SET strategy_version_id = legacy_id
    WHERE strategy_version_id = runnable_id;
  UPDATE strategy_performance_daily
    SET strategy_version_id = legacy_id
    WHERE strategy_version_id = runnable_id;

  DELETE FROM strategy_config_bindings WHERE strategy_version_id = runnable_id;

  ALTER TABLE strategy_versions DISABLE TRIGGER trg_strategy_versions_immutable;

  UPDATE strategy_versions
     SET code_ref = runnable_code_ref,
         parameter_schema = runnable_schema,
         status = 'active',
         changelog = runnable_changelog,
         released_at = coalesce(runnable_released_at, released_at)
   WHERE id = legacy_id;

  DELETE FROM strategy_versions WHERE id = runnable_id;

  ALTER TABLE strategy_versions ENABLE TRIGGER trg_strategy_versions_immutable;
END;
$$;
