-- R3 provider-gap exclusions: instrument-days removed from a run instead of recorded as results.
-- A classified provider omission is permanent evidence, not a missing value to fill, so the day is
-- excluded from evaluation and from the result ledger.

CREATE TABLE strategy_evaluation_exclusions (
  id                uuid PRIMARY KEY,
  evaluation_run_id uuid NOT NULL REFERENCES strategy_evaluation_runs(id) ON DELETE CASCADE,
  trading_date      date NOT NULL,
  instrument_id     uuid NOT NULL REFERENCES instruments(id) ON DELETE RESTRICT,
  scope             varchar(20) NOT NULL,
  reason_code       varchar(40) NOT NULL,
  evidence          jsonb NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_evaluation_exclusions_scope
    CHECK (scope IN ('instrument','market')),
  CONSTRAINT chk_evaluation_exclusions_reason
    CHECK (reason_code IN ('provider_omission')),
  CONSTRAINT chk_evaluation_exclusions_evidence
    CHECK (jsonb_typeof(evidence) = 'object')
);

CREATE UNIQUE INDEX uq_evaluation_exclusion_day
  ON strategy_evaluation_exclusions (evaluation_run_id, trading_date, instrument_id);
CREATE INDEX idx_evaluation_exclusions_day
  ON strategy_evaluation_exclusions (evaluation_run_id, trading_date);
CREATE INDEX idx_evaluation_exclusions_instrument
  ON strategy_evaluation_exclusions (instrument_id);
