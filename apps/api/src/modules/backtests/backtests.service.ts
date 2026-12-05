import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Queue } from 'bullmq';
import { PAGINATION_DEFAULT_LIMIT, QUEUES } from '@ai-trading/domain';
import { istClock } from '@ai-trading/trading-engine';
import {
  BACKTEST_AUDIT_ACTIONS,
  BACKTEST_MAX_DAYS,
  BACKTEST_SUITE_PRESET,
  COST_MODEL_SCOPE_KEY,
  PROMOTION_REVIEW_TYPES,
  SLIPPAGE_MODEL_SCOPE_KEY,
  deriveBacktestRunName,
  planSuiteWindows,
  toBacktestMetricValues,
  validateSingleWindow,
  type BacktestMetricKey,
  type BacktestRunMode,
  type BacktestUniverseSnapshot,
  type PromotionGateKey,
  type PromotionGateWaiver,
  type PromotionReviewResults,
} from '@ai-trading/contracts/backtesting';
import {
  cancelBacktestRun,
  createBacktestRunWithJob,
  deleteBacktestRunAndJob,
  findActiveBacktestRun,
  getBacktestPromotionReview,
  getBacktestRun,
  getBacktestRunSummary,
  getBacktestWindowRowsWithMetrics,
  getConfigurationVersion,
  getStrategy,
  getStrategyVersion,
  getTradingCalendarBounds,
  getTradingDaysInRange,
  listActiveBacktestAccounts,
  listBacktestEquityPoints,
  listBacktestMetrics,
  listBacktestOrderIntents,
  listBacktestPromotionReviews,
  listBacktestRuns,
  listBacktestTrades,
  recordAudit,
  resolveEffectiveConfiguration,
  updateBacktestPromotionReview,
  updateJobRun,
} from '@ai-trading/database';
import {
  costModelConfigurationSchema,
  riskConfigurationSchema,
  slippageModelConfigurationSchema,
  validateJsonSchema,
} from '@ai-trading/configuration';
import {
  resolveStrategyRuntime,
  validateStrategyParameters,
} from '@ai-trading/strategies';
import { ISO_DATE_PATTERN, type RequestMeta } from '@ai-trading/contracts';
import { offsetPage } from '../../common/pagination/page.js';
import {
  researchInstrumentEligibility,
  resolveResearchUniverse,
} from '../../common/research/research-universe.js';
import type { CreateBacktestDto } from './dto/create-backtest.dto.js';
import type {
  BacktestEquityQueryDto,
  BacktestInstrumentQueryDto,
  BacktestIntentQueryDto,
  BacktestMetricsQueryDto,
  BacktestRunQueryDto,
  BacktestTradeQueryDto,
  BacktestWindowQueryDto,
} from './dto/backtest-query.dto.js';
import type { ConfirmPromotionReviewDto } from './dto/confirm-promotion.dto.js';

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function metricKey(value: string): BacktestMetricKey {
  return value as BacktestMetricKey;
}

function metricRows(
  rows: readonly { metricKey: string; metricValue: string | null }[],
) {
  return rows.map((row) => ({
    key: metricKey(row.metricKey),
    value: toNumber(row.metricValue),
  }));
}

function errorOf(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return asRecord(value) as {
    code?: string;
    message?: string;
    day?: string;
    windowId?: string;
  };
}

function universeSnapshot(value: unknown): BacktestUniverseSnapshot | null {
  const record = asRecord(value);
  const ids = asStringArray(record.instrumentIds);
  const marketInstrumentId =
    typeof record.marketInstrumentId === 'string'
      ? record.marketInstrumentId
      : typeof asRecord(record.market).id === 'string'
        ? (asRecord(record.market).id as string)
        : null;
  if (ids.length === 0 && !marketInstrumentId) return null;

  return {
    basis: 'current_constituents',
    marketInstrumentId,
    marketSymbol:
      typeof record.marketSymbol === 'string'
        ? record.marketSymbol
        : typeof asRecord(record.market).symbol === 'string'
          ? (asRecord(record.market).symbol as string)
          : null,
    instrumentIds: ids,
    instrumentCount:
      typeof record.instrumentCount === 'number'
        ? record.instrumentCount
        : ids.length,
  };
}

@Injectable()
export class BacktestsService {
  constructor(
    @InjectQueue(QUEUES.backtestExecution)
    private readonly queue: Queue,
  ) {}

  async list(query: BacktestRunQueryDto) {
    const limit = query.limit ?? PAGINATION_DEFAULT_LIMIT;
    const offset = query.offset ?? 0;
    const result = await listBacktestRuns({
      statuses: query.status ? [query.status] : undefined,
      modes: query.mode ? [query.mode] : undefined,
      strategyVersionId: query.strategyVersionId,
      fromDate: query.from,
      toDate: query.to,
      limit,
      offset,
    });

    return offsetPage(
      result.items.map((run) => ({
        id: run.id,
        strategyId: run.strategyId,
        strategyVersionId: run.strategyVersionId,
        version: run.version,
        codeRef: run.codeRef,
        configurationVersionId: run.configurationVersionId,
        riskConfigurationVersionId: run.riskConfigurationVersionId,
        costModelConfigurationVersionId: run.costModelConfigurationVersionId,
        slippageModelConfigurationVersionId:
          run.slippageModelConfigurationVersionId,
        accountId: run.accountId,
        name: run.name,
        datasetFrom: run.datasetFrom,
        datasetTo: run.datasetTo,
        initialCapital: run.initialCapital,
        costModelVersion: run.costModelVersion,
        slippageModelVersion: run.slippageModelVersion,
        mode: run.mode as BacktestRunMode,
        suiteVersion: run.suiteVersion,
        status: run.status,
        parameterHash: run.parameterHash,
        universe: asRecord(run.universe),
        parameters: asRecord(run.parameters),
        error: errorOf(run.error),
        createdAt: run.createdAt.toISOString(),
        startedAt: iso(run.startedAt),
        finishedAt: iso(run.finishedAt),
        jobRunId: run.jobRunId,
        windowsTotal: run.windowsTotal,
        windowsCompleted: run.windowsCompleted,
      })),
      result.total,
      limit,
      offset,
    );
  }

  summary(query: BacktestRunQueryDto) {
    return getBacktestRunSummary({
      statuses: query.status ? [query.status] : undefined,
      modes: query.mode ? [query.mode] : undefined,
      strategyVersionId: query.strategyVersionId,
      fromDate: query.from,
      toDate: query.to,
    });
  }

  /** Coverage readiness for the run dialog; the suite range is longer than an R3 evaluation. */
  async instruments(query: BacktestInstrumentQueryDto) {
    const { fromDate, toDate } = query;
    if (!ISO_DATE_PATTERN.test(fromDate) || !ISO_DATE_PATTERN.test(toDate)) {
      throw new BadRequestException('fromDate and toDate must be YYYY-MM-DD');
    }
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate must be on or before toDate');
    }
    const today = istClock(new Date()).date;
    if (toDate > today) {
      throw new BadRequestException('toDate cannot be in the future');
    }
    const calendar = await getTradingCalendarBounds();
    if (
      !calendar.fromDate ||
      !calendar.toDate ||
      fromDate < calendar.fromDate ||
      toDate > calendar.toDate
    ) {
      throw new BadRequestException(
        'The date range is outside the loaded NSE calendar',
      );
    }
    const days = await getTradingDaysInRange(fromDate, toDate);
    if (days.length === 0) {
      throw new BadRequestException(
        'The date range contains no NSE trading day',
      );
    }
    return researchInstrumentEligibility(
      fromDate,
      toDate,
      days.map((day) => day.tradingDate),
    );
  }

  async detail(id: string) {
    const run = await getBacktestRun(id);
    if (!run) throw new NotFoundException('Backtest run not found');

    const [windows, summaryMetricRows] = await Promise.all([
      getBacktestWindowRowsWithMetrics(id),
      listBacktestMetrics(id, null),
    ]);

    const configurations = {
      parameters: {
        configurationVersionId: run.configurationVersionId,
        configType: run.parameterConfigType,
        scopeKey: run.parameterConfigScopeKey,
        version: run.parameterConfigVersion,
        payloadHash: run.parameterConfigHash,
      },
      risk:
        run.riskVersion && run.riskHash
          ? {
              configurationVersionId: run.riskConfigurationVersionId!,
              configType: run.riskConfigType!,
              scopeKey: run.riskScopeKey!,
              version: run.riskVersion,
              payloadHash: run.riskHash,
            }
          : null,
      cost:
        run.costVersion && run.costHash
          ? {
              configurationVersionId: run.costModelConfigurationVersionId!,
              configType: run.costConfigType!,
              scopeKey: run.costScopeKey!,
              version: run.costVersion,
              payloadHash: run.costHash,
            }
          : null,
      slippage:
        run.slippageVersion && run.slippageHash
          ? {
              configurationVersionId: run.slippageModelConfigurationVersionId!,
              configType: run.slippageConfigType!,
              scopeKey: run.slippageScopeKey!,
              version: run.slippageVersion,
              payloadHash: run.slippageHash,
            }
          : null,
    };

    return {
      id: run.id,
      strategyId: run.strategyId,
      strategyVersionId: run.strategyVersionId,
      version: run.version,
      codeRef: run.codeRef,
      configurationVersionId: run.configurationVersionId,
      riskConfigurationVersionId: run.riskConfigurationVersionId,
      costModelConfigurationVersionId: run.costModelConfigurationVersionId,
      slippageModelConfigurationVersionId:
        run.slippageModelConfigurationVersionId,
      accountId: run.accountId,
      name: run.name,
      datasetFrom: run.datasetFrom,
      datasetTo: run.datasetTo,
      initialCapital: run.initialCapital,
      costModelVersion: run.costModelVersion,
      slippageModelVersion: run.slippageModelVersion,
      mode: run.mode as BacktestRunMode,
      suiteVersion: run.suiteVersion,
      status: run.status,
      parameterHash: run.parameterHash,
      universe: asRecord(run.universe),
      parameters: asRecord(run.parameters),
      error: errorOf(run.error),
      createdAt: run.createdAt.toISOString(),
      startedAt: iso(run.startedAt),
      finishedAt: iso(run.finishedAt),
      jobRunId: run.jobRunId,
      windowsTotal: windows.length,
      windowsCompleted: windows.filter(
        (window) => window.status === 'completed',
      ).length,
      strategyCode: run.strategyCode,
      strategyName: run.strategyName,
      parameterVersion: run.parameterConfigVersion,
      riskVersion: run.riskVersion,
      costModelConfigVersion: run.costVersion,
      slippageModelConfigVersion: run.slippageVersion,
      configurations,
      universeSnapshot: universeSnapshot(run.universe),
      windows: windows.map((window) => this.mapWindow(window)),
      summaryMetrics: toBacktestMetricValues(metricRows(summaryMetricRows)),
    };
  }

  async windows(id: string, _query: BacktestWindowQueryDto = {}) {
    await this.assertRunExists(id);
    const windows = await getBacktestWindowRowsWithMetrics(id);
    return windows.map((window) => this.mapWindow(window));
  }

  async trades(id: string, query: BacktestTradeQueryDto) {
    await this.assertRunExists(id);
    const limit = query.limit ?? PAGINATION_DEFAULT_LIMIT;
    const offset = query.offset ?? 0;
    const result = await listBacktestTrades({
      backtestRunId: id,
      windowId: query.windowId,
      instrumentId: query.instrumentId,
      limit,
      offset,
    });
    return offsetPage(
      result.items.map((trade) => ({
        id: trade.id,
        backtestRunId: trade.backtestRunId,
        windowId: trade.windowId,
        windowType: trade.windowType,
        instrumentId: trade.instrumentId,
        symbol: trade.symbol,
        direction: trade.direction,
        entryAt: trade.entryAt.toISOString(),
        exitAt: trade.exitAt.toISOString(),
        quantity: toNumber(trade.quantity) ?? 0,
        entryPrice: toNumber(trade.entryPrice) ?? 0,
        exitPrice: toNumber(trade.exitPrice) ?? 0,
        grossPnl: toNumber(trade.grossPnl) ?? 0,
        costsTotal: toNumber(trade.costsTotal) ?? 0,
        costs: asRecord(trade.costs),
        entrySlippageTicks: toNumber(trade.entrySlippageTicks),
        exitSlippageTicks: toNumber(trade.exitSlippageTicks),
        initialStop: toNumber(trade.initialStop),
        target: toNumber(trade.target),
        exitReason: trade.exitReason,
      })),
      result.total,
      limit,
      offset,
    );
  }

  async intents(id: string, query: BacktestIntentQueryDto) {
    await this.assertRunExists(id);
    const limit = query.limit ?? PAGINATION_DEFAULT_LIMIT;
    const offset = query.offset ?? 0;
    const result = await listBacktestOrderIntents({
      backtestRunId: id,
      windowId: query.windowId,
      status: query.status,
      intentType: query.intentType,
      limit,
      offset,
    });
    return offsetPage(
      result.items.map((intent) => ({
        id: intent.id,
        backtestRunId: intent.backtestRunId,
        windowId: intent.windowId,
        windowType: intent.windowType,
        instrumentId: intent.instrumentId,
        symbol: intent.symbol,
        tradeId: intent.tradeId,
        intentType: intent.intentType,
        side: intent.side,
        requestedAt: intent.requestedAt.toISOString(),
        candleStart: intent.candleStart.toISOString(),
        limitPrice: toNumber(intent.limitPrice),
        quantity: toNumber(intent.quantity) ?? 0,
        status: intent.status,
        reasonCode: intent.reasonCode,
        resolvedAt: iso(intent.resolvedAt),
        fillPrice: toNumber(intent.fillPrice),
        slippageTicks: toNumber(intent.slippageTicks),
        spreadTicks: toNumber(intent.spreadTicks),
      })),
      result.total,
      limit,
      offset,
    );
  }

  async equity(id: string, query: BacktestEquityQueryDto) {
    await this.assertRunExists(id);
    if (query.windowId) await this.assertWindowBelongsToRun(id, query.windowId);
    const points = await listBacktestEquityPoints(id, query.windowId);
    return points.map((point) => ({
      windowId: point.windowId,
      curveDate: point.curveDate,
      equity: toNumber(point.equity) ?? 0,
      cash: toNumber(point.cash) ?? 0,
      openPnl: toNumber(point.openPnl) ?? 0,
      drawdownPct: toNumber(point.drawdownPct) ?? 0,
      exposure: toNumber(point.exposure),
    }));
  }

  async metrics(id: string, query: BacktestMetricsQueryDto) {
    await this.assertRunExists(id);
    const windowId = query.windowId ?? null;
    if (windowId) await this.assertWindowBelongsToRun(id, windowId);
    const rows = await listBacktestMetrics(id, windowId);
    return {
      windowId,
      metrics: toBacktestMetricValues(metricRows(rows)),
      rows: rows.map((row) => ({
        windowId: row.windowId,
        key: row.metricKey,
        value: toNumber(row.metricValue),
        unit: row.metricUnit ?? 'count',
        group: row.metricGroup ?? 'activity',
      })),
    };
  }

  async promotionReviews(id: string) {
    await this.assertRunExists(id);
    const reviews = await listBacktestPromotionReviews(id);
    const ordered = [...reviews].sort(
      (left, right) =>
        PROMOTION_REVIEW_TYPES.indexOf(left.reviewType as never) -
        PROMOTION_REVIEW_TYPES.indexOf(right.reviewType as never),
    );
    return ordered.map((review) => this.mapReview(review));
  }

  async create(
    body: CreateBacktestDto,
    actorUserId: string,
    meta: RequestMeta,
  ) {
    this.assertCreateShape(body);

    const version = await getStrategyVersion(body.strategyVersionId);
    if (!version) throw new NotFoundException('Strategy version not found');
    const strategy = await getStrategy(version.strategyId);
    if (!strategy) throw new NotFoundException('Strategy not found');

    const runtime = resolveStrategyRuntime({
      code: strategy.code,
      codeRef: version.codeRef,
      parameterSchema: asRecord(version.parameterSchema),
    });
    if (runtime.status !== 'registered') {
      throw new UnprocessableEntityException(
        runtime.error ?? 'Strategy version is not runnable',
      );
    }

    const now = new Date();
    const parameters = await this.resolveParameterConfig(
      version.id,
      strategy.code,
      body.configurationVersionId,
      now,
    );
    const parameterErrors = validateStrategyParameters(
      asRecord(version.parameterSchema),
      parameters.payload,
    );
    if (parameterErrors.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        message: 'Invalid strategy parameters',
        errors: parameterErrors,
      });
    }

    const risk = await this.resolveTypedConfig(
      'risk',
      version.id,
      body.riskConfigurationVersionId,
      now,
      riskConfigurationSchema,
      'risk',
    );
    const cost = await this.resolveTypedConfig(
      'cost',
      version.id,
      body.costModelConfigurationVersionId,
      now,
      costModelConfigurationSchema,
      'cost model',
    );
    const slippage = await this.resolveTypedConfig(
      'slippage',
      version.id,
      body.slippageModelConfigurationVersionId,
      now,
      slippageModelConfigurationSchema,
      'slippage model',
    );

    const today = istClock(new Date()).date;
    const calendar = await getTradingCalendarBounds();
    const plans =
      body.mode === 'suite'
        ? planSuiteWindows(BACKTEST_SUITE_PRESET)
        : [this.singleWindowPlan(body, today)];

    const datasetFrom = plans.reduce(
      (earliest, plan) => (plan.fromDate < earliest ? plan.fromDate : earliest),
      plans[0]!.fromDate,
    );
    const datasetTo = plans.reduce(
      (latest, plan) => (plan.toDate > latest ? plan.toDate : latest),
      plans[0]!.toDate,
    );

    if (!calendar.fromDate || !calendar.toDate) {
      throw new BadRequestException('The NSE trading calendar is empty');
    }
    if (datasetFrom < calendar.fromDate || datasetTo > calendar.toDate) {
      throw new BadRequestException(
        'The backtest range is outside the loaded NSE calendar',
      );
    }

    const days = await getTradingDaysInRange(datasetFrom, datasetTo);
    if (days.length === 0) {
      throw new BadRequestException(
        'The backtest range contains no NSE trading day',
      );
    }

    const universe = await resolveResearchUniverse(
      body.instrumentIds,
      datasetFrom,
      datasetTo,
      days.map((day) => day.tradingDate),
    );

    const active = await findActiveBacktestRun(version.id);
    if (active) {
      throw new ConflictException(
        'A backtest run is already queued or running for this strategy version',
      );
    }

    const accounts = await listActiveBacktestAccounts();
    if (accounts.length !== 1) {
      throw new UnprocessableEntityException(
        'Exactly one active offline, research or backtesting account is required for a backtest run',
      );
    }

    const costModelVersion = `${cost.scopeKey}@${cost.version}`;
    const slippageModelVersion = `${slippage.scopeKey}@${slippage.version}`;
    const name =
      body.name?.trim() ||
      deriveBacktestRunName({
        strategyCode: strategy.code,
        mode: body.mode,
        fromDate: datasetFrom,
        toDate: datasetTo,
      });

    let created: Awaited<ReturnType<typeof createBacktestRunWithJob>>;
    try {
      created = await createBacktestRunWithJob({
        strategyVersionId: version.id,
        configurationVersionId: parameters.configurationVersionId,
        riskConfigurationVersionId: risk.configurationVersionId,
        costModelConfigurationVersionId: cost.configurationVersionId,
        slippageModelConfigurationVersionId: slippage.configurationVersionId,
        accountId: accounts[0]!.id,
        name: name.slice(0, 160),
        datasetFrom,
        datasetTo,
        initialCapital: body.initialCapital.toFixed(2),
        costModelVersion,
        slippageModelVersion,
        mode: body.mode,
        suiteVersion:
          body.mode === 'suite' ? BACKTEST_SUITE_PRESET.version : null,
        parameterHash: parameters.payloadHash,
        universe: {
          basis: 'current_constituents',
          market: universe.market,
          marketInstrumentId: universe.market.id,
          marketSymbol: universe.market.symbol,
          requestedIds: universe.requestedIds,
          resolved: universe.resolved,
          instrumentIds: universe.resolved.map((instrument) => instrument.id),
          instrumentCount: universe.resolved.length,
          excluded: universe.excluded,
        },
        parameters: {
          mode: body.mode,
          windowType: body.windowType ?? null,
          universeBasis: 'current_constituents',
          tickSizeBasis: 'current',
          parameterHash: parameters.payloadHash,
          ...(body.windowType === 'custom' &&
          body.stressSlippageMultiplier !== undefined
            ? { stressSlippageMultiplier: body.stressSlippageMultiplier }
            : {}),
        },
        note: null,
        createdBy: actorUserId,
        windows: plans.map((plan) => ({
          windowIndex: plan.index,
          windowType: plan.type,
          fromDate: plan.fromDate,
          toDate: plan.toDate,
          parameters: {
            suiteVersion:
              body.mode === 'suite' ? BACKTEST_SUITE_PRESET.version : null,
            slippageMultiplier:
              plan.type === 'stress'
                ? plan.slippageMultiplier
                : body.windowType === 'custom'
                  ? (body.stressSlippageMultiplier ?? 1)
                  : plan.slippageMultiplier,
            costModelVersion,
            slippageModelVersion,
            instrumentExclusions: [],
          },
        })),
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException(
          'A backtest run is already queued or running for this strategy version',
        );
      }
      throw error;
    }

    try {
      await this.queue.add(
        'backtest-execution',
        { jobRunId: created.jobRun.id, backtestRunId: created.run.id },
        {
          jobId: created.jobRun.id,
          attempts: 1,
          removeOnComplete: 200,
          removeOnFail: 500,
        },
      );
    } catch {
      await deleteBacktestRunAndJob(created.run.id, created.jobRun.id);
      throw new ServiceUnavailableException(
        'The background queue is unavailable',
      );
    }

    await recordAudit({
      actorUserId,
      accountId: accounts[0]!.id,
      action: BACKTEST_AUDIT_ACTIONS.runCreated,
      entityType: 'backtest_run',
      entityId: created.run.id,
      beforeState: null,
      afterState: {
        strategy: strategy.code,
        strategyVersionId: version.id,
        version: version.version,
        mode: body.mode,
        suiteVersion:
          body.mode === 'suite' ? BACKTEST_SUITE_PRESET.version : null,
        datasetFrom,
        datasetTo,
        initialCapital: body.initialCapital,
        windows: plans.length,
        instruments: universe.resolved.length,
        jobRunId: created.jobRun.id,
      },
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.detail(created.run.id);
  }

  async confirmPromotionReview(
    id: string,
    reviewId: string,
    body: ConfirmPromotionReviewDto,
    actorUserId: string,
    meta: RequestMeta,
  ) {
    const run = await getBacktestRun(id);
    if (!run) throw new NotFoundException('Backtest run not found');
    const review = await getBacktestPromotionReview(id, reviewId);
    if (!review) throw new NotFoundException('Promotion review not found');

    const results = asRecord(
      review.results,
    ) as unknown as PromotionReviewResults;
    const gateResults = Array.isArray(results.gates) ? results.gates : [];
    const note = body.note?.trim() ?? '';
    const holdoutReused = results.holdoutUsage?.reused === true;

    if (body.status === 'waived' && note.length === 0) {
      throw new UnprocessableEntityException(
        'A note is required to waive a promotion review',
      );
    }
    if (body.status === 'passed' && holdoutReused && note.length === 0) {
      throw new UnprocessableEntityException(
        'A note is required to pass a review that reuses a holdout window',
      );
    }

    const existingWaivers = Array.isArray(results.gateWaivers)
      ? results.gateWaivers
      : [];
    const waiverByKey = new Map<PromotionGateKey, PromotionGateWaiver>();
    for (const waiver of existingWaivers)
      waiverByKey.set(waiver.gateKey, waiver);

    const knownGateKeys = new Set(gateResults.map((gate) => gate.key));
    for (const waiver of body.gateWaivers ?? []) {
      if (!knownGateKeys.has(waiver.gateKey)) {
        throw new UnprocessableEntityException(
          `Gate ${waiver.gateKey} does not belong to this review`,
        );
      }
      waiverByKey.set(waiver.gateKey, {
        gateKey: waiver.gateKey,
        note: waiver.note.trim(),
        waivedBy: actorUserId,
        waivedAt: new Date().toISOString(),
      });
    }

    const waivedKeys = new Set(waiverByKey.keys());
    const blocking = gateResults.filter(
      (gate) =>
        gate.applicable &&
        (gate.status === 'failed' || gate.status === 'blocked') &&
        !waivedKeys.has(gate.key),
    );
    if (body.status === 'passed' && blocking.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        message:
          'A failed or blocked gate must be waived before a review can pass',
        gates: blocking.map((gate) => gate.key),
      });
    }

    const nextResults: PromotionReviewResults = {
      ...results,
      gateWaivers: [...waiverByKey.values()],
    };
    const reviewedAt = new Date();
    const updated = await updateBacktestPromotionReview(reviewId, {
      status: body.status,
      notes: note.length > 0 ? note : null,
      results: nextResults as unknown as Record<string, unknown>,
      reviewedBy: actorUserId,
      reviewedAt,
    });
    if (!updated) throw new NotFoundException('Promotion review not found');

    await recordAudit({
      actorUserId,
      accountId: run.accountId,
      action: BACKTEST_AUDIT_ACTIONS.promotionReviewConfirmed,
      entityType: 'strategy_promotion_review',
      entityId: reviewId,
      beforeState: { status: review.status, notes: review.notes },
      afterState: {
        status: updated.status,
        notes: updated.notes,
        gateWaivers: nextResults.gateWaivers.map((waiver) => waiver.gateKey),
        backtestRunId: id,
      },
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.mapReview(updated);
  }

  async cancel(id: string, actorUserId: string, meta: RequestMeta) {
    const run = await getBacktestRun(id);
    if (!run) throw new NotFoundException('Backtest run not found');
    if (
      run.status === 'completed' ||
      run.status === 'failed' ||
      run.status === 'cancelled'
    ) {
      return this.detail(id);
    }

    const cancelled = await cancelBacktestRun(id);
    if (run.jobRunId) {
      await updateJobRun(run.jobRunId, {
        status: 'cancelled',
        finishedAt: new Date(),
      });
      await this.queue.remove(run.jobRunId).catch(() => undefined);
    }

    await recordAudit({
      actorUserId,
      accountId: run.accountId,
      action: BACKTEST_AUDIT_ACTIONS.runCancelled,
      entityType: 'backtest_run',
      entityId: id,
      beforeState: { status: run.status },
      afterState: { status: cancelled?.status ?? 'cancelled' },
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.detail(id);
  }

  private mapWindow(
    window: Awaited<
      ReturnType<typeof getBacktestWindowRowsWithMetrics>
    >[number],
  ) {
    return {
      id: window.id,
      backtestRunId: window.backtestRunId,
      windowIndex: window.windowIndex,
      windowType: window.windowType,
      fromDate: window.fromDate,
      toDate: window.toDate,
      status: window.status,
      parameters: asRecord(window.parameters),
      summary: asRecord(window.summary),
      error: errorOf(window.error),
      startedAt: iso(window.startedAt),
      finishedAt: iso(window.finishedAt),
      metrics: toBacktestMetricValues(metricRows(window.metrics)),
    };
  }

  private mapReview(
    review: Awaited<ReturnType<typeof listBacktestPromotionReviews>>[number],
  ) {
    return {
      id: review.id,
      strategyVersionId: review.strategyVersionId,
      backtestRunId: review.backtestRunId,
      reviewType: review.reviewType,
      status: review.status,
      thresholds: asRecord(review.thresholds),
      results: asRecord(review.results),
      reviewedBy: review.reviewedBy,
      reviewedAt: iso(review.reviewedAt),
      notes: review.notes,
      createdAt: review.createdAt.toISOString(),
    };
  }

  private async assertRunExists(id: string) {
    const run = await getBacktestRun(id);
    if (!run) throw new NotFoundException('Backtest run not found');
    return run;
  }

  private async assertWindowBelongsToRun(id: string, windowId: string) {
    const windows = await getBacktestWindowRowsWithMetrics(id);
    if (!windows.some((window) => window.id === windowId)) {
      throw new NotFoundException('Backtest window not found');
    }
  }

  private assertCreateShape(body: CreateBacktestDto) {
    if (body.mode === 'suite') {
      if (body.fromDate || body.toDate || body.windowType) {
        throw new BadRequestException(
          'fromDate, toDate and windowType are forbidden for a suite run',
        );
      }
      if (body.stressSlippageMultiplier !== undefined) {
        throw new BadRequestException(
          'The suite stress slippage multiplier is fixed at 1.5',
        );
      }
      return;
    }

    if (!body.fromDate || !body.toDate || !body.windowType) {
      throw new BadRequestException(
        'fromDate, toDate and windowType are required for a single run',
      );
    }
    if (
      body.windowType !== 'custom' &&
      body.stressSlippageMultiplier !== undefined
    ) {
      throw new BadRequestException(
        'stressSlippageMultiplier is only valid for a custom single window',
      );
    }
  }

  private singleWindowPlan(body: CreateBacktestDto, today: string) {
    if (!body.fromDate || !body.toDate || !body.windowType) {
      throw new BadRequestException(
        'fromDate, toDate and windowType are required for a single run',
      );
    }
    if (
      !ISO_DATE_PATTERN.test(body.fromDate) ||
      !ISO_DATE_PATTERN.test(body.toDate)
    ) {
      throw new BadRequestException('fromDate and toDate must be YYYY-MM-DD');
    }
    const errors = validateSingleWindow(
      {
        fromDate: body.fromDate,
        toDate: body.toDate,
        windowType: body.windowType,
      },
      { notAfter: today, maxDays: BACKTEST_MAX_DAYS },
    );
    if (errors.length > 0) {
      throw new BadRequestException(errors.join('; '));
    }
    return {
      index: 0,
      type: body.windowType,
      fromDate: body.fromDate,
      toDate: body.toDate,
      slippageMultiplier: body.stressSlippageMultiplier ?? 1,
    };
  }

  private async resolveParameterConfig(
    strategyVersionId: string,
    strategyCode: string,
    explicitId: string | undefined,
    at: Date,
  ) {
    if (explicitId) {
      const config = await getConfigurationVersion(explicitId);
      if (
        !config ||
        config.configType !== 'strategy' ||
        config.scopeKey !== strategyCode
      ) {
        throw new UnprocessableEntityException(
          'Parameter configuration version not found for this strategy',
        );
      }
      return {
        configurationVersionId: config.id,
        payload: config.payload,
        payloadHash: config.payloadHash,
        version: config.version,
      };
    }

    const effective = await resolveEffectiveConfiguration(
      strategyVersionId,
      'parameters',
      at,
    );
    if (!effective) {
      throw new UnprocessableEntityException(
        'No parameters configuration is effective for this strategy version',
      );
    }
    return effective;
  }

  private async resolveTypedConfig(
    role: 'risk' | 'cost' | 'slippage',
    strategyVersionId: string,
    explicitId: string | undefined,
    at: Date,
    schema: Record<string, unknown>,
    label: string,
  ) {
    const expectedType =
      role === 'risk'
        ? 'risk'
        : role === 'cost'
          ? 'cost_model'
          : 'slippage_model';
    let config: {
      id: string;
      configType: string;
      scopeKey: string;
      version: number;
      payload: unknown;
      payloadHash: string;
    } | null = null;

    if (explicitId) {
      const explicit = await getConfigurationVersion(explicitId);
      if (!explicit || explicit.configType !== expectedType) {
        throw new UnprocessableEntityException(
          `${label} configuration version not found for this run`,
        );
      }
      config = explicit;
    } else {
      const effective = await resolveEffectiveConfiguration(
        strategyVersionId,
        role,
        at,
      );
      if (!effective) {
        throw new UnprocessableEntityException(
          `No ${label} configuration is effective for this strategy version`,
        );
      }
      config = {
        id: effective.configurationVersionId,
        configType: effective.configType,
        scopeKey: effective.scopeKey,
        version: effective.version,
        payload: effective.payload,
        payloadHash: effective.payloadHash,
      };
    }

    if (
      (role === 'cost' && config.scopeKey !== COST_MODEL_SCOPE_KEY) ||
      (role === 'slippage' && config.scopeKey !== SLIPPAGE_MODEL_SCOPE_KEY)
    ) {
      throw new UnprocessableEntityException(
        `${label} configuration has an unsupported scope ${config.scopeKey}`,
      );
    }

    const errors = validateJsonSchema(schema, config.payload);
    if (errors.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        message: `Invalid ${label} configuration`,
        errors,
      });
    }

    return {
      configurationVersionId: config.id,
      payload: config.payload,
      payloadHash: config.payloadHash,
      version: config.version,
      scopeKey: config.scopeKey,
      configType: config.configType,
    };
  }
}
