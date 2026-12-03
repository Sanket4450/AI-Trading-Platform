import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { uuidv7 } from 'uuidv7';
import { db } from '../client.js';
import {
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
  name: string;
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
        name: input.name,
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
      name: backtestRuns.name,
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
      riskVersion: riskConfig.version,
      riskPayload: riskConfig.payload,
      riskHash: riskConfig.payloadHash,
      costVersion: costConfig.version,
      costPayload: costConfig.payload,
      costHash: costConfig.payloadHash,
      slippageVersion: slippageConfig.version,
      slippagePayload: slippageConfig.payload,
      slippageHash: slippageConfig.payloadHash,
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
