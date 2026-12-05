import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { uuidv7 } from 'uuidv7';
import { db } from '../client.js';
import {
  accounts,
  backtestEquityCurve,
  backtestMetrics,
  backtestOrderIntents,
  backtestRuns,
  backtestTrades,
  backtestWindows,
  configurationVersions,
  corporateActions,
  instruments,
  jobRuns,
  strategies,
  strategyPromotionReviews,
  strategyVersions,
} from '../schema/index.js';

export const BACKTEST_ACTIVE_STATUSES = ['queued', 'running'] as const;

export interface BacktestWindowCreateInput {
  windowIndex: number;
  windowType: string;
  fromDate: string;
  toDate: string;
  parameters?: Record<string, unknown>;
}

export interface CreateBacktestRunInput {
  strategyVersionId: string;
  configurationVersionId: string;
  riskConfigurationVersionId: string | null;
  costModelConfigurationVersionId: string | null;
  slippageModelConfigurationVersionId: string | null;
  accountId: string | null;
  datasetFrom: string;
  datasetTo: string;
  initialCapital: string;
  costModelVersion: string;
  slippageModelVersion: string;
  mode: 'single' | 'suite';
  suiteVersion: string | null;
  parameterHash: string | null;
  universe: Record<string, unknown>;
  parameters: Record<string, unknown>;
  note: string | null;
  createdBy: string | null;
  windows: BacktestWindowCreateInput[];
}

export interface BacktestTradeInsert {
  id: string;
  instrumentId: string;
  entryAt: Date;
  exitAt: Date;
  direction: 'long' | 'short';
  quantity: string;
  entryPrice: string;
  exitPrice: string;
  grossPnl: string;
  costsTotal: string;
  costs: Record<string, unknown>;
  entrySlippageTicks: string | null;
  exitSlippageTicks: string | null;
  initialStop: string | null;
  target: string | null;
  exitReason: string;
  signalSnapshot: Record<string, unknown>;
}

export interface BacktestOrderIntentInsert {
  id: string;
  instrumentId: string;
  tradeId: string | null;
  intentType: 'entry' | 'stop' | 'target' | 'eod';
  side: 'buy' | 'sell';
  requestedAt: Date;
  candleStart: Date;
  limitPrice: string | null;
  quantity: string;
  status: 'filled' | 'unfilled' | 'cancelled' | 'rejected';
  reasonCode: string;
  resolvedAt: Date | null;
  fillPrice: string | null;
  slippageTicks: string | null;
  spreadTicks: string | null;
  costs: Record<string, unknown>;
  evidence: Record<string, unknown>;
}

export interface BacktestEquityPointInsert {
  curveDate: string;
  equity: string;
  cash: string;
  openPnl: string;
  drawdownPct: string;
  exposure: string | null;
}

export interface BacktestMetricInsert {
  metricKey: string;
  metricValue: string;
  metricUnit: string | null;
  metricGroup: string | null;
}

export interface BacktestPromotionReviewInsert {
  reviewType: string;
  status: 'draft' | 'passed' | 'failed' | 'waived';
  thresholds: Record<string, unknown>;
  results: Record<string, unknown>;
}

export async function createBacktestRunWithJob(input: CreateBacktestRunInput) {
  return db.transaction(async (tx) => {
    const jobRunId = uuidv7();
    const backtestRunId = uuidv7();

    const [jobRun] = await tx
      .insert(jobRuns)
      .values({
        id: jobRunId,
        jobName: 'backtest-execution',
        status: 'queued',
        payload: { backtestRunId },
        attempt: 0,
        maxAttempts: 1,
      })
      .returning();

    const [run] = await tx
      .insert(backtestRuns)
      .values({
        id: backtestRunId,
        strategyVersionId: input.strategyVersionId,
        configurationVersionId: input.configurationVersionId,
        riskConfigurationVersionId: input.riskConfigurationVersionId,
        costModelConfigurationVersionId: input.costModelConfigurationVersionId,
        slippageModelConfigurationVersionId: input.slippageModelConfigurationVersionId,
        accountId: input.accountId,
        datasetFrom: input.datasetFrom,
        datasetTo: input.datasetTo,
        initialCapital: input.initialCapital,
        costModelVersion: input.costModelVersion,
        slippageModelVersion: input.slippageModelVersion,
        status: 'queued',
        mode: input.mode,
        suiteVersion: input.suiteVersion,
        parameterHash: input.parameterHash,
        universe: input.universe,
        parameters: input.parameters,
        createdBy: input.createdBy,
      })
      .returning();

    if (input.windows.length > 0) {
      await tx.insert(backtestWindows).values(
        input.windows.map((window) => ({
          id: uuidv7(),
          backtestRunId,
          windowIndex: window.windowIndex,
          windowType: window.windowType,
          fromDate: window.fromDate,
          toDate: window.toDate,
          status: 'queued',
          parameters: window.parameters ?? {},
        })),
      );
    }

    return { run, jobRun };
  });
}

export async function deleteBacktestRunAndJob(backtestRunId: string, jobRunId: string) {
  await db.transaction(async (tx) => {
    await tx.delete(backtestRuns).where(eq(backtestRuns.id, backtestRunId));
    await tx.delete(jobRuns).where(eq(jobRuns.id, jobRunId));
  });
}

export async function getBacktestRun(id: string) {
  const parameterConfig = alias(configurationVersions, 'parameter_config');
  const riskConfig = alias(configurationVersions, 'risk_config');
  const costConfig = alias(configurationVersions, 'cost_config');
  const slippageConfig = alias(configurationVersions, 'slippage_config');

  const rows = await db
    .select({
      id: backtestRuns.id,
      strategyVersionId: backtestRuns.strategyVersionId,
      configurationVersionId: backtestRuns.configurationVersionId,
      riskConfigurationVersionId: backtestRuns.riskConfigurationVersionId,
      costModelConfigurationVersionId: backtestRuns.costModelConfigurationVersionId,
      slippageModelConfigurationVersionId: backtestRuns.slippageModelConfigurationVersionId,
      accountId: backtestRuns.accountId,
      datasetFrom: backtestRuns.datasetFrom,
      datasetTo: backtestRuns.datasetTo,
      initialCapital: backtestRuns.initialCapital,
      costModelVersion: backtestRuns.costModelVersion,
      slippageModelVersion: backtestRuns.slippageModelVersion,
      status: backtestRuns.status,
      mode: backtestRuns.mode,
      suiteVersion: backtestRuns.suiteVersion,
      parameterHash: backtestRuns.parameterHash,
      universe: backtestRuns.universe,
      parameters: backtestRuns.parameters,
      error: backtestRuns.error,
      createdAt: backtestRuns.createdAt,
      startedAt: backtestRuns.startedAt,
      finishedAt: backtestRuns.finishedAt,
      createdBy: backtestRuns.createdBy,
      strategyId: strategies.id,
      strategyCode: strategies.code,
      strategyName: strategies.name,
      version: strategyVersions.version,
      codeRef: strategyVersions.codeRef,
      parameterSchema: strategyVersions.parameterSchema,
      versionStatus: strategyVersions.status,
      parameterPayload: parameterConfig.payload,
      parameterConfigVersion: parameterConfig.version,
      parameterConfigHash: parameterConfig.payloadHash,
      parameterConfigScopeKey: parameterConfig.scopeKey,
      parameterConfigType: parameterConfig.configType,
      riskVersion: riskConfig.version,
      riskPayload: riskConfig.payload,
      riskHash: riskConfig.payloadHash,
      riskScopeKey: riskConfig.scopeKey,
      riskConfigType: riskConfig.configType,
      costVersion: costConfig.version,
      costPayload: costConfig.payload,
      costHash: costConfig.payloadHash,
      costScopeKey: costConfig.scopeKey,
      costConfigType: costConfig.configType,
      slippageVersion: slippageConfig.version,
      slippagePayload: slippageConfig.payload,
      slippageHash: slippageConfig.payloadHash,
      slippageScopeKey: slippageConfig.scopeKey,
      slippageConfigType: slippageConfig.configType,
      jobRunId: sql<string | null>`(
        select j.id from job_runs j
        where j.payload->>'backtestRunId' = ${backtestRuns.id}::text
        order by j.created_at desc
        limit 1
      )`,
    })
    .from(backtestRuns)
    .innerJoin(strategyVersions, eq(strategyVersions.id, backtestRuns.strategyVersionId))
    .innerJoin(strategies, eq(strategies.id, strategyVersions.strategyId))
    .innerJoin(parameterConfig, eq(parameterConfig.id, backtestRuns.configurationVersionId))
    .leftJoin(riskConfig, eq(riskConfig.id, backtestRuns.riskConfigurationVersionId))
    .leftJoin(costConfig, eq(costConfig.id, backtestRuns.costModelConfigurationVersionId))
    .leftJoin(
      slippageConfig,
      eq(slippageConfig.id, backtestRuns.slippageModelConfigurationVersionId),
    )
    .where(eq(backtestRuns.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function getBacktestWindowRows(backtestRunId: string) {
  return db
    .select()
    .from(backtestWindows)
    .where(eq(backtestWindows.backtestRunId, backtestRunId))
    .orderBy(asc(backtestWindows.windowIndex));
}

export async function updateBacktestRun(
  id: string,
  values: {
    status?: string;
    startedAt?: Date | null;
    finishedAt?: Date | null;
    error?: unknown;
    parameters?: Record<string, unknown>;
  },
) {
  const [updated] = await db
    .update(backtestRuns)
    .set(values)
    .where(eq(backtestRuns.id, id))
    .returning();
  return updated ?? null;
}

export async function updateBacktestWindow(
  id: string,
  values: {
    status?: string;
    startedAt?: Date | null;
    finishedAt?: Date | null;
    error?: unknown;
    summary?: unknown;
    parameters?: Record<string, unknown>;
  },
) {
  const [updated] = await db
    .update(backtestWindows)
    .set(values)
    .where(eq(backtestWindows.id, id))
    .returning();
  return updated ?? null;
}

/** Removes every artifact a retried `prepare` must recreate. */
export async function deleteBacktestRunArtifacts(backtestRunId: string) {
  await db.transaction(async (tx) => {
    await tx
      .delete(backtestOrderIntents)
      .where(eq(backtestOrderIntents.backtestRunId, backtestRunId));
    await tx.delete(backtestTrades).where(eq(backtestTrades.backtestRunId, backtestRunId));
    await tx
      .delete(backtestEquityCurve)
      .where(eq(backtestEquityCurve.backtestRunId, backtestRunId));
    await tx.delete(backtestMetrics).where(eq(backtestMetrics.backtestRunId, backtestRunId));
    await tx
      .delete(strategyPromotionReviews)
      .where(eq(strategyPromotionReviews.backtestRunId, backtestRunId));
    await tx.delete(backtestWindows).where(eq(backtestWindows.backtestRunId, backtestRunId));
  });
}

export async function createBacktestWindows(
  backtestRunId: string,
  windows: readonly BacktestWindowCreateInput[],
) {
  if (windows.length === 0) return [];
  return db
    .insert(backtestWindows)
    .values(
      windows.map((window) => ({
        id: uuidv7(),
        backtestRunId,
        windowIndex: window.windowIndex,
        windowType: window.windowType,
        fromDate: window.fromDate,
        toDate: window.toDate,
        status: 'queued',
        parameters: window.parameters ?? {},
      })),
    )
    .returning();
}

export async function insertBacktestDayArtifacts(input: {
  backtestRunId: string;
  windowId: string;
  trades: readonly BacktestTradeInsert[];
  intents: readonly BacktestOrderIntentInsert[];
  equity: BacktestEquityPointInsert | null;
}) {
  await db.transaction(async (tx) => {
    if (input.trades.length > 0) {
      await tx.insert(backtestTrades).values(
        input.trades.map((trade) => ({
          id: trade.id,
          backtestRunId: input.backtestRunId,
          windowId: input.windowId,
          instrumentId: trade.instrumentId,
          entryAt: trade.entryAt,
          exitAt: trade.exitAt,
          direction: trade.direction,
          quantity: trade.quantity,
          entryPrice: trade.entryPrice,
          exitPrice: trade.exitPrice,
          grossPnl: trade.grossPnl,
          costsTotal: trade.costsTotal,
          costs: trade.costs,
          entrySlippageTicks: trade.entrySlippageTicks,
          exitSlippageTicks: trade.exitSlippageTicks,
          initialStop: trade.initialStop,
          target: trade.target,
          exitReason: trade.exitReason,
          signalSnapshot: trade.signalSnapshot,
        })),
      );
    }
    if (input.intents.length > 0) {
      await tx.insert(backtestOrderIntents).values(
        input.intents.map((intent) => ({
          id: intent.id,
          backtestRunId: input.backtestRunId,
          windowId: input.windowId,
          instrumentId: intent.instrumentId,
          tradeId: intent.tradeId,
          intentType: intent.intentType,
          side: intent.side,
          requestedAt: intent.requestedAt,
          candleStart: intent.candleStart,
          limitPrice: intent.limitPrice,
          quantity: intent.quantity,
          status: intent.status,
          reasonCode: intent.reasonCode,
          resolvedAt: intent.resolvedAt,
          fillPrice: intent.fillPrice,
          slippageTicks: intent.slippageTicks,
          spreadTicks: intent.spreadTicks,
          costs: intent.costs,
          evidence: intent.evidence,
        })),
      );
    }
    if (input.equity) {
      await tx.insert(backtestEquityCurve).values({
        backtestRunId: input.backtestRunId,
        windowId: input.windowId,
        curveDate: input.equity.curveDate,
        equity: input.equity.equity,
        cash: input.equity.cash,
        openPnl: input.equity.openPnl,
        drawdownPct: input.equity.drawdownPct,
        exposure: input.equity.exposure,
      });
    }
  });
}

export async function insertBacktestMetrics(
  backtestRunId: string,
  windowId: string | null,
  rows: readonly BacktestMetricInsert[],
) {
  if (rows.length === 0) return;
  await db.insert(backtestMetrics).values(
    rows.map((row) => ({
      id: uuidv7(),
      backtestRunId,
      windowId,
      metricKey: row.metricKey,
      metricValue: row.metricValue,
      metricUnit: row.metricUnit,
      metricGroup: row.metricGroup,
    })),
  );
}

export async function insertPromotionReviews(
  strategyVersionId: string,
  backtestRunId: string,
  reviews: readonly BacktestPromotionReviewInsert[],
) {
  if (reviews.length === 0) return;
  await db.insert(strategyPromotionReviews).values(
    reviews.map((review) => ({
      id: uuidv7(),
      strategyVersionId,
      backtestRunId,
      reviewType: review.reviewType,
      status: review.status,
      thresholds: review.thresholds,
      results: review.results,
    })),
  );
}

export async function getPriorHoldoutRuns(input: {
  strategyVersionId: string;
  parameterHash: string | null;
  excludeBacktestRunId: string;
}) {
  return db
    .selectDistinct({
      runId: backtestRuns.id,
      finishedAt: backtestRuns.finishedAt,
    })
    .from(backtestRuns)
    .innerJoin(backtestWindows, eq(backtestWindows.backtestRunId, backtestRuns.id))
    .where(
      and(
        eq(backtestRuns.strategyVersionId, input.strategyVersionId),
        input.parameterHash === null
          ? isNull(backtestRuns.parameterHash)
          : eq(backtestRuns.parameterHash, input.parameterHash),
        eq(backtestRuns.status, 'completed'),
        eq(backtestWindows.windowType, 'holdout'),
        eq(backtestWindows.status, 'completed'),
        sql`${backtestRuns.id} <> ${input.excludeBacktestRunId}`,
      ),
    )
    .orderBy(asc(backtestRuns.finishedAt));
}

export async function getCorporateActionRecordsInRange(
  instrumentIds: readonly string[],
  from: string,
  to: string,
) {
  if (instrumentIds.length === 0) return [];
  return db
    .select({
      instrumentId: corporateActions.instrumentId,
      symbol: instruments.tradingSymbol,
      actionType: corporateActions.actionType,
      status: corporateActions.status,
      exDate: corporateActions.exDate,
      priceAdjustmentFactor: corporateActions.priceAdjustmentFactor,
      volumeAdjustmentFactor: corporateActions.volumeAdjustmentFactor,
    })
    .from(corporateActions)
    .innerJoin(instruments, eq(instruments.id, corporateActions.instrumentId))
    .where(
      and(
        inArray(corporateActions.instrumentId, [...instrumentIds]),
        sql`${corporateActions.exDate} between ${from} and ${to}`,
      ),
    )
    .orderBy(asc(corporateActions.instrumentId), asc(corporateActions.exDate));
}

/** The run row does not own the job id; the worker and cancel route read it from the payload. */
export async function getBacktestJobRun(backtestRunId: string) {
  const rows = await db
    .select({ id: jobRuns.id, status: jobRuns.status })
    .from(jobRuns)
    .where(sql`${jobRuns.payload}->>'backtestRunId' = ${backtestRunId}`)
    .orderBy(sql`${jobRuns.createdAt} desc`)
    .limit(1);
  return rows[0] ?? null;
}

/** Cancels the research run linked to a backtest job when the operator uses the generic route. */
export async function cancelBacktestRunByJobRunId(jobRunId: string) {
  const [job] = await db
    .select({ backtestRunId: sql<string | null>`${jobRuns.payload}->>'backtestRunId'` })
    .from(jobRuns)
    .where(eq(jobRuns.id, jobRunId))
    .limit(1);
  const backtestRunId = job?.backtestRunId;
  if (!backtestRunId) return null;

  const [row] = await db
    .update(backtestRuns)
    .set({ status: 'cancelled', finishedAt: new Date() })
    .where(
      and(
        eq(backtestRuns.id, backtestRunId),
        inArray(backtestRuns.status, [...BACKTEST_ACTIVE_STATUSES]),
      ),
    )
    .returning();
  return row ?? null;
}

export interface BacktestRunFilters {
  statuses?: readonly string[];
  strategyVersionId?: string;
  fromDate?: string;
  toDate?: string;
}

function backtestRunConditions(filters: BacktestRunFilters) {
  const conditions = [];
  if (filters.statuses && filters.statuses.length > 0) {
    conditions.push(inArray(backtestRuns.status, [...filters.statuses]));
  }
  if (filters.strategyVersionId) {
    conditions.push(eq(backtestRuns.strategyVersionId, filters.strategyVersionId));
  }
  if (filters.fromDate) {
    conditions.push(gte(backtestRuns.datasetFrom, filters.fromDate));
  }
  if (filters.toDate) {
    conditions.push(lte(backtestRuns.datasetTo, filters.toDate));
  }
  return conditions.length > 0 ? and(...conditions) : undefined;
}

/** Active accounts for R4 runs; the R3 helper intentionally stays offline/research only. */
export async function listActiveBacktestAccounts() {
  return db
    .select({ id: accounts.id, code: accounts.code, mode: accounts.mode })
    .from(accounts)
    .where(
      and(
        eq(accounts.isActive, true),
        inArray(accounts.mode, ['offline', 'research', 'backtesting']),
      ),
    );
}

export async function findActiveBacktestRun(strategyVersionId: string) {
  const rows = await db
    .select()
    .from(backtestRuns)
    .where(
      and(
        eq(backtestRuns.strategyVersionId, strategyVersionId),
        inArray(backtestRuns.status, [...BACKTEST_ACTIVE_STATUSES]),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function listBacktestRuns(
  filters: BacktestRunFilters & { limit: number; offset: number },
) {
  const where = backtestRunConditions(filters);
  const windowsTotal = sql<number>`(
    select count(*)::int from backtest_windows w
    where w.backtest_run_id = ${backtestRuns.id}
  )`;
  const windowsCompleted = sql<number>`(
    select count(*)::int from backtest_windows w
    where w.backtest_run_id = ${backtestRuns.id} and w.status = 'completed'
  )`;
  const jobRunId = sql<string | null>`(
    select j.id from job_runs j
    where j.payload->>'backtestRunId' = ${backtestRuns.id}::text
    order by j.created_at desc
    limit 1
  )`;

  const [items, totalRows] = await Promise.all([
    db
      .select({
        id: backtestRuns.id,
        strategyId: strategies.id,
        strategyVersionId: backtestRuns.strategyVersionId,
        version: strategyVersions.version,
        codeRef: strategyVersions.codeRef,
        configurationVersionId: backtestRuns.configurationVersionId,
        riskConfigurationVersionId: backtestRuns.riskConfigurationVersionId,
        costModelConfigurationVersionId: backtestRuns.costModelConfigurationVersionId,
        slippageModelConfigurationVersionId: backtestRuns.slippageModelConfigurationVersionId,
        accountId: backtestRuns.accountId,
        datasetFrom: backtestRuns.datasetFrom,
        datasetTo: backtestRuns.datasetTo,
        initialCapital: backtestRuns.initialCapital,
        costModelVersion: backtestRuns.costModelVersion,
        slippageModelVersion: backtestRuns.slippageModelVersion,
        mode: backtestRuns.mode,
        suiteVersion: backtestRuns.suiteVersion,
        status: backtestRuns.status,
        parameterHash: backtestRuns.parameterHash,
        universe: backtestRuns.universe,
        parameters: backtestRuns.parameters,
        error: backtestRuns.error,
        createdAt: backtestRuns.createdAt,
        startedAt: backtestRuns.startedAt,
        finishedAt: backtestRuns.finishedAt,
        jobRunId,
        windowsTotal,
        windowsCompleted,
      })
      .from(backtestRuns)
      .innerJoin(strategyVersions, eq(strategyVersions.id, backtestRuns.strategyVersionId))
      .innerJoin(strategies, eq(strategies.id, strategyVersions.strategyId))
      .where(where)
      .orderBy(desc(backtestRuns.createdAt), desc(backtestRuns.id))
      .limit(filters.limit)
      .offset(filters.offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(backtestRuns)
      .innerJoin(strategyVersions, eq(strategyVersions.id, backtestRuns.strategyVersionId))
      .innerJoin(strategies, eq(strategies.id, strategyVersions.strategyId))
      .where(where),
  ]);

  return { items, total: totalRows[0]?.total ?? 0 };
}

export async function getBacktestRunSummary(filters: BacktestRunFilters = {}) {
  const where = backtestRunConditions(filters);
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      queued: sql<number>`count(*) filter (where ${backtestRuns.status} = 'queued')::int`,
      running: sql<number>`count(*) filter (where ${backtestRuns.status} = 'running')::int`,
      completed: sql<number>`count(*) filter (where ${backtestRuns.status} = 'completed')::int`,
      failed: sql<number>`count(*) filter (where ${backtestRuns.status} = 'failed')::int`,
      cancelled: sql<number>`count(*) filter (where ${backtestRuns.status} = 'cancelled')::int`,
      completed24h: sql<number>`count(*) filter (where ${backtestRuns.status} = 'completed' and ${backtestRuns.createdAt} >= now() - interval '24 hours')::int`,
      failed24h: sql<number>`count(*) filter (where ${backtestRuns.status} = 'failed' and ${backtestRuns.createdAt} >= now() - interval '24 hours')::int`,
      cancelled24h: sql<number>`count(*) filter (where ${backtestRuns.status} = 'cancelled' and ${backtestRuns.createdAt} >= now() - interval '24 hours')::int`,
      single: sql<number>`count(*) filter (where ${backtestRuns.mode} = 'single')::int`,
      suite: sql<number>`count(*) filter (where ${backtestRuns.mode} = 'suite')::int`,
    })
    .from(backtestRuns)
    .innerJoin(strategyVersions, eq(strategyVersions.id, backtestRuns.strategyVersionId))
    .innerJoin(strategies, eq(strategies.id, strategyVersions.strategyId))
    .where(where);

  return (
    row ?? {
      total: 0,
      queued: 0,
      running: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
      completed24h: 0,
      failed24h: 0,
      cancelled24h: 0,
      single: 0,
      suite: 0,
    }
  );
}

/** Window rows plus the window-level metrics keyed map the detail tabs render. */
export async function getBacktestWindowRowsWithMetrics(backtestRunId: string) {
  const [windows, metrics] = await Promise.all([
    getBacktestWindowRows(backtestRunId),
    db
      .select({
        windowId: backtestMetrics.windowId,
        metricKey: backtestMetrics.metricKey,
        metricValue: backtestMetrics.metricValue,
        metricUnit: backtestMetrics.metricUnit,
        metricGroup: backtestMetrics.metricGroup,
      })
      .from(backtestMetrics)
      .where(
        and(eq(backtestMetrics.backtestRunId, backtestRunId), isNotNull(backtestMetrics.windowId)),
      )
      .orderBy(asc(backtestMetrics.metricGroup), asc(backtestMetrics.metricKey)),
  ]);

  const byWindow = new Map<string, typeof metrics>();
  for (const metric of metrics) {
    if (!metric.windowId) continue;
    const list = byWindow.get(metric.windowId) ?? [];
    list.push(metric);
    byWindow.set(metric.windowId, list);
  }

  return windows.map((window) => ({
    ...window,
    metrics: byWindow.get(window.id) ?? [],
  }));
}

export interface BacktestTradeFilters {
  backtestRunId: string;
  windowId?: string;
  instrumentId?: string;
  limit: number;
  offset: number;
}

export async function listBacktestTrades(filters: BacktestTradeFilters) {
  const conditions = [eq(backtestTrades.backtestRunId, filters.backtestRunId)];
  if (filters.windowId) conditions.push(eq(backtestTrades.windowId, filters.windowId));
  if (filters.instrumentId) {
    conditions.push(eq(backtestTrades.instrumentId, filters.instrumentId));
  }
  const where = and(...conditions);

  const [items, totalRows] = await Promise.all([
    db
      .select({
        id: backtestTrades.id,
        backtestRunId: backtestTrades.backtestRunId,
        windowId: backtestTrades.windowId,
        windowType: backtestWindows.windowType,
        instrumentId: backtestTrades.instrumentId,
        symbol: instruments.tradingSymbol,
        direction: backtestTrades.direction,
        entryAt: backtestTrades.entryAt,
        exitAt: backtestTrades.exitAt,
        quantity: backtestTrades.quantity,
        entryPrice: backtestTrades.entryPrice,
        exitPrice: backtestTrades.exitPrice,
        grossPnl: backtestTrades.grossPnl,
        costsTotal: backtestTrades.costsTotal,
        costs: backtestTrades.costs,
        entrySlippageTicks: backtestTrades.entrySlippageTicks,
        exitSlippageTicks: backtestTrades.exitSlippageTicks,
        initialStop: backtestTrades.initialStop,
        target: backtestTrades.target,
        exitReason: backtestTrades.exitReason,
      })
      .from(backtestTrades)
      .innerJoin(backtestWindows, eq(backtestWindows.id, backtestTrades.windowId))
      .innerJoin(instruments, eq(instruments.id, backtestTrades.instrumentId))
      .where(where)
      .orderBy(desc(backtestTrades.entryAt), asc(backtestTrades.id))
      .limit(filters.limit)
      .offset(filters.offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(backtestTrades)
      .where(where),
  ]);

  return { items, total: totalRows[0]?.total ?? 0 };
}

export interface BacktestIntentFilters {
  backtestRunId: string;
  windowId?: string;
  status?: string;
  intentType?: string;
  limit: number;
  offset: number;
}

export async function listBacktestOrderIntents(filters: BacktestIntentFilters) {
  const conditions = [eq(backtestOrderIntents.backtestRunId, filters.backtestRunId)];
  if (filters.windowId) conditions.push(eq(backtestOrderIntents.windowId, filters.windowId));
  if (filters.status) conditions.push(eq(backtestOrderIntents.status, filters.status));
  if (filters.intentType) {
    conditions.push(eq(backtestOrderIntents.intentType, filters.intentType));
  }
  const where = and(...conditions);

  const [items, totalRows] = await Promise.all([
    db
      .select({
        id: backtestOrderIntents.id,
        backtestRunId: backtestOrderIntents.backtestRunId,
        windowId: backtestOrderIntents.windowId,
        windowType: backtestWindows.windowType,
        instrumentId: backtestOrderIntents.instrumentId,
        symbol: instruments.tradingSymbol,
        tradeId: backtestOrderIntents.tradeId,
        intentType: backtestOrderIntents.intentType,
        side: backtestOrderIntents.side,
        requestedAt: backtestOrderIntents.requestedAt,
        candleStart: backtestOrderIntents.candleStart,
        limitPrice: backtestOrderIntents.limitPrice,
        quantity: backtestOrderIntents.quantity,
        status: backtestOrderIntents.status,
        reasonCode: backtestOrderIntents.reasonCode,
        resolvedAt: backtestOrderIntents.resolvedAt,
        fillPrice: backtestOrderIntents.fillPrice,
        slippageTicks: backtestOrderIntents.slippageTicks,
        spreadTicks: backtestOrderIntents.spreadTicks,
      })
      .from(backtestOrderIntents)
      .innerJoin(backtestWindows, eq(backtestWindows.id, backtestOrderIntents.windowId))
      .innerJoin(instruments, eq(instruments.id, backtestOrderIntents.instrumentId))
      .where(where)
      .orderBy(desc(backtestOrderIntents.requestedAt), asc(backtestOrderIntents.id))
      .limit(filters.limit)
      .offset(filters.offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(backtestOrderIntents)
      .where(where),
  ]);

  return { items, total: totalRows[0]?.total ?? 0 };
}

export async function listBacktestEquityPoints(backtestRunId: string, windowId?: string) {
  const conditions = [eq(backtestEquityCurve.backtestRunId, backtestRunId)];
  if (windowId) conditions.push(eq(backtestEquityCurve.windowId, windowId));

  return db
    .select({
      windowId: backtestEquityCurve.windowId,
      curveDate: backtestEquityCurve.curveDate,
      equity: backtestEquityCurve.equity,
      cash: backtestEquityCurve.cash,
      openPnl: backtestEquityCurve.openPnl,
      drawdownPct: backtestEquityCurve.drawdownPct,
      exposure: backtestEquityCurve.exposure,
    })
    .from(backtestEquityCurve)
    .where(and(...conditions))
    .orderBy(asc(backtestEquityCurve.windowId), asc(backtestEquityCurve.curveDate));
}

/** Run-level metrics use a null window; a window id returns that window's rows. */
export async function listBacktestMetrics(backtestRunId: string, windowId: string | null) {
  return db
    .select({
      windowId: backtestMetrics.windowId,
      metricKey: backtestMetrics.metricKey,
      metricValue: backtestMetrics.metricValue,
      metricUnit: backtestMetrics.metricUnit,
      metricGroup: backtestMetrics.metricGroup,
    })
    .from(backtestMetrics)
    .where(
      and(
        eq(backtestMetrics.backtestRunId, backtestRunId),
        windowId === null
          ? isNull(backtestMetrics.windowId)
          : eq(backtestMetrics.windowId, windowId),
      ),
    )
    .orderBy(asc(backtestMetrics.metricGroup), asc(backtestMetrics.metricKey));
}

export async function listBacktestPromotionReviews(backtestRunId: string) {
  return db
    .select()
    .from(strategyPromotionReviews)
    .where(eq(strategyPromotionReviews.backtestRunId, backtestRunId))
    .orderBy(asc(strategyPromotionReviews.createdAt));
}

export async function getBacktestPromotionReview(backtestRunId: string, reviewId: string) {
  const [row] = await db
    .select()
    .from(strategyPromotionReviews)
    .where(
      and(
        eq(strategyPromotionReviews.id, reviewId),
        eq(strategyPromotionReviews.backtestRunId, backtestRunId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function updateBacktestPromotionReview(
  reviewId: string,
  values: {
    status: string;
    notes: string | null;
    results: Record<string, unknown>;
    reviewedBy: string;
    reviewedAt: Date;
  },
) {
  const [row] = await db
    .update(strategyPromotionReviews)
    .set(values)
    .where(eq(strategyPromotionReviews.id, reviewId))
    .returning();
  return row ?? null;
}

export async function cancelBacktestRun(id: string) {
  const [row] = await db
    .update(backtestRuns)
    .set({ status: 'cancelled', finishedAt: new Date() })
    .where(
      and(eq(backtestRuns.id, id), inArray(backtestRuns.status, [...BACKTEST_ACTIVE_STATUSES])),
    )
    .returning();
  return row ?? null;
}
