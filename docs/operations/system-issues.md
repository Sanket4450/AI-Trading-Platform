# System issues

`system_issues` is a current-state ledger: **one active problem per row**. When the operation that
raised a problem runs again and succeeds, it deletes its row. There is no status, acknowledgement or
resolution lifecycle, and there is no history table.

## Row identity

| Column | Meaning |
| ------ | ------- |
| `source` | Mechanism that raised it: `ingestion`, `validation`, `reconciliation`, `manual`, and future `backtest`, `risk`, `execution`. |
| `kind` | Problem code: `candle_fetch_failed`, `missing_bar`, `gap`, `invalid_ohlc`, … |
| `severity` | `info`, `warning` or `critical`. |
| `provider_id` / `instrument_id` | Scope. Instrument rows have `instrument_id`; provider-wide rows have only `provider_id`; system rows have neither. |
| `dedupe_key` | `sha256(source, kind, provider_id, instrument_id, stableJson(scope))`. Unique. |
| `occurrence_count` | Repeat detections of the same problem while it stays active. |
| `first_seen_at` / `last_seen_at` | First and latest detection. |
| `payload` | Mechanism-specific structure. Holds the window, chunk, error, expected/observed/unknown state. |

The JSON payload is the extension point: a new detector writes its own keys and a `scope` object for
identity, without a schema change.

## Clear-on-success

A row is evidence of a **currently** failing condition. The detector must delete it when the
condition is verified fixed:

- A failed candle chunk that later succeeds deletes the matching `candle_fetch_failed` row by
  `dedupe_key`.
- A coverage recompute upserts that instrument-day's validation findings and deletes only the rows
  that are no longer true, so `first_seen_at` and `occurrence_count` survive a recheck.
- A forced refetch classifies a still-short day as `provider_gap`; the same classification now runs
  at the end of an operator `historical-backfill` refresh, not only in `historical-finalize`.
- A reconciliation detector clears only the dates it evaluates. It also evaluates any date that
  already carries its finding, so a short scan window cannot silently delete older evidence.

A partially failed or failed run deletes nothing. A refresh with failed chunks does not classify
gaps, because the missing data may simply not have been fetched yet.

## Kinds

| Kind | Source | Severity | Detection |
| ---- | ------ | -------- | --------- |
| `candle_fetch_failed` | ingestion | warning / critical | A provider candle call exhausted its retries; fatal classifications are critical. |
| `schema_invalid` | ingestion | critical | The response envelope or tuple shape is not the documented contract. |
| `mapping_missing` | ingestion | critical | No primary provider mapping exists. |
| `calendar_mismatch` | ingestion, validation, reconciliation | critical | Candles contradict the reviewed calendar or session window. |
| `invalid_ohlc` | validation | critical | A tuple is structurally invalid and was rejected. |
| `duplicate_bar` | validation | warning | The same timestamp appears more than once with conflicting values. |
| `tick_size_mismatch` | validation | warning | A price is not aligned to the instrument tick size. |
| `provider_revision` | validation | warning | A refetch changed an existing final bar. |
| `partial_bar` | validation | info | The current session's final bar is not final. |
| `missing_bar` | validation | warning | An expected session minute is absent. |
| `gap` | validation | warning / critical | Consecutive missing minutes; critical inside protected windows. |
| `provider_gap` | ingestion | warning / critical | A forced refetch returned the same short day after repeated attempts; recorded as a provider omission, not a fetch failure. |
| `coverage_shortfall` | validation | critical | A scheduled trading day has zero bars. |
| `stale_coverage` | reconciliation | info | A coverage verdict is older than the latest candle for the same instrument-day. |
| `stale_ingestion` | reconciliation | warning | No successful ingestion within the freshness window. |
| `stale_job` | reconciliation | warning | A running chunk exceeded the heartbeat window, or a queued run lost its queue entry; the run was recovered. |
| `corporate_action_mismatch` | reconciliation | warning / critical | A discontinuity is larger than the index move. An action-like ratio is critical; a market or non-action move is a warning. |
| `duplicate_mapping` | reconciliation | warning | More than one primary mapping resolves to an instrument. |
| `unsupported_instrument` | reconciliation | info | The instrument type or segment is outside the R2 whitelist. |
| `schedule_stale` | reconciliation | warning | A scheduled job (`quality-scan`, `historical-finalize`, `coverage-recompute`) has no finished run inside its freshness window. |

## Coverage

Strict coverage is the only completeness verdict: `complete`, `partial`, `missing`.

`instrument_day_coverage` holds one row per instrument per expected trading day: `expected_bars`,
`stored_bars` and `checked_at`. Missing minutes are `expected_bars - stored_bars`; they are never
stored. A missing minute is never filled with a flat bar.

## Actionable criticals

`instrument_data_status.open_critical_issues` counts only critical findings that still need an
operator or a repair. A classified `provider_gap` with `classification = provider_omission` is
permanent evidence: it stays in `system_issues` and on the issues page, but it does not keep the
catalog in `needs_review`. The validation `gap`, `missing_bar` and `coverage_shortfall` rows for the
same instrument-day are excluded from the count with it.

## Preflight policy (R4)

The preflight is **day-scoped**. Only sessions the run requires are considered.

For each required instrument-day:

- A classified `provider_omission` is an **exclusion**, not a blocker. The matching validation
  `gap`, `missing_bar` and `coverage_shortfall` rows for that day are excluded with it.
- Any other `critical` finding whose rule has `blocksPreflightWhenCritical` blocks the day.
- A `warning` never blocks.
- A day the run does not require is out of scope; its issues are reported by the catalog but do not
  block the run.

`@ai-trading/domain` exports `assessPreflightDay` / `assessPreflight` for this contract;
`listPreflightIssues` supplies the critical rows, including instrument-wide findings with no
trading date, and `toPreflightIssue` joins each row to its rule's preflight flag. A permanent
omission on a required day therefore becomes a visible exclusion instead of an unrepairable
deadlock.
