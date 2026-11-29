import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  addDays,
  buildSessionWindow,
  classifyCorporateActionGap,
  computeCoverageVerdict,
  eachDate,
  deriveDataStatus,
  fetchStatusFromRun,
  gapSeverity,
  HISTORY_START,
  istToday,
  type CalendarSessionRow,
  type SessionWindow,
} from '@ai-trading/market-data';
import {
  clearSystemIssues,
  deleteAllCoverage,
  findProviderByCode,
  getCandleUpdatedAt,
  getCoverageInRange,
  getCoverageInputs,
  getDailyAggregatesFromMinutes,
  getExistingCandles,
  getInstrumentListing,
  getInstrumentStatusCounters,
  getIssueTradingDates,
  getLatestFinishedJobByName,
  getNifty50IndexInstruments,
  hasConfirmedCorporateAction,
  getInstrumentStatusRow,
  getInstrumentTickSize,
  getLastSuccessfulJobForInstrument,
  getLatestBackfillJobForInstrument,
  getLatestCompletedSession,
  getPrimaryMappingCount,
  getSyncTargetInstruments,
  getTradingSessionsForRange,
  syncInstrumentIssues,
  syncSystemIssues,
  upsertCoverageBatch,
  upsertInstrumentStatus,
} from '@ai-trading/database';
import { buildIssue, recordIssue } from './issue-recorder.js';

@Injectable()
export class QualityService {
  private readonly logger = new Logger(QualityService.name);

  constructor(private readonly config: ConfigService) {}

  private issue(values: Parameters<typeof recordIssue>[0]): Promise<void> {
    return recordIssue(values);
  }

  private async sessions(
    from: string,
    to: string,
  ): Promise<Map<string, SessionWindow>> {
    const rows = await getTradingSessionsForRange(from, to);
    const result = new Map<string, SessionWindow>();
    for (const row of rows) {
      const calendarRow: CalendarSessionRow = {
        exchangeId: '',
        exchangeCode: 'NSE',
        tradingDate: row.trading_date,
        isTradingDay: row.is_trading_day,
        sessionOpen: row.session_open ? new Date(row.session_open) : null,
        sessionClose: row.session_close ? new Date(row.session_close) : null,
        sessionBreaks: row.session_breaks ?? [],
        description: row.description,
      };
      const session = buildSessionWindow(calendarRow);
      if (session) result.set(row.trading_date, session);
    }
    return result;
  }

  async recomputeCoverage(instrumentId: string, from: string, to: string) {
    const provider = await findProviderByCode('upstox');
    if (!provider) throw new Error('Upstox provider is not seeded');
    const sessions = await this.sessions(from, to);
    const listing = await getInstrumentListing(instrumentId);
    const maxGap = this.config.get<number>('DATA_QUALITY_MAX_GAP_MINUTES', 5);
    const inputs = new Map(
      (await getCoverageInputs(instrumentId, from, to)).map((row) => [
        row.trading_date,
        row,
      ]),
    );

    let complete = 0;
    let partial = 0;
    let missing = 0;
    const rows: Parameters<typeof upsertCoverageBatch>[0] = [];

    for (const date of eachDate(from, to)) {
      const session = sessions.get(date);
      if (!session) continue;
      if (
        (listing?.listedOn && date < listing.listedOn) ||
        (listing?.delistedOn && date > listing.delistedOn)
      ) {
        continue;
      }

      const input = inputs.get(date);
      const observed = (input?.starts ?? []).map((value) =>
        value instanceof Date ? value : new Date(value),
      );
      const stored = observed.map((candleStart, index) => ({
        candleStart,
        volume: '0',
        isFinal: !(input?.has_partial && index === observed.length - 1),
      }));
      const verdict = computeCoverageVerdict({ session, observed });

      rows.push({
        instrumentId,
        tradingDate: date,
        expectedBars: verdict.expectedBars,
        storedBars: verdict.storedBars,
        checkedAt: new Date(),
      });

      if (verdict.status === 'complete') complete += 1;
      else if (verdict.status === 'partial') partial += 1;
      else missing += 1;

      await this.coverageIssues({
        instrumentId,
        providerId: provider.id,
        date,
        session,
        verdict,
        stored,
        maxGap,
      });
    }

    await upsertCoverageBatch(rows);
    return {
      complete,
      partial,
      missing,
      datesChecked: rows.length,
    };
  }

  private async coverageIssues(input: {
    instrumentId: string;
    providerId: string;
    date: string;
    session: SessionWindow;
    verdict: Awaited<ReturnType<typeof computeCoverageVerdict>>;
    stored: { candleStart: Date; volume: string; isFinal: boolean }[];
    maxGap: number;
  }): Promise<void> {
    const { instrumentId, providerId, date, session, verdict, stored, maxGap } = input;

    // A recheck computes the current findings, then upserts them and removes only
    // the rows that disappeared, so first_seen_at and occurrence_count survive.
    const findings: ReturnType<typeof buildIssue>[] = [];
    const add = (values: Parameters<typeof buildIssue>[0]) => {
      findings.push(buildIssue(values));
    };

    const scope = {
      tradingDate: date,
      windowStart: session.open.toISOString(),
      windowEnd: session.close.toISOString(),
    };
    const base = {
      providerId,
      instrumentId,
      source: 'validation' as const,
      scope,
    };
    const payload = {
      tradingDate: date,
      windowStart: session.open.toISOString(),
      windowEnd: session.close.toISOString(),
    };

    if (verdict.status === 'missing') {
      add({
        ...base,
        ruleId: 'DQ-003',
        severity: 'critical',
        payload: { ...payload, expectedBars: verdict.expectedBars, storedBars: 0 },
      });
    }
    if (verdict.missingBarCount > 0) {
      add({
        ...base,
        ruleId: 'DQ-001',
        severity: 'warning',
        payload: {
          ...payload,
          missingBarCount: verdict.missingBarCount,
          sample: (verdict.details.missingSample as string[] | undefined) ?? [],
        },
      });
    }
    if (verdict.gapRunCount > 0) {
      const runs =
        (verdict.details.gapRuns as
          { start: string; end: string; minutes: number }[] | undefined) ?? [];
      const critical = runs.some(
        (run) =>
          gapSeverity({
            tradingDate: date,
            gapStart: new Date(run.start),
            gapMinutes: run.minutes,
            maxAcceptedGapMinutes: maxGap,
          }) === 'critical',
      );
      add({
        ...base,
        ruleId: 'DQ-002',
        severity: critical ? 'critical' : 'warning',
        payload: {
          ...payload,
          gapRunCount: verdict.gapRunCount,
          maxGapMinutes: verdict.maxGapMinutes,
          runs,
        },
      });
    }
    if (verdict.details.missingOpen || verdict.details.missingClose) {
      add({
        ...base,
        ruleId: 'DQ-006',
        severity: 'warning',
        payload: {
          ...payload,
          missingOpen: verdict.details.missingOpen,
          missingClose: verdict.details.missingClose,
        },
      });
    }
    if (stored.some((row) => !row.isFinal)) {
      add({
        ...base,
        ruleId: 'DQ-004',
        severity: 'info',
        payload: {
          ...payload,
          partialBars: stored.filter((row) => !row.isFinal).length,
        },
      });
    }
    if (stored.length > 0) {
      const first = stored[0]!.candleStart;
      const last = stored[stored.length - 1]!.candleStart;
      if (first < session.open || last >= session.close) {
        add({
          ...base,
          ruleId: 'DQ-005',
          severity: 'critical',
          payload: {
            ...payload,
            firstBarAt: first.toISOString(),
            lastBarAt: last.toISOString(),
          },
        });
      }
    }

    await syncSystemIssues({
      sources: ['validation'],
      kinds: [
        'missing_bar',
        'gap',
        'coverage_shortfall',
        'calendar_mismatch',
        'partial_bar',
      ],
      instrumentId,
      tradingDate: date,
      findings,
    });
  }

  /**
   * Rebuilds the catalog projection for one instrument. `excludeJobRunId` leaves a run out of the
   * evidence, which is how a skipped run releases the in-flight marker without claiming a fetch.
   */
  async recomputeInstrumentStatus(
    instrumentId: string,
    options: { excludeJobRunId?: string } = {},
  ) {
    const latestSession = await getLatestCompletedSession();
    const statusRow = await getInstrumentStatusRow(instrumentId);
    const targetFrom = statusRow?.targetFrom ?? '2022-01-01';
    const targetTo = latestSession ?? statusRow?.targetTo ?? istToday();
    const counters = await getInstrumentStatusCounters(
      instrumentId,
      targetFrom,
      targetTo,
    );
    const latestJob = await getLatestBackfillJobForInstrument(instrumentId, options);
    const lastSuccess = await getLastSuccessfulJobForInstrument(instrumentId, options);
    const staleSessions = this.config.get<number>(
      'DATA_STATUS_STALE_SESSIONS',
      1,
    );
    const stale =
      !lastSuccess ||
      (latestSession !== null &&
        latestSession > targetTo &&
        Math.round(
          (new Date(`${latestSession}T00:00:00Z`).getTime() -
            new Date(`${targetTo}T00:00:00Z`).getTime()) /
            86_400_000,
        ) >= staleSessions);

    const listing = await getInstrumentListing(instrumentId);
    const expectsData =
      Boolean(listing) &&
      Boolean(listing?.isActive) &&
      (!listing?.delistedOn || listing.delistedOn >= targetFrom) &&
      (!listing?.listedOn || listing.listedOn <= targetTo);
    const dataStatus = deriveDataStatus(counters, expectsData);
    const fetchStatus = fetchStatusFromRun(latestJob, {
      stale: dataStatus === 'complete' && stale,
    });

    return upsertInstrumentStatus({
      instrumentId,
      targetFrom,
      targetTo,
      fetchStatus,
      dataStatus,
      expectedDays: counters.expectedDays,
      completeDays: counters.completeDays,
      partialDays: counters.partialDays,
      missingDays: counters.missingDays,
      openCriticalIssues: counters.openCriticalIssues,
      lastSuccessAt: lastSuccess?.finishedAt ?? null,
      computedAt: new Date(),
    });
  }

  async qualityScan(
    options: {
      days?: number;
      full?: boolean;
      instrumentId?: string;
    } = {},
    shouldStop?: () => Promise<boolean>,
  ) {
    const provider = await findProviderByCode('upstox');
    if (!provider) throw new Error('Upstox provider is not seeded');
    const latest = (await getLatestCompletedSession()) ?? istToday();
    const days = options.full ? null : (options.days ?? 10);
    const from = new Date(`${latest}T00:00:00Z`);
    if (days !== null) from.setUTCDate(from.getUTCDate() - days);
    const fromDate = options.full
      ? HISTORY_START
      : from.toISOString().slice(0, 10);
    const targets = options.instrumentId
      ? [{ instrumentId: options.instrumentId }]
      : await getSyncTargetInstruments();

    let scanned = 0;
    let cancelled = false;
    for (const target of targets) {
      if (shouldStop && (await shouldStop())) {
        cancelled = true;
        break;
      }
      await this.recomputeCoverage(target.instrumentId, fromDate, latest);
      // Reconciliation must land before the projection is derived from it.
      await this.detectCorporateActionMismatch(
        target.instrumentId,
        fromDate,
        latest,
      );
      await this.recomputeInstrumentStatus(target.instrumentId);
      await this.detectCoverageAge(target.instrumentId, latest);
      scanned += 1;
    }
    if (!cancelled && !options.instrumentId) {
      await this.detectDuplicateMappings(provider.id);
    }
    return { scanned, from: fromDate, to: latest, cancelled };
  }

  /**
   * Rebuilds coverage for every sync target. The full gap sweep uses this first
   * so a day with no coverage row is not invisible to the sweep.
   */
  async rebuildCoverage(
    from: string,
    to: string,
    options: {
      skipDelete?: boolean;
      shouldStop?: () => Promise<boolean>;
      onProgress?: (progress: {
        index: number;
        total: number;
        instrumentId: string;
      }) => void;
    } = {},
  ) {
    if (!options.skipDelete) await deleteAllCoverage();
    const targets = await getSyncTargetInstruments();
    let rebuilt = 0;
    let cancelled = false;
    for (const target of targets) {
      if (options.shouldStop && (await options.shouldStop())) {
        cancelled = true;
        break;
      }
      await this.recomputeCoverage(target.instrumentId, from, to);
      await this.recomputeInstrumentStatus(target.instrumentId);
      rebuilt += 1;
      options.onProgress?.({
        index: rebuilt,
        total: targets.length,
        instrumentId: target.instrumentId,
      });
    }
    return { rebuilt, total: targets.length, cancelled };
  }

  async detectCorporateActionMismatch(
    instrumentId: string,
    from: string,
    to: string,
  ) {
    type DailyAggregate = Awaited<
      ReturnType<typeof getDailyAggregatesFromMinutes>
    >[number];

    const provider = await findProviderByCode('upstox');
    if (!provider) return 0;

    const indexInstruments = await getNifty50IndexInstruments();
    const index = indexInstruments.length === 1 ? indexInstruments[0] : null;
    // An index move is never a corporate action.
    if (index?.id === instrumentId) {
      await clearSystemIssues({
        sources: ['reconciliation'],
        kinds: ['corporate_action_mismatch'],
        instrumentId,
      });
      return 0;
    }

    // A daily scan must not delete findings outside its window. Evaluate the
    // window plus every date that already carries a finding.
    const windowDates = new Set(eachDate(from, to));
    const activeDates = await getIssueTradingDates({
      instrumentId,
      source: 'reconciliation',
      kind: 'corporate_action_mismatch',
    });
    const candidateDates = [...new Set([...windowDates, ...activeDates])].sort();
    if (candidateDates.length === 0) return 0;

    const loadFrom = addDays(candidateDates[0]!, -10);
    const loadTo = candidateDates.at(-1)!;
    const rows = await getDailyAggregatesFromMinutes(
      instrumentId,
      loadFrom,
      loadTo,
    );
    const byDate = new Map<string, DailyAggregate>(
      rows.map((row) => [row.trading_date, row] as const),
    );
    const ordered = [...rows].sort((left, right) =>
      left.trading_date.localeCompare(right.trading_date),
    );
    const previousByDate = new Map<string, DailyAggregate>();
    for (let position = 1; position < ordered.length; position += 1) {
      previousByDate.set(ordered[position]!.trading_date, ordered[position - 1]!);
    }

    const coverage = new Map(
      (await getCoverageInRange([instrumentId], loadFrom, loadTo)).map(
        (row) => [row.tradingDate, row] as const,
      ),
    );
    const isComplete = (date: string) => {
      const row = coverage.get(date);
      return Boolean(row && row.expectedBars > 0 && row.storedBars === row.expectedBars);
    };

    const indexByDate = new Map<string, DailyAggregate>();
    const indexCoverage = new Map<string, { expectedBars: number; storedBars: number }>();
    if (index) {
      for (const row of await getDailyAggregatesFromMinutes(
        index.id,
        loadFrom,
        loadTo,
      )) {
        indexByDate.set(row.trading_date, row);
      }
      for (const row of await getCoverageInRange([index.id], loadFrom, loadTo)) {
        indexCoverage.set(row.tradingDate, row);
      }
    }
    const isIndexComplete = (date: string) => {
      if (!index) return false;
      const coverageRow = indexCoverage.get(date);
      if (coverageRow) {
        return coverageRow.storedBars === coverageRow.expectedBars;
      }
      return (indexByDate.get(date)?.bars ?? 0) > 0;
    };

    const syncDay = (
      date: string,
      dayFindings: ReturnType<typeof buildIssue>[],
    ) =>
      syncSystemIssues({
        sources: ['reconciliation'],
        kinds: ['corporate_action_mismatch'],
        instrumentId,
        tradingDate: date,
        findings: dayFindings,
      });

    let findings = 0;
    for (const date of candidateDates) {
      const current = byDate.get(date);
      const previous = previousByDate.get(date);
      const currentComplete = isComplete(date);
      const previousComplete = previous ? isComplete(previous.trading_date) : false;

      if (!current || !previous || !currentComplete || !previousComplete) {
        // A window day without usable evidence no longer supports its finding.
        // An active date outside the window is left alone rather than dropped.
        if (windowDates.has(date)) await syncDay(date, []);
        continue;
      }

      const previousClose = Number(previous.close);
      const open = Number(current.open);
      if (
        !Number.isFinite(previousClose) ||
        !Number.isFinite(open) ||
        previousClose <= 0
      ) {
        await syncDay(date, []);
        continue;
      }

      const impliedFactor = open / previousClose;
      const stockGapPct = (impliedFactor - 1) * 100;
      if (Math.abs(stockGapPct) <= 5) {
        await syncDay(date, []);
        continue;
      }
      if (await hasConfirmedCorporateAction(instrumentId, date)) {
        await syncDay(date, []);
        continue;
      }

      const indexPrevious = indexByDate.get(previous.trading_date);
      const indexCurrent = indexByDate.get(date);
      const indexGapPct =
        indexPrevious &&
        indexCurrent &&
        isIndexComplete(previous.trading_date) &&
        isIndexComplete(date)
          ? (Number(indexCurrent.open) / Number(indexPrevious.close) - 1) * 100
          : null;
      const decision = classifyCorporateActionGap({
        stockGapPct,
        indexGapPct,
        impliedFactor,
      });

      await syncDay(date, [
        buildIssue({
          ruleId: 'DQ-020',
          severity:
            decision.classification === 'unconfirmed_action' ? 'critical' : 'warning',
          providerId: provider.id,
          instrumentId,
          source: 'reconciliation',
          scope: { tradingDate: date },
          payload: {
            tradingDate: date,
            previousDate: previous.trading_date,
            previousClose,
            open,
            impliedFactor,
            stockGapPct: Number(stockGapPct.toFixed(4)),
            indexSymbol: index?.symbol ?? null,
            indexGapPct: indexGapPct === null ? null : Number(indexGapPct.toFixed(4)),
            excessGapPct: Number(decision.excessGapPct.toFixed(4)),
            matchedActionFactor: decision.matchedFactor,
            classification: decision.classification,
            note:
              decision.classification === 'unconfirmed_action'
                ? 'Confirm or dismiss the corporate action before the backtest preflight.'
                : decision.classification === 'market_move'
                  ? 'The move is explained by the index; retained as review evidence only.'
                  : 'The move is not action-like; retained as a warning until reviewed.',
          },
        }),
      ]);
      findings += 1;
    }
    return findings;
  }

  async detectDuplicateMappings(providerId: string) {
    const targets = await getSyncTargetInstruments();
    let findings = 0;
    for (const target of targets) {
      const count = await getPrimaryMappingCount(
        target.instrumentId,
        providerId,
      );
      await syncInstrumentIssues({
        sources: ['reconciliation'],
        kinds: ['duplicate_mapping'],
        instrumentId: target.instrumentId,
        findings:
          count > 1
            ? [
                buildIssue({
                  ruleId: 'DQ-025',
                  severity: 'warning',
                  providerId,
                  instrumentId: target.instrumentId,
                  source: 'reconciliation',
                  scope: {},
                  payload: { primaryMappings: count },
                }),
              ]
            : [],
      });
      if (count > 1) findings += 1;
    }
    return findings;
  }

  async detectCoverageAge(instrumentId: string, date: string) {
    const provider = await findProviderByCode('upstox');
    if (!provider) return false;
    const candleUpdatedAt = await getCandleUpdatedAt(instrumentId, date);
    if (!candleUpdatedAt) return false;
    const statusRow = await getInstrumentStatusRow(instrumentId);
    const stale =
      !statusRow?.computedAt || statusRow.computedAt < candleUpdatedAt;
    await syncSystemIssues({
      sources: ['reconciliation'],
      kinds: ['stale_coverage'],
      instrumentId,
      tradingDate: date,
      findings: stale
        ? [
            buildIssue({
              ruleId: 'DQ-024',
              severity: 'info',
              providerId: provider.id,
              instrumentId,
              source: 'reconciliation',
              scope: { tradingDate: date },
              payload: {
                tradingDate: date,
                candleUpdatedAt: candleUpdatedAt.toISOString(),
                computedAt: statusRow?.computedAt?.toISOString() ?? null,
              },
            }),
          ]
        : [],
    });
    return stale;
  }

  /**
   * Raises one system-level warning per scheduled job whose last finished run is
   * older than its window. Weekend gaps are covered by the default thresholds.
   */
  async detectScheduleHealth() {
    const checks = [
      {
        jobName: 'quality-scan',
        maxHours: this.config.get<number>('SCHEDULE_QUALITY_SCAN_MAX_HOURS', 78),
      },
      {
        jobName: 'historical-finalize',
        maxHours: this.config.get<number>('SCHEDULE_FINALIZE_MAX_HOURS', 80),
      },
      {
        jobName: 'coverage-recompute',
        maxHours: this.config.get<number>(
          'SCHEDULE_COVERAGE_RECOMPUTE_MAX_HOURS',
          80,
        ),
      },
    ];
    await clearSystemIssues({
      sources: ['reconciliation'],
      kinds: ['schedule_stale'],
    });
    let findings = 0;
    for (const check of checks) {
      const last = await getLatestFinishedJobByName(check.jobName);
      const ageHours = last?.finishedAt
        ? (Date.now() - last.finishedAt.getTime()) / 3_600_000
        : null;
      if (ageHours !== null && ageHours <= check.maxHours) continue;
      await this.issue({
        ruleId: 'DQ-028',
        severity: 'warning',
        providerId: null,
        instrumentId: null,
        source: 'reconciliation',
        scope: { jobName: check.jobName },
        payload: {
          jobName: check.jobName,
          lastFinishedAt: last?.finishedAt?.toISOString() ?? null,
          ageHours: ageHours === null ? null : Math.round(ageHours),
          thresholdHours: check.maxHours,
        },
      });
      findings += 1;
    }
    return findings;
  }

  async detectStaleIngestion() {
    const provider = await findProviderByCode('upstox');
    if (!provider) return 0;
    const targets = await getSyncTargetInstruments();
    const staleHours = this.config.get<number>('DATA_QUALITY_STALE_HOURS', 24);
    let findings = 0;
    for (const target of targets) {
      const lastSuccess = await getLastSuccessfulJobForInstrument(
        target.instrumentId,
      );
      let instrumentFindings: ReturnType<typeof buildIssue>[] = [];
      if (!lastSuccess?.finishedAt) {
        instrumentFindings = [
          buildIssue({
            ruleId: 'DQ-021',
            severity: 'warning',
            providerId: provider.id,
            instrumentId: target.instrumentId,
            source: 'reconciliation',
            scope: {},
            payload: { reason: 'no successful ingestion' },
          }),
        ];
      } else {
        const ageHours =
          (Date.now() - lastSuccess.finishedAt.getTime()) / 3_600_000;
        if (ageHours > staleHours) {
          instrumentFindings = [
            buildIssue({
              ruleId: 'DQ-021',
              severity: 'warning',
              providerId: provider.id,
              instrumentId: target.instrumentId,
              source: 'reconciliation',
              scope: {},
              payload: {
                ageHours: Math.round(ageHours),
                lastSuccessAt: lastSuccess.finishedAt.toISOString(),
              },
            }),
          ];
        }
      }
      await syncInstrumentIssues({
        sources: ['reconciliation'],
        kinds: ['stale_ingestion'],
        instrumentId: target.instrumentId,
        findings: instrumentFindings,
      });
      if (instrumentFindings.length > 0) findings += 1;
    }
    return findings;
  }

  async detectTickAlignment(instrumentId: string, from: string, to: string) {
    const provider = await findProviderByCode('upstox');
    if (!provider) return 0;
    const tick = Number(await getInstrumentTickSize(instrumentId));
    if (!(tick > 0)) return 0;
    await clearSystemIssues({
      sources: ['validation'],
      kinds: ['tick_size_mismatch'],
      instrumentId,
    });
    const candles = await getExistingCandles(
      instrumentId,
      new Date(`${from}T00:00:00Z`),
      new Date(`${to}T23:59:59Z`),
    );
    let misaligned = 0;
    for (const candle of candles) {
      for (const value of [
        candle.open,
        candle.high,
        candle.low,
        candle.close,
      ]) {
        const numeric = Number(value);
        if (!Number.isFinite(numeric)) continue;
        const remainder = Math.abs(Math.round(numeric / tick) * tick - numeric);
        if (remainder > 1e-6) {
          misaligned += 1;
          break;
        }
      }
    }
    if (misaligned > 0) {
      await this.issue({
        ruleId: 'DQ-011',
        severity: 'warning',
        providerId: provider.id,
        instrumentId,
        source: 'validation',
        scope: {},
        payload: { misalignedBars: misaligned, tickSize: tick },
      });
    }
    return misaligned;
  }
}
