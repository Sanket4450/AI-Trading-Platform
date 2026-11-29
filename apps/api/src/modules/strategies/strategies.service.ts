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
import { PAGINATION_DEFAULT_LIMIT, QUEUES, assessCoverageReadiness } from '@ai-trading/domain';
import type { InstrumentCoverageReadiness } from '@ai-trading/domain';
import {
  cancelEvaluationRun,
  createEvaluationRunWithJob,
  createStrategyVersion,
  deleteEvaluationRunAndJob,
  findActiveEvaluationRun,
  getConfigurationVersion,
  getCoverageInRange,
  getEvaluationRun,
  getEvaluationRunRiskConfiguration,
  getEvaluationRunSummary,
  getNifty50IndexInstruments,
  getProviderOmissionsInRange,
  getSignalForStrategy,
  getStrategy,
  getStrategySummary,
  getStrategyVersion,
  getSyncTargetEquities,
  getTradingCalendarBounds,
  getTradingDaysInRange,
  listActiveResearchAccounts,
  listEvaluationExclusions as listEvaluationExclusionRows,
  listEvaluationResults,
  listEvaluationRuns,
  listSignals,
  listStrategies,
  recordAudit,
  resolveEffectiveConfiguration,
  updateJobRun,
} from '@ai-trading/database';
import {
  riskConfigurationSchema,
  validateJsonSchema,
} from '@ai-trading/configuration';
import { istClock } from '@ai-trading/trading-engine';
import { resolveStrategyRuntime, validateStrategyParameters } from '@ai-trading/strategies';
import { offsetPage } from '../../common/pagination/page.js';
import type { SearchOffsetQueryDto } from '../../common/pagination/search-offset-query.dto.js';
import type { RequestMeta } from '../../common/http/request-meta.js';
import type { CreateStrategyVersionDto } from './dto/create-strategy-version.dto.js';
import type { CreateEvaluationRunDto } from './dto/create-evaluation-run.dto.js';
import type {
  EvaluationExclusionQueryDto,
  EvaluationInstrumentQueryDto,
  EvaluationResultQueryDto,
  EvaluationRunQueryDto,
  RunSignalQueryDto,
  SignalQueryDto,
} from './dto/evaluation-query.dto.js';import type { StrategyRuntimeDto } from './dto/strategy-response.dto.js';

const TERMINAL_RUN_STATUSES = new Set(['completed', 'failed', 'cancelled']);
const MAX_EVALUATION_DAYS = 750;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function asJsonSchema(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function toRuntimeDto(runtime: ReturnType<typeof resolveStrategyRuntime>): StrategyRuntimeDto {
  return {
    status: runtime.status,
    code: runtime.code,
    codeRef: runtime.codeRef,
    implementation: runtime.implementation,
    implementationVersion: runtime.implementationVersion,
    schemaMatches: runtime.schemaMatches,
    parameterNames: [...runtime.parameterNames],
    error: runtime.error,
  };
}

function daysBetween(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00.000Z`).getTime();
  const end = new Date(`${to}T00:00:00.000Z`).getTime();
  return Math.floor((end - start) / 86_400_000) + 1;
}

@Injectable()
export class StrategiesService {
  constructor(
    @InjectQueue(QUEUES.strategyEvaluation)
    private readonly evaluationQueue: Queue,
  ) {}

  async list(query: SearchOffsetQueryDto) {
    const limit = query.limit ?? PAGINATION_DEFAULT_LIMIT;
    const offset = query.offset ?? 0;
    const result = await listStrategies({ search: query.search, limit, offset });
    const items = result.items.map((item) => {
      const runtime = resolveStrategyRuntime({
        code: item.code,
        codeRef: item.latestCodeRef,
        parameterSchema: asJsonSchema(item.latestParameterSchema),
      });
      const { latestCodeRef: _codeRef, latestParameterSchema: _schema, ...rest } = item;
      return { ...rest, runtimeStatus: runtime.status };
    });
    return offsetPage(items, result.total, limit, offset);
  }

  summary(query: SearchOffsetQueryDto) {
    return getStrategySummary(query.search);
  }

  async detail(id: string) {
    const strategy = await getStrategy(id);
    if (!strategy) throw new NotFoundException('Strategy not found');

    const versions = strategy.versions.map((version) => {
      const runtime = resolveStrategyRuntime({
        code: strategy.code,
        codeRef: version.codeRef,
        parameterSchema: asJsonSchema(version.parameterSchema),
      });
      return {
        ...version,
        runtimeStatus: runtime.status,
        runtimeError: runtime.error,
      };
    });

    const latest = strategy.versions[0];
    const runtime = latest
      ? resolveStrategyRuntime({
          code: strategy.code,
          codeRef: latest.codeRef,
          parameterSchema: asJsonSchema(latest.parameterSchema),
        })
      : resolveStrategyRuntime({
          code: strategy.code,
          codeRef: null,
          parameterSchema: {},
        });

    return {
      ...strategy,
      versions,
      runtimeStatus: runtime.status,
      runtime: toRuntimeDto(runtime),
    };
  }

  async versions(id: string) {
    const strategy = await this.detail(id);
    return strategy.versions;
  }

  async effectiveConfiguration(
    id: string,
    versionId: string,
    role: string,
    at?: string,
  ) {
    const version = await getStrategyVersion(versionId);
    if (!version || version.strategyId !== id) {
      throw new NotFoundException('Strategy version not found');
    }
    const effectiveAt = at ? new Date(at) : new Date();
    if (Number.isNaN(effectiveAt.getTime())) {
      throw new NotFoundException('Invalid effective timestamp');
    }
    return resolveEffectiveConfiguration(versionId, role, effectiveAt);
  }

  async createVersion(
    strategyId: string,
    body: CreateStrategyVersionDto,
    actorUserId: string,
    meta: RequestMeta,
  ) {
    const strategy = await this.detail(strategyId);
    const created = await createStrategyVersion({
      strategyId,
      codeRef: body.codeRef,
      parameterSchema: body.parameterSchema,
      changelog: body.changelog ?? null,
      createdBy: actorUserId,
    });

    await recordAudit({
      actorUserId,
      accountId: null,
      action: 'strategy_version.created',
      entityType: 'strategy_version',
      entityId: created.id,
      beforeState: null,
      afterState: {
        strategy: strategy.code,
        version: created.version,
        codeRef: created.codeRef,
        status: created.status,
      },
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return created;
  }

  async createEvaluationRun(
    strategyId: string,
    body: CreateEvaluationRunDto,
    actorUserId: string,
    meta: RequestMeta,
  ) {
    const strategy = await this.detail(strategyId);
    const version = strategy.versions.find((item) => item.id === body.strategyVersionId);
    if (!version) throw new NotFoundException('Strategy version not found');

    const runtime = resolveStrategyRuntime({
      code: strategy.code,
      codeRef: version.codeRef,
      parameterSchema: asJsonSchema(version.parameterSchema),
    });
    if (runtime.status !== 'registered') {
      throw new UnprocessableEntityException(runtime.error ?? 'Strategy version is not runnable');
    }

    const now = new Date();
    const parameters = body.configurationVersionId
      ? await this.explicitParameterConfig(body.configurationVersionId, strategy.code)
      : await resolveEffectiveConfiguration(version.id, 'parameters', now);
    if (!parameters) {
      throw new UnprocessableEntityException(
        'No parameters configuration is effective for this strategy version',
      );
    }
    const parameterErrors = validateStrategyParameters(
      asJsonSchema(version.parameterSchema),
      parameters.payload,
    );
    if (parameterErrors.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        message: 'Invalid strategy parameters',
        errors: parameterErrors,
      });
    }

    const risk = await resolveEffectiveConfiguration(version.id, 'risk', now);
    if (!risk) {
      throw new UnprocessableEntityException(
        'No risk configuration is effective for this strategy version',
      );
    }
    const riskErrors = validateJsonSchema(riskConfigurationSchema, risk.payload);
    if (riskErrors.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        message: 'Invalid risk configuration',
        errors: riskErrors,
      });
    }

    const accounts = await listActiveResearchAccounts();
    if (accounts.length !== 1) {
      throw new UnprocessableEntityException(
        'Exactly one active offline/research account is required for an evaluation run',
      );
    }

    const days = await this.validateRunDates(body.fromDate, body.toDate);

    const universe = await this.resolveUniverse(
      body.instrumentIds,
      body.fromDate,
      body.toDate,
      days.map((day) => day.tradingDate),
    );

    const active = await findActiveEvaluationRun(version.id);
    if (active) {
      throw new ConflictException(
        'An evaluation run is already queued or running for this strategy version',
      );
    }

    let created: Awaited<ReturnType<typeof createEvaluationRunWithJob>>;
    try {
      created = await createEvaluationRunWithJob({
        strategyVersionId: version.id,
        configurationVersionId: parameters.configurationVersionId,
        riskConfigurationVersionId: risk.configurationVersionId,
        accountId: accounts[0]!.id,
        fromDate: body.fromDate,
        toDate: body.toDate,
        initialCapital: body.initialCapital.toFixed(2),
        universe,
        note: body.note ?? null,
        createdBy: actorUserId,
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException(
          'An evaluation run is already queued or running for this strategy version',
        );
      }
      throw error;
    }

    try {
      await this.evaluationQueue.add(
        'strategy-evaluation',
        { jobRunId: created.jobRun.id, evaluationRunId: created.run.id },
        {
          jobId: created.jobRun.id,
          attempts: 1,
          removeOnComplete: 200,
          removeOnFail: 500,
        },
      );
    } catch {
      await deleteEvaluationRunAndJob(created.run.id, created.jobRun.id);
      throw new ServiceUnavailableException('The background queue is unavailable');
    }

    await recordAudit({
      actorUserId,
      accountId: accounts[0]!.id,
      action: 'strategy.evaluation_run.created',
      entityType: 'strategy_evaluation_run',
      entityId: created.run.id,
      beforeState: null,
      afterState: {
        strategy: strategy.code,
        strategyVersionId: version.id,
        version: version.version,
        configurationVersionId: parameters.configurationVersionId,
        riskConfigurationVersionId: risk.configurationVersionId,
        fromDate: body.fromDate,
        toDate: body.toDate,
        initialCapital: body.initialCapital,
        jobRunId: created.jobRun.id,
      },
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.evaluationRunDetail(strategyId, created.run.id);
  }

  private async explicitParameterConfig(id: string, strategyCode: string) {
    const config = await getConfigurationVersion(id);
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

  private async resolveUniverse(
    instrumentIds: string[] | undefined,
    fromDate: string,
    toDate: string,
    tradingDays: string[],
  ) {
    const equities = await getSyncTargetEquities();
    const byId = new Map(equities.map((equity) => [equity.id, equity]));
    const requestedInput = [...new Set(instrumentIds ?? [])];

    const unknown = requestedInput.filter((id) => !byId.has(id));
    if (unknown.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        message: 'Every requested instrument must be an active sync-target equity',
        instrumentIds: unknown,
      });
    }

    const { readinessById } = await this.coverageReadiness(
      equities.map((equity) => equity.id),
      fromDate,
      toDate,
      tradingDays,
    );
    const isSelectable = (id: string) => {
      const status = readinessById.get(id)?.status;
      return status === 'eligible' || status === 'eligible_with_provider_gaps';
    };

    const eligible = equities.filter((equity) => isSelectable(equity.id));
    if (eligible.length === 0) {
      throw new UnprocessableEntityException(
        'No fully covered sync-target equity is available for this date range',
      );
    }

    const requested =
      requestedInput.length > 0 ? requestedInput : eligible.map((equity) => equity.id);

    const ineligible = requested.filter((id) => !isSelectable(id));
    if (ineligible.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        message:
          'Every requested instrument must be fully covered for the range; classified provider omissions are exempt',
        instruments: ineligible.map((id) => {
          const equity = byId.get(id);
          const readiness = readinessById.get(id);
          return {
            id,
            symbol: equity?.symbol ?? null,
            status: readiness?.status ?? 'no_data',
            unresolvedDays: readiness?.unresolvedDays ?? 0,
            firstUnresolvedDate: readiness?.firstUnresolvedDate ?? null,
            lastUnresolvedDate: readiness?.lastUnresolvedDate ?? null,
          };
        }),
      });
    }

    const resolved = requested
      .map((id) => byId.get(id)!)
      .sort((a, b) => a.symbol.localeCompare(b.symbol))
      .map((equity) => ({ id: equity.id, symbol: equity.symbol }));

    const indexInstruments = await getNifty50IndexInstruments();
    if (indexInstruments.length !== 1) {
      throw new UnprocessableEntityException(
        'Exactly one NIFTY 50 index instrument is required for market confirmation',
      );
    }
    const index = indexInstruments[0]!;

    const excluded =
      requestedInput.length > 0
        ? []
        : equities
            .filter((equity) => !isSelectable(equity.id))
            .map((equity) => ({
              id: equity.id,
              symbol: equity.symbol,
              reason:
                readinessById.get(equity.id)?.status === 'no_data'
                  ? 'no_coverage'
                  : 'incomplete_coverage',
            }));

    return {
      market: { id: index.id, symbol: index.symbol, exchange: index.exchange },
      requestedIds: requested,
      resolved,
      excluded,
    };
  }

  /** Range coverage split into strict complete days and classified provider omissions. */
  private async coverageReadiness(
    instrumentIds: string[],
    fromDate: string,
    toDate: string,
    tradingDays: string[],
  ) {
    const [coverage, omissions] = await Promise.all([
      getCoverageInRange(instrumentIds, fromDate, toDate),
      getProviderOmissionsInRange(instrumentIds, fromDate, toDate),
    ]);

    const coverageById = new Map<string, { tradingDate: string; expectedBars: number | null; storedBars: number | null }[]>();
    for (const row of coverage) {
      const list = coverageById.get(row.instrumentId) ?? [];
      list.push(row);
      coverageById.set(row.instrumentId, list);
    }
    const omissionsById = new Map<string, string[]>();
    for (const row of omissions) {
      const list = omissionsById.get(row.instrumentId) ?? [];
      list.push(row.tradingDate);
      omissionsById.set(row.instrumentId, list);
    }

    const readinessById = new Map<string, InstrumentCoverageReadiness>();
    for (const instrumentId of instrumentIds) {
      readinessById.set(
        instrumentId,
        assessCoverageReadiness({
          tradingDays,
          coverage: coverageById.get(instrumentId) ?? [],
          providerGapDates: omissionsById.get(instrumentId) ?? [],
        }),
      );
    }
    return { readinessById };
  }

  async evaluationInstruments(strategyId: string, query: EvaluationInstrumentQueryDto) {
    const strategy = await getStrategy(strategyId);
    if (!strategy) throw new NotFoundException('Strategy not found');

    const days = await this.validateRunDates(query.fromDate, query.toDate);
    const tradingDays = days.map((day) => day.tradingDate);
    const equities = await getSyncTargetEquities();
    const indexInstruments = await getNifty50IndexInstruments();
    const index = indexInstruments.length === 1 ? indexInstruments[0]! : null;

    const ids = [
      ...equities.map((equity) => equity.id),
      ...(index ? [index.id] : []),
    ];
    const { readinessById } = await this.coverageReadiness(
      ids,
      query.fromDate,
      query.toDate,
      tradingDays,
    );

    const instruments = equities.map((equity) => {
      const readiness = readinessById.get(equity.id)!;
      return {
        id: equity.id,
        symbol: equity.symbol,
        name: equity.name,
        ...readiness,
        selectable:
          readiness.status === 'eligible' ||
          readiness.status === 'eligible_with_provider_gaps',
      };
    });
    const indexReadiness = index ? readinessById.get(index.id)! : null;
    const indexDto =
      index && indexReadiness
        ? {
            id: index.id,
            symbol: index.symbol,
            status: indexReadiness.status,
            tradingDays: indexReadiness.tradingDays,
            completeDays: indexReadiness.completeDays,
            providerGapDays: indexReadiness.providerGapDays,
            unresolvedDays: indexReadiness.unresolvedDays,
          }
        : {
            id: null,
            symbol: null,
            status: 'no_data' as const,
            tradingDays: tradingDays.length,
            completeDays: 0,
            providerGapDays: 0,
            unresolvedDays: tradingDays.length,
          };

    return {
      fromDate: query.fromDate,
      toDate: query.toDate,
      tradingDays: tradingDays.length,
      eligibleCount: instruments.filter((instrument) => instrument.selectable).length,
      instruments,
      index: indexDto,
    };
  }

  async listEvaluationExclusions(
    strategyId: string,
    runId: string,
    query: EvaluationExclusionQueryDto,
  ) {
    await this.assertRunBelongsToStrategy(strategyId, runId);
    const limit = query.limit ?? PAGINATION_DEFAULT_LIMIT;
    const offset = query.offset ?? 0;
    const result = await listEvaluationExclusionRows({
      runId,
      tradingDate: query.date,
      instrumentId: query.instrumentId,
      limit,
      offset,
    });
    return offsetPage(
      result.items.map((row) => ({
        id: row.id,
        tradingDate: row.tradingDate,
        instrumentId: row.instrumentId,
        symbol: row.symbol,
        name: row.name,
        scope: row.scope,
        reasonCode: row.reasonCode,
        evidence: row.evidence as Record<string, unknown>,
      })),
      result.total,
      limit,
      offset,
    );
  }

  private async validateRunDates(fromDate: string, toDate: string) {
    if (!ISO_DATE.test(fromDate) || !ISO_DATE.test(toDate)) {
      throw new BadRequestException('fromDate and toDate must be YYYY-MM-DD');
    }
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate must be on or before toDate');
    }
    if (daysBetween(fromDate, toDate) > MAX_EVALUATION_DAYS) {
      throw new BadRequestException(`The evaluation range is limited to ${MAX_EVALUATION_DAYS} days`);
    }
    const today = istClock(new Date()).date;
    if (toDate > today) {
      throw new BadRequestException('toDate cannot be in the future');
    }
    const bounds = await getTradingCalendarBounds();
    if (!bounds.fromDate || !bounds.toDate || fromDate < bounds.fromDate || toDate > bounds.toDate) {
      throw new BadRequestException('The date range is outside the loaded NSE calendar');
    }
    const days = await getTradingDaysInRange(fromDate, toDate);
    if (days.length === 0) {
      throw new BadRequestException('The date range contains no NSE trading day');
    }
    return days;
  }

  async listEvaluationRuns(strategyId: string, query: EvaluationRunQueryDto) {
    const strategy = await this.detail(strategyId);
    const limit = query.limit ?? PAGINATION_DEFAULT_LIMIT;
    const offset = query.offset ?? 0;
    const result = await listEvaluationRuns({
      strategyId: strategy.id,
      status: query.status ? [query.status] : undefined,
      fromDate: query.from,
      toDate: query.to,
      limit,
      offset,
    });
    return offsetPage(
      result.items.map((run) => this.mapRun(run)),
      result.total,
      limit,
      offset,
    );
  }

  async evaluationRunDetail(strategyId: string, runId: string) {
    const run = await getEvaluationRun(runId);
    if (!run || run.strategyId !== strategyId) {
      throw new NotFoundException('Evaluation run not found');
    }
    const [summary, risk] = await Promise.all([
      getEvaluationRunSummary(runId),
      getEvaluationRunRiskConfiguration(runId),
    ]);
    const runtime = resolveStrategyRuntime({
      code: run.strategyCode,
      codeRef: run.codeRef,
      parameterSchema: asJsonSchema(run.parameterSchema),
    });

    return {
      ...this.mapRun(run),
      strategyId: run.strategyId,
      strategyCode: run.strategyCode,
      strategyName: run.strategyName,
      parameterVersion: run.parameterVersion,
      parameterHash: run.parameterHash,
      riskVersion: risk?.version ?? null,
      runtime: toRuntimeDto(runtime),
      summary,
    };
  }

  async listEvaluationResults(
    strategyId: string,
    runId: string,
    query: EvaluationResultQueryDto,
  ) {
    await this.assertRunBelongsToStrategy(strategyId, runId);
    const limit = query.limit ?? PAGINATION_DEFAULT_LIMIT;
    const offset = query.offset ?? 0;
    const result = await listEvaluationResults({
      runId,
      tradingDate: query.date,
      status: query.status,
      reasonCode: query.reasonCode,
      instrumentId: query.instrumentId,
      limit,
      offset,
    });
    return offsetPage(
      result.items.map((row) => ({
        id: row.id,
        tradingDate: row.tradingDate,
        instrumentId: row.instrumentId,
        symbol: row.symbol,
        name: row.name,
        status: row.status,
        reasonCode: row.reasonCode,
        diagnostics: row.diagnostics as Record<string, unknown>,
        signalCount: row.signalCount,
      })),
      result.total,
      limit,
      offset,
    );
  }

  async listRunSignals(strategyId: string, runId: string, query: RunSignalQueryDto) {
    await this.assertRunBelongsToStrategy(strategyId, runId);
    return this.listSignals({
      strategyId,
      runId,
      fromDate: query.from,
      toDate: query.to,
      instrumentId: query.instrumentId,
      signalType: query.signalType,
      limit: query.limit,
      offset: query.offset,
    });
  }

  async listStrategySignals(strategyId: string, query: SignalQueryDto) {
    const strategy = await this.detail(strategyId);
    return this.listSignals({
      strategyId: strategy.id,
      runId: query.runId,
      fromDate: query.from,
      toDate: query.to,
      instrumentId: query.instrumentId,
      signalType: query.signalType,
      limit: query.limit,
      offset: query.offset,
    });
  }

  private async listSignals(input: {
    strategyId: string;
    runId?: string;
    fromDate?: string;
    toDate?: string;
    instrumentId?: string;
    signalType?: string;
    limit?: number;
    offset?: number;
  }) {
    const limit = input.limit ?? PAGINATION_DEFAULT_LIMIT;
    const offset = input.offset ?? 0;
    const result = await listSignals({
      strategyId: input.strategyId,
      runId: input.runId,
      fromDate: input.fromDate,
      toDate: input.toDate,
      instrumentId: input.instrumentId,
      signalType: input.signalType,
      limit,
      offset,
    });
    return offsetPage(
      result.items.map((signal) => ({
        ...signal,
        signalAt: signal.signalAt.toISOString(),
        candleStart: signal.candleStart.toISOString(),
      })),
      result.total,
      limit,
      offset,
    );
  }

  async signalDetail(strategyId: string, signalId: string) {
    const signal = await getSignalForStrategy(strategyId, signalId);
    if (!signal) throw new NotFoundException('Signal not found');
    return {
      ...signal,
      signalAt: signal.signalAt.toISOString(),
      candleStart: signal.candleStart.toISOString(),
      createdAt: signal.createdAt.toISOString(),
      evidence: signal.evidence as Record<string, unknown>,
    };
  }

  async cancelEvaluationRun(
    strategyId: string,
    runId: string,
    actorUserId: string,
    meta: RequestMeta,
  ) {
    const run = await getEvaluationRun(runId);
    if (!run || run.strategyId !== strategyId) {
      throw new NotFoundException('Evaluation run not found');
    }
    if (TERMINAL_RUN_STATUSES.has(run.status)) {
      return this.evaluationRunDetail(strategyId, runId);
    }

    const cancelled = await cancelEvaluationRun(runId);
    if (run.jobRunId) {
      await updateJobRun(run.jobRunId, { status: 'cancelled', finishedAt: new Date() });
      await this.evaluationQueue.remove(run.jobRunId).catch(() => undefined);
    }

    await recordAudit({
      actorUserId,
      accountId: run.accountId,
      action: 'strategy.evaluation_run.cancelled',
      entityType: 'strategy_evaluation_run',
      entityId: runId,
      beforeState: { status: run.status },
      afterState: { status: cancelled?.status ?? 'cancelled' },
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.evaluationRunDetail(strategyId, runId);
  }

  private async assertRunBelongsToStrategy(strategyId: string, runId: string) {
    const run = await getEvaluationRun(runId);
    if (!run || run.strategyId !== strategyId) {
      throw new NotFoundException('Evaluation run not found');
    }
    return run;
  }

  private mapRun(run: {
    id: string;
    strategyVersionId: string;
    version: number;
    codeRef: string;
    configurationVersionId: string;
    riskConfigurationVersionId: string | null;
    fromDate: string;
    toDate: string;
    initialCapital: string;
    status: string;
    note: string | null;
    jobRunId: string | null;
    error: unknown;
    createdAt: Date;
    startedAt: Date | null;
    finishedAt: Date | null;
    entries?: number;
    exits?: number;
    instrumentDays?: number;
  }) {
    return {
      id: run.id,
      strategyVersionId: run.strategyVersionId,
      version: run.version,
      codeRef: run.codeRef,
      configurationVersionId: run.configurationVersionId,
      riskConfigurationVersionId: run.riskConfigurationVersionId,
      fromDate: run.fromDate,
      toDate: run.toDate,
      initialCapital: run.initialCapital,
      status: run.status,
      note: run.note,
      jobRunId: run.jobRunId,
      error: (run.error as Record<string, unknown> | null) ?? null,
      createdAt: run.createdAt.toISOString(),
      startedAt: iso(run.startedAt),
      finishedAt: iso(run.finishedAt),
      entries: run.entries,
      exits: run.exits,
      instrumentDays: run.instrumentDays,
    };
  }
}
