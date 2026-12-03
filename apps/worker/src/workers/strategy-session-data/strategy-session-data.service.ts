import { Injectable } from '@nestjs/common';
import type {
  Bar,
  StrategyInstrument,
  VolumeSlotSample,
} from '@ai-trading/domain';
import {
  getCoverageInRange,
  getFinalCandlesForDay,
  getFiveMinuteSlotVolume,
  getIndexCandlesForDates,
  getProviderOmissionsInRange,
} from '@ai-trading/database';
import { missingMinutes } from '@ai-trading/market-data';
import { isNormalSession, istInstant } from '@ai-trading/trading-engine';
import { EMA_LOOKBACK_SESSIONS } from '@ai-trading/contracts';
import type {
  StrategyDayAssessment,
  StrategyDaySkip,
  StrategySessionDataCoverage,
  StrategySessionDayData,
  StrategySessionDayRequest,
} from '@ai-trading/contracts/worker';

function toNumber(value: string | number): number {
  return typeof value === 'number' ? value : Number(value);
}

function toBar(row: {
  candleStart: Date;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
}): Bar {
  return {
    instrument: '',
    timeframe: '1m',
    timestamp: row.candleStart,
    open: toNumber(row.open),
    high: toNumber(row.high),
    low: toNumber(row.low),
    close: toNumber(row.close),
    volume: toNumber(row.volume),
  };
}

/**
 * Loads everything one trading session needs. R3 evaluation and R4 backtesting share this
 * service so both read the same bars, coverage, index history and volume baseline.
 */
@Injectable()
export class StrategySessionDataService {
  async loadDay(
    request: StrategySessionDayRequest,
  ): Promise<StrategySessionDayData> {
    const tradingDate = request.day.tradingDate;
    const instrumentIds = [...request.instrumentIds];
    const allIds = [...instrumentIds, request.indexInstrument.id];

    const omissions = await getProviderOmissionsInRange(
      allIds,
      tradingDate,
      tradingDate,
    );
    const omissionByInstrument = new Map(
      omissions.map((omission) => [omission.instrumentId, omission]),
    );

    const coverage = await getCoverageInRange(allIds, tradingDate, tradingDate);
    const coverageByInstrument = new Map(
      coverage.map((row) => [
        row.instrumentId,
        row satisfies StrategySessionDataCoverage,
      ]),
    );

    const candles = await getFinalCandlesForDay(allIds, tradingDate);
    const barsByInstrument = new Map<string, Bar[]>();
    const indexBars: Bar[] = [];
    for (const row of candles) {
      if (row.instrumentId === request.indexInstrument.id) {
        indexBars.push({
          ...toBar(row),
          instrument: request.indexInstrument.symbol,
        });
        continue;
      }
      const list = barsByInstrument.get(row.instrumentId) ?? [];
      list.push(toBar(row));
      barsByInstrument.set(row.instrumentId, list);
    }

    const priorDates = request.priorDays
      .map((item) => item.tradingDate)
      .slice(-60);
    const indexDates = priorDates.slice(-(EMA_LOOKBACK_SESSIONS - 1));
    const indexHistory = await getIndexCandlesForDates(
      request.indexInstrument.id,
      indexDates,
    );
    const volumeHistory = await this.loadVolumeHistory(
      instrumentIds,
      request.parameters,
      priorDates,
      tradingDate,
    );

    return {
      coverageByInstrument,
      omissions,
      omissionByInstrument,
      barsByInstrument,
      indexBars,
      indexHistory: indexHistory.map((row) => ({
        ...toBar(row),
        instrument: request.indexInstrument.symbol,
      })),
      volumeHistory,
      priorDates,
    };
  }

  /**
   * Applies the strict R2/R3 preflight to loaded data. The caller owns corporate-action
   * exclusions because they are window-scoped and must be recorded per window.
   */
  assessDay(
    request: StrategySessionDayRequest,
    data: StrategySessionDayData,
    instruments: readonly StrategyInstrument[],
  ): StrategyDayAssessment {
    const day = request.day;
    if (!day.sessionOpen || !day.sessionClose) {
      return {
        marketSkipReason: 'session_missing',
        eligible: [],
        skips: [],
        unverifiableExit: [],
      };
    }
    if (
      !day.isTradingDay ||
      !isNormalSession(day.sessionOpen, day.sessionClose)
    ) {
      return {
        marketSkipReason: 'special_session',
        eligible: [],
        skips: [],
        unverifiableExit: [],
      };
    }

    const indexCoverage = data.coverageByInstrument.get(
      request.indexInstrument.id,
    );
    const indexExpected = indexCoverage?.expectedBars ?? null;
    const indexStored = indexCoverage?.storedBars ?? null;
    const indexOmission = data.omissionByInstrument.get(
      request.indexInstrument.id,
    );

    if (indexOmission) {
      return {
        marketSkipReason: 'provider_omission',
        eligible: [],
        skips: [],
        unverifiableExit: [],
      };
    }
    if (indexStored === null || indexExpected === null || indexStored === 0) {
      return {
        marketSkipReason: 'index_insufficient_coverage',
        eligible: [],
        skips: [],
        unverifiableExit: [],
      };
    }

    const session = {
      open: day.sessionOpen,
      close: day.sessionClose,
      breaks: [] as { start: Date; end: Date }[],
    };
    const entryEnd = istInstant(
      day.tradingDate,
      request.parameters.entryWindowEnd,
    );
    const indexRequiredMissing = missingMinutes(
      session,
      data.indexBars.map((bar) => bar.timestamp),
    ).filter((minute) => minute.getTime() < entryEnd.getTime());
    if (indexRequiredMissing.length > 0) {
      return {
        marketSkipReason: 'index_insufficient_coverage',
        eligible: [],
        skips: [],
        unverifiableExit: [],
      };
    }

    const eligible: StrategyInstrument[] = [];
    const skips: StrategyDaySkip[] = [];
    const unverifiableExit: string[] = [];

    for (const instrument of instruments) {
      const coverage = data.coverageByInstrument.get(instrument.id);
      const coverageEvidence = {
        expectedBars: coverage?.expectedBars ?? null,
        storedBars: coverage?.storedBars ?? null,
        indexExpectedBars: indexExpected,
        indexStoredBars: indexStored,
      };
      if (data.omissionByInstrument.has(instrument.id)) {
        skips.push({
          instrumentId: instrument.id,
          reason: 'provider_omission',
          coverage: coverageEvidence,
        });
        continue;
      }
      if (!coverage) {
        skips.push({
          instrumentId: instrument.id,
          reason: 'coverage_missing',
          coverage: coverageEvidence,
        });
        continue;
      }

      const missing = missingMinutes(
        session,
        (data.barsByInstrument.get(instrument.id) ?? []).map(
          (bar) => bar.timestamp,
        ),
      );
      const requiredMissing = missing.filter(
        (minute) => minute.getTime() < entryEnd.getTime(),
      );
      if (requiredMissing.length > 0) {
        skips.push({
          instrumentId: instrument.id,
          reason: 'coverage_partial',
          coverage: coverageEvidence,
        });
        continue;
      }
      if (missing.length > 0) {
        // The decision window is intact but the exit window is not. The session book
        // withholds an entry rather than assuming a stop/target path.
        unverifiableExit.push(instrument.id);
      }
      eligible.push(instrument);
    }

    return { marketSkipReason: null, eligible, skips, unverifiableExit };
  }

  private async loadVolumeHistory(
    instrumentIds: readonly string[],
    parameters: { volumeLookbackSessions?: number },
    priorDates: readonly string[],
    tradingDate: string,
  ): Promise<Map<string, VolumeSlotSample[]>> {
    const lookback = Math.max(
      1,
      Math.min(60, parameters.volumeLookbackSessions ?? 20),
    );
    const from = priorDates[0] ?? tradingDate;
    const to = priorDates.at(-1) ?? tradingDate;
    const coverage = await getCoverageInRange([...instrumentIds], from, to);
    const completeByInstrument = new Map<string, string[]>();
    for (const row of coverage) {
      if (row.storedBars !== row.expectedBars) continue;
      const list = completeByInstrument.get(row.instrumentId) ?? [];
      list.push(row.tradingDate);
      completeByInstrument.set(row.instrumentId, list);
    }

    const selectedDates = new Set<string>();
    const datesByInstrument = new Map<string, Set<string>>();
    for (const instrumentId of instrumentIds) {
      const dates = (completeByInstrument.get(instrumentId) ?? [])
        .sort()
        .slice(-lookback);
      datesByInstrument.set(instrumentId, new Set(dates));
      for (const date of dates) selectedDates.add(date);
    }

    const rows = await getFiveMinuteSlotVolume(
      [...instrumentIds],
      [...selectedDates],
    );
    const history = new Map<string, VolumeSlotSample[]>();
    for (const row of rows) {
      if (!datesByInstrument.get(row.instrumentId)?.has(row.tradingDate))
        continue;
      const list = history.get(row.instrumentId) ?? [];
      list.push({
        tradingDate: row.tradingDate,
        slot: row.slot,
        volume: row.volume,
      });
      history.set(row.instrumentId, list);
    }
    return history;
  }
}
