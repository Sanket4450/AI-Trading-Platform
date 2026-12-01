import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  UpstoxClient,
  classifyUpstoxError,
  type UpstoxInstrument,
} from '@ai-trading/adapters';
import { sha256Hex } from '@ai-trading/domain';
import { addDays, eachDate, istToday, issueDedupeKey } from '@ai-trading/market-data';
import {
  clearSystemIssue,
  clearSystemIssues,
  createInstrumentStatusRows,
  createRawProviderPayload,
  findExchangeByCode,
  findProviderByCode,
  getLatestCompletedSession,
  getTradingCalendarRow,
  getTradingSessionsForRange,
  getSyncTargetInstruments,
  isR2Instrument,
  paiseToTickSize,
  pruneNonTradingProjections,
  syncTradingCalendarFixture,
  updateJobRun,
  upsertInstrumentMasterRows,
  type InstrumentMasterRow,
} from '@ai-trading/database';
import { JobTrackingService } from '../../observability/job-tracking.service.js';
import { ExternalApiRecorder } from '../../observability/external-api-recorder.js';
import { recordIssue } from './issue-recorder.js';
import { QualityService } from './quality.service.js';

@Injectable()
export class ReferenceSyncService {
  private readonly logger = new Logger(ReferenceSyncService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly tracking: JobTrackingService,
    private readonly recorder: ExternalApiRecorder,
    private readonly quality: QualityService,
  ) {}

  private client(jobRunId: string): UpstoxClient {
    return new UpstoxClient({
      baseUrl: this.config.get<string>('UPSTOX_BASE_URL'),
      instrumentsUrl: this.config.get<string>('UPSTOX_INSTRUMENTS_URL'),
      apiKey: this.config.get<string>('UPSTOX_API_KEY'),
      accessToken: this.config.get<string>('UPSTOX_ACCESS_TOKEN'),
      timeoutMs: this.config.get<number>('UPSTOX_REQUEST_TIMEOUT_MS', 60_000),
      networkEnabled:
        this.config.get<boolean | string>('UPSTOX_NETWORK_ENABLED', true) ===
          true || this.config.get<string>('UPSTOX_NETWORK_ENABLED') === 'true',
      sink: this.recorder,
      context: { jobRunId },
    });
  }

  async instrumentSync(jobRunId: string) {
    await updateJobRun(jobRunId, {
      status: 'running',
      startedAt: new Date(),
    });
    const client = this.client(jobRunId);
    const reason = client.configurationReason();
    if (reason) {
      const result = { skipped: true, reason };
      this.tracking.completeStage(jobRunId, 'fetch', 'skipped', { reason: 'not_configured' });
      await updateJobRun(jobRunId, {
        status: 'succeeded',
        finishedAt: new Date(),
        result,
      });
      return result;
    }

    try {
      const provider = await findProviderByCode('upstox');
      if (!provider) throw new Error('Upstox provider is not seeded');
      const master = await client.fetchInstrumentMaster();
      this.tracking.completeStage(jobRunId, 'fetch', 'completed', { fetched: master.length });
      this.tracking.enterStage(jobRunId, 'normalize');
      const serialized = JSON.stringify(master);
      const raw = await createRawProviderPayload({
        providerId: provider.id,
        endpoint: '/instruments/NSE.json.gz',
        requestFingerprint: sha256Hex('instrument-master|NSE'),
        requestParams: { exchange: 'NSE' },
        payload: master,
        payloadBytes: Buffer.byteLength(serialized, 'utf8'),
        payloadSha256: sha256Hex(serialized),
        retentionClass: 'extended',
        expiresAt: new Date(Date.now() + 730 * 24 * 60 * 60 * 1000),
      });

      const safetyCap = this.config.get<number>(
        'INSTRUMENT_SYNC_LIMIT',
        20_000,
      );
      const rows: InstrumentMasterRow[] = master
        .filter((instrument: UpstoxInstrument) => {
          if (!instrument.instrument_key || !instrument.trading_symbol)
            return false;
          const segment = instrument.segment ?? '';
          const type =
            instrument.instrument_type ??
            (segment.endsWith('_INDEX') ? 'INDEX' : 'EQ');
          return isR2Instrument(segment, type);
        })
        .slice(0, safetyCap)
        .map((instrument) => {
          const segment = instrument.segment ?? 'NSE_EQ';
          const instrumentType =
            instrument.instrument_type ??
            (segment.endsWith('_INDEX') ? 'INDEX' : 'EQ');
          return {
            externalKey: instrument.instrument_key,
            exchangeCode: 'NSE',
            tradingSymbol: instrument.trading_symbol ?? '',
            name: (instrument.name ?? instrument.trading_symbol ?? '')
              .trim()
              .replace(/\s+/g, ' '),
            shortName: instrument.short_name?.trim() || null,
            isin: instrument.isin ? instrument.isin.toUpperCase() : null,
            segment,
            instrumentType,
            tickSize:
              instrumentType === 'INDEX'
                ? '0.0500'
                : paiseToTickSize(instrument.tick_size, '0.0500'),
            freezeQuantity:
              instrument.freeze_quantity === undefined ||
              instrument.freeze_quantity === null
                ? null
                : String(instrument.freeze_quantity),
            exchangeToken: instrument.exchange_token ?? null,
            providerSymbol: instrument.trading_symbol ?? null,
            providerSegment: segment,
          } satisfies InstrumentMasterRow;
        });

      const result = await upsertInstrumentMasterRows(provider.id, rows, {
        safetyCap,
        indexTickFallback: '0.0500',
      });
      this.tracking.completeStage(jobRunId, 'normalize', 'completed', { rows: rows.length });
      this.tracking.enterStage(jobRunId, 'persist');

      const targets = await getSyncTargetInstruments();
      const lastCompleted =
        (await getLatestCompletedSession()) ??
        new Date().toISOString().slice(0, 10);
      await createInstrumentStatusRows(
        targets.map((target) => target.instrumentId),
        '2022-01-01',
        lastCompleted,
      );
      this.tracking.completeStage(jobRunId, 'persist', 'completed', {
        instruments: result.instruments,
        mappings: result.mappings,
        skipped: result.skipped,
        statusRows: targets.length,
      });
      this.tracking.enterStage(jobRunId, 'finalize');

      await clearSystemIssues({
        sources: ['reconciliation'],
        kinds: ['unsupported_instrument'],
        providerId: provider.id,
      });
      if (result.excluded > 0) {
        await recordIssue({
          ruleId: 'DQ-019',
          severity: 'info',
          source: 'reconciliation',
          providerId: provider.id,
          instrumentId: null,
          scope: {},
          payload: {
            excluded: result.excluded,
            limited: result.limited,
            rawPayloadId: raw.id,
          },
        });
      }

      const summary = {
        fetched: master.length,
        ...result,
        statusRows: targets.length,
        rawPayloadId: raw.id,
      };
      await updateJobRun(jobRunId, {
        status: 'succeeded',
        finishedAt: new Date(),
        result: summary,
      });
      this.tracking.completeStage(jobRunId, 'finalize', 'completed', {
        fetched: summary.fetched,
        instruments: result.instruments,
        excluded: result.excluded,
      });
      this.logger.log(`Instrument sync complete: ${JSON.stringify(summary)}`);
      return summary;
    } catch (error) {
      const classification = classifyUpstoxError(error);
      await updateJobRun(jobRunId, {
        status: 'failed',
        finishedAt: new Date(),
        error: {
          code: classification.kind,
          message: classification.message,
          retryable: classification.retryable,
          details: { errorCode: classification.errorCode ?? null },
        },
      });
      throw error;
    }
  }

  async calendarSync(jobRunId: string) {
    await updateJobRun(jobRunId, {
      status: 'running',
      startedAt: new Date(),
    });
    const provider = await findProviderByCode('upstox');
    const exchange = await findExchangeByCode('NSE');
    if (!provider || !exchange) throw new Error('Reference data is not seeded');

    const years = [2022, 2023, 2024, 2025, 2026, 2027];
    const rows = await syncTradingCalendarFixture(
      exchange.id,
      provider.id,
      years,
    );
    // Calendar changes invalidate coverage projections for dates that stopped
    // trading; rebuild their status counters before reporting the sync.
    const pruned = await pruneNonTradingProjections();
    const targets = await getSyncTargetInstruments();
    for (const target of targets) {
      await this.quality.recomputeInstrumentStatus(target.instrumentId);
    }
    this.tracking.completeStage(jobRunId, 'fixture', 'completed', {
      rows,
      years: years.length,
      ...pruned,
      statusesRefreshed: targets.length,
    });
    this.tracking.enterStage(jobRunId, 'reconcile');
    const result: Record<string, unknown> = {
      rows,
      years,
      source: 'nse-reviewed-fixture',
      pruned,
      statusesRefreshed: targets.length,
      reconciled: false,
      mismatches: 0,
    };

    const client = this.client(jobRunId);
    if (!client.configurationReason()) {
      try {
        const holidays = await client.fetchMarketHolidays();
        const serialized = JSON.stringify(holidays);
        await createRawProviderPayload({
          providerId: provider.id,
          endpoint: '/v2/market/holidays',
          requestFingerprint: sha256Hex('market-holidays|current-year'),
          requestParams: null,
          payload: holidays,
          payloadBytes: Buffer.byteLength(serialized, 'utf8'),
          payloadSha256: sha256Hex(serialized),
          retentionClass: 'extended',
          expiresAt: new Date(Date.now() + 730 * 24 * 60 * 60 * 1000),
        });
        const mismatches = await this.reconcileHolidays(provider.id, holidays);
        const today = istToday();
        const timings = await client.fetchMarketTimings(today);
        const nseTiming = timings.find((timing) => timing.exchange === 'NSE');
        const calendarRow = await getTradingCalendarRow(today);
        if (
          nseTiming &&
          calendarRow?.session_open &&
          calendarRow.session_close
        ) {
          const expectedOpen = new Date(nseTiming.start_time).toISOString();
          const expectedClose = new Date(nseTiming.end_time).toISOString();
          const actualOpen = new Date(calendarRow.session_open).toISOString();
          const actualClose = new Date(calendarRow.session_close).toISOString();
          if (expectedOpen !== actualOpen || expectedClose !== actualClose) {
            await this.recordCalendarMismatch(provider.id, today, {
              expected: { open: expectedOpen, close: expectedClose },
              observed: { open: actualOpen, close: actualClose },
              source: 'market-timings',
            });
            result.mismatches = Number(result.mismatches ?? 0) + 1;
          }
        }
        const calendarAudit = await this.reconcileSpecialSessions(
          client,
          provider.id,
          targets,
        );
        result.calendarAudit = calendarAudit;
        result.reconciled = true;
        result.mismatches = Number(result.mismatches ?? 0) + mismatches;
      } catch (error) {
        this.logger.warn(`Calendar reconciliation skipped: ${String(error)}`);
        result.reconciliationError =
          error instanceof Error
            ? error.message
            : 'Calendar reconciliation failed';
      }
    }

    this.tracking.completeStage(jobRunId, 'reconcile', 'completed', {
      mismatches: Number(result.mismatches ?? 0),
      reconciled: result.reconciled === true,
      calendarAudit: result.calendarAudit,
    });
    this.tracking.enterStage(jobRunId, 'finalize');
    await updateJobRun(jobRunId, {
      status: 'succeeded',
      finishedAt: new Date(),
      result,
    });
    this.tracking.completeStage(jobRunId, 'finalize', 'completed', {
      rows,
      mismatches: Number(result.mismatches ?? 0),
    });
    return result;
  }

  private async reconcileHolidays(
    providerId: string,
    holidays: Awaited<ReturnType<UpstoxClient['fetchMarketHolidays']>>,
  ): Promise<number> {
    let mismatches = 0;
    for (const holiday of holidays) {
      const closed = holiday.closed_exchanges?.includes('NSE') ?? false;
      const open = holiday.open_exchanges?.find(
        (session) => session.exchange === 'NSE',
      );
      const date = holiday.date;
      const row = await getTradingCalendarRow(date);
      if (!row) continue;
      if (closed && row.is_trading_day) {
        await this.recordCalendarMismatch(providerId, date, {
          expected: 'closed',
          observed: 'trading',
          description: holiday.description,
        });
        mismatches += 1;
      }
      if (open) {
        const expectedOpen = new Date(open.start_time).toISOString();
        const expectedClose = new Date(open.end_time).toISOString();
        const actualOpen = row.session_open
          ? new Date(row.session_open).toISOString()
          : null;
        const actualClose = row.session_close
          ? new Date(row.session_close).toISOString()
          : null;
        if (actualOpen !== expectedOpen || actualClose !== expectedClose) {
          await this.recordCalendarMismatch(providerId, date, {
            expected: { open: expectedOpen, close: expectedClose },
            observed: { open: actualOpen, close: actualClose },
            description: holiday.description,
          });
          mismatches += 1;
        }
      }
    }
    return mismatches;
  }

  /**
   * Flags provider sessions that the calendar still treats as non-trading.
   * The fixture is reviewed data, so the audit raises evidence instead of
   * silently turning the day into a trading day.
   */
  private async reconcileSpecialSessions(
    client: UpstoxClient,
    providerId: string,
    targets: Awaited<ReturnType<typeof getSyncTargetInstruments>>,
  ): Promise<{
    from: string;
    to: string;
    checked: number;
    timingDates: number;
    raised: number;
    probeErrors: number;
  }> {
    const configured = Number(
      this.config.get<string>('CALENDAR_RECONCILE_LOOKBACK_DAYS', '90'),
    );
    const lookbackDays =
      Number.isFinite(configured) && configured >= 0
        ? Math.min(Math.floor(configured), 365)
        : 90;
    const to = istToday();
    const from = addDays(to, -lookbackDays);
    const probe =
      targets.find((target) => target.symbol === 'RELIANCE') ?? targets[0];
    if (lookbackDays === 0 || !probe) {
      return { from, to, checked: 0, timingDates: 0, raised: 0, probeErrors: 0 };
    }
    const externalKey = probe.externalKey;
    if (!externalKey) {
      return { from, to, checked: 0, timingDates: 0, raised: 0, probeErrors: 0 };
    }

    const rows = await getTradingSessionsForRange(from, to);
    const nonTrading = rows.filter((row) => !row.is_trading_day);
    const findings: {
      tradingDate: string;
      sessionOpen: string;
      sessionClose: string;
      bars: number;
      firstBar: string | null;
      lastBar: string | null;
    }[] = [];
    let timingDates = 0;
    let probeErrors = 0;

    for (const row of nonTrading) {
      try {
        const timings = await client.fetchMarketTimings(row.trading_date);
        const nse = timings.find((timing) => timing.exchange === 'NSE');
        if (!nse) continue;
        timingDates += 1;
        const response =
          row.trading_date === istToday()
            ? await client.fetchIntradayCandles({
                instrumentKey: externalKey,
                unit: 'minutes',
                interval: 1,
                instrumentId: probe.instrumentId,
              })
            : await client.fetchHistoricalCandles({
                instrumentKey: externalKey,
                from: row.trading_date,
                to: row.trading_date,
                unit: 'minutes',
                interval: 1,
                instrumentId: probe.instrumentId,
              });
        const candles = response.data.candles;
        if (candles.length === 0) continue;
        findings.push({
          tradingDate: row.trading_date,
          sessionOpen: new Date(nse.start_time).toISOString(),
          sessionClose: new Date(nse.end_time).toISOString(),
          bars: candles.length,
          firstBar: candles.at(-1)?.[0] ?? null,
          lastBar: candles[0]?.[0] ?? null,
        });
      } catch (error) {
        probeErrors += 1;
        this.logger.warn(
          `Calendar audit failed for ${row.trading_date}: ${String(error)}`,
        );
      }
    }

    // Clear only this audit's own findings so the holiday and today-timing
    // checks, which share DQ-005, keep their separate evidence.
    for (const date of eachDate(from, to)) {
      await clearSystemIssue(
        issueDedupeKey({
          source: 'reconciliation',
          kind: 'calendar_mismatch',
          providerId,
          instrumentId: null,
          scope: { ruleId: 'DQ-005', tradingDate: date, check: 'special-session-audit' },
        }),
      );
    }
    for (const finding of findings) {
      await recordIssue({
        ruleId: 'DQ-005',
        severity: 'critical',
        source: 'reconciliation',
        providerId,
        instrumentId: null,
        scope: {
          tradingDate: finding.tradingDate,
          check: 'special-session-audit',
        },
        payload: {
          ...finding,
          reason: 'provider session on a non-trading day',
          probeInstrumentId: probe.instrumentId,
          evidence: 'market-timings',
        },
      });
    }

    return {
      from,
      to,
      checked: nonTrading.length,
      timingDates,
      raised: findings.length,
      probeErrors,
    };
  }

  private async recordCalendarMismatch(
    providerId: string,
    date: string,
    details: Record<string, unknown>,
  ): Promise<void> {
    await recordIssue({
      ruleId: 'DQ-005',
      severity: 'critical',
      source: 'reconciliation',
      providerId,
      instrumentId: null,
      scope: { tradingDate: date },
      payload: { tradingDate: date, ...details },
    });
  }
}
