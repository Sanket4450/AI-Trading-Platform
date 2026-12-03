import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type {
  Bar,
  OrbParameters,
  RiskParameters,
  StrategyInstrument,
} from '@ai-trading/domain';
import { resolveOrbParameters } from '@ai-trading/domain';
import {
  costModelConfigurationSchema,
  riskConfigurationSchema,
  slippageModelConfigurationSchema,
  validateJsonSchema,
} from '@ai-trading/configuration';
import { createSimulatedExecutionPort } from '@ai-trading/backtesting';
import {
  BACKTEST_MAX_INSTRUMENTS,
  PROMOTION_REVIEW_TYPES,
  PROMOTION_THRESHOLDS,
  adjustBarForCorporateActions,
  adjustVolumeSampleForCorporateActions,
  assessCorporateActions,
  backtestMetricRows,
  buildEquityCurve,
  computeBacktestMetrics,
  computeCostLeg,
  computeCostSet,
  computeRunSummaryMetrics,
  evaluatePromotionReview,
  planSuiteWindows,
  poolRunSummaryWindows,
  roundCurrency,
  type BacktestEquityPoint,
  type BacktestInstrumentExclusion,
  type BacktestMetricValues,
  type BacktestMetricsTrade,
  type BacktestWindowError,
  type BacktestWindowStatus,
  type BacktestWindowSummary,
  type BacktestWindowType,
  type CorporateActionAdjustment,
  type CostModelPayload,
  type SlippageModelPayload,
} from '@ai-trading/contracts/backtesting';
import type {
  OrbEntryExecution,
  OrbSessionResult,
} from '@ai-trading/contracts/strategies';
import {
  getBacktestJobRun,
  getBacktestRun,
  getBacktestWindowRows,
  getCorporateActionRecordsInRange,
  getInstrumentsByIds,
  getPriorHoldoutRuns,
  getPriorTradingDaysBefore,
  getTradingDaysInRange,
  createBacktestWindows,
  deleteBacktestRunArtifacts,
  insertBacktestDayArtifacts,
  insertBacktestMetrics,
  insertPromotionReviews,
  updateBacktestRun,
  updateBacktestWindow,
  type BacktestOrderIntentInsert as DatabaseIntentInsert,
  type BacktestTradeInsert,
} from '@ai-trading/database';
import {
  runOrbSession,
  resolveStrategyRuntime,
  validateStrategyParameters,
} from '@ai-trading/strategies';
import { JobTrackingService } from '../../observability/job-tracking.service.js';
import { StrategySessionDataService } from '../strategy-session-data/strategy-session-data.service.js';

type BacktestRunContext = NonNullable<
  Awaited<ReturnType<typeof getBacktestRun>>
>;
type BacktestWindowRow = Awaited<
  ReturnType<typeof getBacktestWindowRows>
>[number];

interface PlannedWindow {
  windowIndex: number;
  windowType: BacktestWindowType;
  fromDate: string;
  toDate: string;
  slippageMultiplier: number;
  adjustments: readonly CorporateActionAdjustment[];
  exclusions: readonly BacktestInstrumentExclusion[];
  excludedIds: ReadonlySet<string>;
}

interface WindowState {
  row: BacktestWindowRow;
  planned: PlannedWindow;
  tradingDays: string[];
  status: BacktestWindowStatus;
  equity: number;
  peakEquity: number;
  maxDrawdownPct: number;
  maxDrawdownAmount: number;
  longestDrawdownDays: number;
  drawdownRun: number;
  points: BacktestEquityPoint[];
  trades: BacktestMetricsTrade[];
  metrics: BacktestMetricValues;
  entryAttempts: number;
  entryFills: number;
  entryUnfilled: number;
  tradingDayCount: number;
  evaluatedDays: number;
  skippedDays: number;
  skipsByReason: Record<string, number>;
  error: BacktestWindowError | null;
  port: ReturnType<typeof createSimulatedExecutionPort>;
}

interface PreparedBacktest {
  run: BacktestRunContext;
  parameters: OrbParameters;
  risk: RiskParameters;
  costModel: CostModelPayload;
  slippageModel: SlippageModelPayload;
  instruments: StrategyInstrument[];
  indexInstrument: StrategyInstrument;
  windows: WindowState[];
  days: {
    tradingDate: string;
    isTradingDay: boolean;
    sessionOpen: Date | null;
    sessionClose: Date | null;
  }[];
  priorDays: { tradingDate: string }[];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asJsonSchema(value: unknown): Record<string, unknown> {
  return asRecord(value);
}

function toNumber(value: string | number): number {
  return typeof value === 'number' ? value : Number(value);
}

function toDateText(value: Date): string {
  return value.toISOString();
}

function windowType(value: string): BacktestWindowType {
  return value as BacktestWindowType;
}

function priceText(value: number | null): string | null {
  return value === null ? null : value.toFixed(4);
}

function quantityText(value: number): string {
  return value.toFixed(4);
}

function moneyText(value: number): string {
  return value.toFixed(2);
}

function settleWindowPoint(
  state: WindowState,
  date: string,
  dayNetPnl: number,
  exposure: number,
): BacktestEquityPoint {
  state.equity = roundCurrency(state.equity + dayNetPnl);
  if (state.equity > state.peakEquity) state.peakEquity = state.equity;
  const drawdownAmount = roundCurrency(state.peakEquity - state.equity);
  const drawdownPct =
    state.peakEquity > 0
      ? Number(
          ((state.peakEquity - state.equity) / state.peakEquity).toFixed(10),
        )
      : 0;
  if (drawdownAmount > 0) {
    state.drawdownRun += 1;
    state.longestDrawdownDays = Math.max(
      state.longestDrawdownDays,
      state.drawdownRun,
    );
  } else {
    state.drawdownRun = 0;
  }
  state.maxDrawdownPct = Math.max(state.maxDrawdownPct, drawdownPct);
  state.maxDrawdownAmount = Math.max(state.maxDrawdownAmount, drawdownAmount);
  const point: BacktestEquityPoint = {
    windowId: state.row.id,
    curveDate: date,
    equity: state.equity,
    cash: state.equity,
    openPnl: 0,
    drawdownPct,
    exposure: roundCurrency(exposure),
  };
  state.points.push(point);
  return point;
}

/**
 * R4 worker pipeline: prepare the run, advance every window day by day through the shared
 * session book, and finalise metrics and promotion reviews. It never places an order.
 */
@Injectable()
export class BacktestExecutionService {
  private readonly logger = new Logger(BacktestExecutionService.name);

  constructor(
    private readonly tracking: JobTrackingService,
    private readonly sessionData: StrategySessionDataService = new StrategySessionDataService(),
  ) {}

  async run(jobName: string, payload: Record<string, unknown>) {
    if (jobName !== 'backtest-execution') {
      throw new Error(`Unknown backtest-execution job: ${jobName}`);
    }
    return this.runBacktest(
      String(payload.jobRunId),
      String(payload.backtestRunId),
    );
  }

  private async runBacktest(jobRunId: string, backtestRunId: string) {
    let currentDay: string | null = null;
    let currentWindowId: string | null = null;
    let currentStage: 'prepare' | 'windows' | 'finalize' = 'prepare';

    try {
      this.tracking.enterStage(jobRunId, 'prepare');
      const prepared = await this.prepare(jobRunId, backtestRunId);
      this.tracking.completeStage(jobRunId, 'prepare', 'completed', {
        mode: prepared.run.mode,
        windows: prepared.windows.length,
        instruments: prepared.instruments.length,
        fromDate: prepared.run.datasetFrom,
        toDate: prepared.run.datasetTo,
      });

      currentStage = 'windows';
      this.tracking.enterStage(jobRunId, 'windows');
      currentDay = null;
      currentWindowId = null;
      const replay = await this.replay(prepared, jobRunId, (day, windowId) => {
        currentDay = day;
        currentWindowId = windowId;
      });

      if (replay.cancelled) {
        this.tracking.completeStage(
          jobRunId,
          'windows',
          'completed',
          replay.summary,
        );
        await updateBacktestRun(backtestRunId, {
          status: 'cancelled',
          finishedAt: new Date(),
          error: null,
        });
        return { cancelled: true, ...replay.summary };
      }

      if (replay.failedWindows > 0) {
        throw Object.assign(
          new Error(`${replay.failedWindows} backtest window(s) failed`),
          {
            windowId: replay.failedWindowId ?? currentWindowId,
            day: replay.failedDay ?? currentDay,
          },
        );
      }

      this.tracking.completeStage(
        jobRunId,
        'windows',
        'completed',
        replay.summary,
      );
      currentStage = 'finalize';
      this.tracking.enterStage(jobRunId, 'finalize');
      const summary = await this.finalize(prepared);
      this.tracking.completeStage(jobRunId, 'finalize', 'completed', summary);
      return summary;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const windowId =
        (error as { windowId?: string } | null)?.windowId ?? currentWindowId;
      const day = (error as { day?: string } | null)?.day ?? currentDay;
      this.logger.error(`Backtest ${backtestRunId} failed: ${message}`);
      await updateBacktestRun(backtestRunId, {
        status: 'failed',
        finishedAt: new Date(),
        error: {
          code: 'backtest_failed',
          message,
          ...(windowId ? { windowId } : {}),
          ...(day ? { day } : {}),
        },
      }).catch(() => undefined);
      try {
        this.tracking.completeStage(jobRunId, currentStage, 'failed', {
          error: message,
        });
      } catch {
        // The tracker is best-effort; the run row already records the failure.
      }
      throw error;
    }
  }

  private async prepare(
    jobRunId: string,
    backtestRunId: string,
  ): Promise<PreparedBacktest> {
    const run = await getBacktestRun(backtestRunId);
    if (!run) throw new Error(`Backtest run ${backtestRunId} not found`);

    const runtime = resolveStrategyRuntime({
      code: run.strategyCode,
      codeRef: run.codeRef,
      parameterSchema: asJsonSchema(run.parameterSchema),
    });
    if (runtime.status !== 'registered') {
      throw new Error(
        runtime.error ?? `Strategy version is not runnable (${runtime.status})`,
      );
    }
    const parameterErrors = validateStrategyParameters(
      asJsonSchema(run.parameterSchema),
      run.parameterPayload,
    );
    if (parameterErrors.length > 0) {
      throw new Error(
        `Invalid strategy parameters: ${parameterErrors.join('; ')}`,
      );
    }

    if (!run.riskPayload) throw new Error('Risk configuration is missing');
    const riskErrors = validateJsonSchema(
      riskConfigurationSchema,
      run.riskPayload,
    );
    if (riskErrors.length > 0) {
      throw new Error(`Invalid risk configuration: ${riskErrors.join('; ')}`);
    }
    if (!run.costPayload)
      throw new Error('Cost model configuration is missing');
    const costErrors = validateJsonSchema(
      costModelConfigurationSchema,
      run.costPayload,
    );
    if (costErrors.length > 0) {
      throw new Error(
        `Invalid cost model configuration: ${costErrors.join('; ')}`,
      );
    }
    if (!run.slippagePayload)
      throw new Error('Slippage model configuration is missing');
    const slippageErrors = validateJsonSchema(
      slippageModelConfigurationSchema,
      run.slippagePayload,
    );
    if (slippageErrors.length > 0) {
      throw new Error(
        `Invalid slippage model configuration: ${slippageErrors.join('; ')}`,
      );
    }

    const riskPayload = run.riskPayload as {
      riskPerTradePct: number;
      maxOpenPositions: number;
      maxEntriesPerDay: number;
    };
    const costModel = run.costPayload as CostModelPayload;
    const slippageModel = run.slippagePayload as SlippageModelPayload;

    const universe = this.resolveUniverse(run);
    const instrumentRows = await getInstrumentsByIds([
      ...universe.instrumentIds,
      universe.marketInstrumentId,
    ]);
    const byId = new Map(instrumentRows.map((row) => [row.instrumentId, row]));
    const instruments = universe.instrumentIds
      .map((id) => {
        const row = byId.get(id);
        if (!row) throw new Error(`Universe instrument ${id} no longer exists`);
        return {
          id: row.instrumentId,
          symbol: row.symbol,
          tickSize: toNumber(row.tickSize),
        };
      })
      .sort((left, right) => left.symbol.localeCompare(right.symbol));
    if (instruments.length === 0)
      throw new Error('The backtest universe is empty');
    if (instruments.length > BACKTEST_MAX_INSTRUMENTS) {
      throw new Error(
        `The backtest universe has ${instruments.length} instruments; the cap is ${BACKTEST_MAX_INSTRUMENTS}`,
      );
    }
    const indexRow = byId.get(universe.marketInstrumentId);
    if (!indexRow)
      throw new Error('The pinned NIFTY 50 index instrument no longer exists');
    const indexInstrument = {
      id: indexRow.instrumentId,
      symbol: indexRow.symbol,
      tickSize: toNumber(indexRow.tickSize),
    };

    const existingWindows = await getBacktestWindowRows(backtestRunId);
    const planned = await this.planWindows(run, existingWindows, instruments);

    await deleteBacktestRunArtifacts(backtestRunId);
    const createdRows = await createBacktestWindows(
      backtestRunId,
      planned.map((window) => ({
        windowIndex: window.windowIndex,
        windowType: window.windowType,
        fromDate: window.fromDate,
        toDate: window.toDate,
        parameters: {
          suiteVersion: run.suiteVersion,
          slippageMultiplier: window.slippageMultiplier,
          costModelVersion: run.costModelVersion,
          slippageModelVersion: run.slippageModelVersion,
          instrumentExclusions: window.exclusions,
        },
      })),
    );
    const rowsByIndex = new Map(
      createdRows.map((row) => [row.windowIndex, row]),
    );

    await updateBacktestRun(backtestRunId, {
      status: 'running',
      startedAt: new Date(),
      finishedAt: null,
      error: null,
      parameters: {
        ...asRecord(run.parameters),
        suiteVersion: run.suiteVersion,
        costModelVersion: run.costModelVersion,
        slippageModelVersion: run.slippageModelVersion,
      },
    });

    const bounds = planned.reduce(
      (acc, window) => ({
        fromDate:
          window.fromDate < acc.fromDate ? window.fromDate : acc.fromDate,
        toDate: window.toDate > acc.toDate ? window.toDate : acc.toDate,
      }),
      { fromDate: run.datasetFrom, toDate: run.datasetTo },
    );
    const days = await getTradingDaysInRange(bounds.fromDate, bounds.toDate);
    const priorDays = [
      ...(await getPriorTradingDaysBefore(run.datasetFrom, 60)),
    ].reverse();

    const windows = planned.map((window) => {
      const row = rowsByIndex.get(window.windowIndex);
      if (!row) throw new Error(`Window ${window.windowIndex} was not created`);
      const tradingDays = days
        .filter(
          (day) =>
            day.tradingDate >= window.fromDate &&
            day.tradingDate <= window.toDate,
        )
        .map((day) => day.tradingDate);
      const state = this.newWindowState(
        row,
        window,
        run,
        costModel,
        slippageModel,
        tradingDays,
      );
      return state;
    });

    for (const window of windows) {
      if (window.tradingDays.length === 0) {
        await this.markWindowSkipped(
          window,
          'no_trading_days',
          'No trading days in the window',
        );
      } else if (window.planned.excludedIds.size >= instruments.length) {
        await this.markWindowSkipped(
          window,
          'corporate_action_unadjusted',
          'Every instrument in the window is excluded by an unadjustable corporate action',
        );
      }
    }

    this.tracking.warning(jobRunId, 'prepare', {
      note: `Backtest uses ${instruments.length} instruments and ${indexInstrument.symbol} as market confirmation`,
      suiteVersion: run.suiteVersion,
      mode: run.mode,
      windows: windows.length,
    });

    return {
      run,
      parameters: resolveOrbParameters(run.parameterPayload as OrbParameters),
      risk: {
        riskPerTradePct: Number(riskPayload.riskPerTradePct),
        maxOpenPositions: Number(riskPayload.maxOpenPositions),
        maxEntriesPerDay: Number(riskPayload.maxEntriesPerDay),
      },
      costModel,
      slippageModel,
      instruments,
      indexInstrument,
      windows,
      days,
      priorDays,
    };
  }

  private resolveUniverse(run: BacktestRunContext) {
    const universe = asRecord(run.universe);
    const market = asRecord(universe.market);
    const resolved = Array.isArray(universe.resolved) ? universe.resolved : [];
    const ids = Array.isArray(universe.instrumentIds)
      ? universe.instrumentIds.filter(
          (id): id is string => typeof id === 'string',
        )
      : resolved
          .map((item) => asRecord(item).id)
          .filter((id): id is string => typeof id === 'string');
    const marketInstrumentId =
      typeof universe.marketInstrumentId === 'string'
        ? universe.marketInstrumentId
        : typeof market.id === 'string'
          ? market.id
          : null;
    if (!marketInstrumentId)
      throw new Error('The backtest universe is missing its market index');
    if (ids.length === 0)
      throw new Error('The backtest universe is missing its instruments');
    return { instrumentIds: ids, marketInstrumentId };
  }

  private async planWindows(
    run: BacktestRunContext,
    existing: readonly BacktestWindowRow[],
    instruments: readonly StrategyInstrument[],
  ): Promise<PlannedWindow[]> {
    const source =
      existing.length > 0
        ? existing.map((row) => ({
            windowIndex: row.windowIndex,
            windowType: windowType(row.windowType),
            fromDate: row.fromDate,
            toDate: row.toDate,
            slippageMultiplier: Number(
              asRecord(row.parameters).slippageMultiplier ??
                (row.windowType === 'stress' ? 1.5 : 1),
            ),
          }))
        : this.fallbackWindows(run);

    const instrumentIds = instruments.map((instrument) => instrument.id);
    const planned: PlannedWindow[] = [];
    for (const window of source) {
      const warmup = await getPriorTradingDaysBefore(window.fromDate, 45);
      const warmupDates = warmup.map((day) => day.tradingDate).reverse();
      const actionRows = await getCorporateActionRecordsInRange(
        instrumentIds,
        warmupDates[0] ?? window.fromDate,
        window.toDate,
      );
      const assessment = assessCorporateActions({
        actions: actionRows.filter((row) =>
          instrumentIds.includes(row.instrumentId),
        ),
        window: { fromDate: window.fromDate, toDate: window.toDate },
        warmupDates,
      });
      const excludedIds = new Set(
        assessment.exclusions.map((item) => item.instrumentId),
      );
      planned.push({
        ...window,
        adjustments: assessment.adjustments,
        exclusions: assessment.exclusions,
        excludedIds,
      });
    }
    return planned;
  }

  private fallbackWindows(
    run: BacktestRunContext,
  ): Omit<PlannedWindow, 'adjustments' | 'exclusions' | 'excludedIds'>[] {
    if (run.mode === 'suite') {
      // A suite normally arrives with planned rows; this fallback keeps a requeued manual run
      // executable without a second API round trip.
      return planSuiteWindows().map((window) => ({
        windowIndex: window.index,
        windowType: window.type,
        fromDate: window.fromDate,
        toDate: window.toDate,
        slippageMultiplier: window.slippageMultiplier,
      }));
    }
    const windowTypeFromParameters =
      typeof asRecord(run.parameters).windowType === 'string'
        ? windowType(String(asRecord(run.parameters).windowType))
        : 'custom';
    return [
      {
        windowIndex: 0,
        windowType: windowTypeFromParameters,
        fromDate: run.datasetFrom,
        toDate: run.datasetTo,
        slippageMultiplier: 1,
      },
    ];
  }

  private newWindowState(
    row: BacktestWindowRow,
    planned: PlannedWindow,
    run: BacktestRunContext,
    costModel: CostModelPayload,
    slippageModel: SlippageModelPayload,
    tradingDays: string[],
  ): WindowState {
    const initialCapital = Number(run.initialCapital);
    return {
      row,
      planned,
      tradingDays,
      status: 'queued',
      equity: initialCapital,
      peakEquity: initialCapital,
      maxDrawdownPct: 0,
      maxDrawdownAmount: 0,
      longestDrawdownDays: 0,
      drawdownRun: 0,
      points: [],
      trades: [],
      metrics: {},
      entryAttempts: 0,
      entryFills: 0,
      entryUnfilled: 0,
      tradingDayCount: 0,
      evaluatedDays: 0,
      skippedDays: 0,
      skipsByReason: {},
      error: null,
      port: createSimulatedExecutionPort({
        costModel,
        slippageModel,
        adverseMultiplier: planned.slippageMultiplier,
      }),
    };
  }

  private async markWindowSkipped(
    state: WindowState,
    code: string,
    message: string,
  ) {
    state.status = 'skipped';
    state.error = { code, message };
    state.skippedDays = state.tradingDays.length;
    await updateBacktestWindow(state.row.id, {
      status: 'skipped',
      error: state.error,
      finishedAt: new Date(),
      summary: this.summary(state),
    });
  }

  private async replay(
    prepared: PreparedBacktest,
    jobRunId: string,
    markCurrent: (day: string, windowId: string) => void,
  ) {
    const { days, priorDays } = prepared;
    const allDates = days.map((day) => day.tradingDate);
    const history = [...priorDays, ...days];
    const windowsByDate = new Map<string, WindowState[]>();
    for (const state of prepared.windows) {
      if (state.status === 'skipped') continue;
      for (const date of state.tradingDays) {
        const list = windowsByDate.get(date) ?? [];
        list.push(state);
        windowsByDate.set(date, list);
      }
    }

    let completedDays = 0;
    let fills = 0;
    let unfilled = 0;
    let failedWindowId: string | null = null;
    let failedDay: string | null = null;

    for (const [index, date] of allDates.entries()) {
      if (await this.isCancelled(jobRunId)) {
        for (const state of prepared.windows) {
          if (state.status === 'running') {
            await this.markWindowSkipped(
              state,
              'cancelled',
              'The run was cancelled',
            );
          }
        }
        await updateBacktestRun(prepared.run.id, {
          status: 'cancelled',
          finishedAt: new Date(),
          error: null,
        });
        return {
          cancelled: true,
          failedWindows: 0,
          summary: { days: completedDays, fills, unfilled, cancelledAt: date },
        };
      }

      const states = windowsByDate.get(date) ?? [];
      if (states.length === 0) continue;

      const day = days.find((item) => item.tradingDate === date);
      if (!day) continue;
      const dayHistoryIndex = history.findIndex(
        (item) => item.tradingDate === date,
      );
      const previousDays = history
        .slice(0, Math.max(0, dayHistoryIndex))
        .slice(-60);
      const data = await this.sessionData.loadDay({
        day,
        instrumentIds: prepared.instruments.map((instrument) => instrument.id),
        indexInstrument: prepared.indexInstrument,
        parameters: prepared.parameters,
        priorDays: previousDays,
      });
      const assessment = this.sessionData.assessDay(
        {
          day,
          instrumentIds: prepared.instruments.map(
            (instrument) => instrument.id,
          ),
          indexInstrument: prepared.indexInstrument,
          parameters: prepared.parameters,
          priorDays: previousDays,
        },
        data,
        prepared.instruments,
      );

      let dayFills = 0;
      let dayUnfilled = 0;
      for (const state of states) {
        if (state.status === 'queued') {
          state.status = 'running';
          state.row = {
            ...state.row,
            status: 'running',
            startedAt: new Date(),
          };
          await updateBacktestWindow(state.row.id, {
            status: 'running',
            startedAt: state.row.startedAt,
          });
        }
        if (state.status !== 'running') continue;
        markCurrent(date, state.row.id);
        try {
          const result = await this.advanceWindowDay(
            prepared,
            state,
            date,
            day,
            data,
            assessment,
          );
          dayFills += result.fills;
          dayUnfilled += result.unfilled;
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          state.status = 'failed';
          state.error = { code: 'window_failed', message, day: date };
          failedWindowId ??= state.row.id;
          failedDay ??= date;
          await updateBacktestWindow(state.row.id, {
            status: 'failed',
            error: state.error,
            finishedAt: new Date(),
            summary: this.summary(state),
          });
          this.logger.error(
            `Backtest window ${state.row.id} failed: ${message}`,
          );
        }
      }
      fills += dayFills;
      unfilled += dayUnfilled;
      completedDays += 1;
      this.tracking.progress(jobRunId, 'windows', {
        index: index + 1,
        total: allDates.length,
        tradingDate: date,
        windowIds: states.map((state) => state.row.id),
        windows: states.length,
        fills: dayFills,
        unfilled: dayUnfilled,
      });
    }

    for (const state of prepared.windows) {
      if (state.status === 'running' || state.status === 'queued') {
        await this.finalizeWindow(prepared, state);
      }
    }
    const failedWindows = prepared.windows.filter(
      (state) => state.status === 'failed',
    ).length;
    return {
      cancelled: false,
      failedWindows,
      failedWindowId,
      failedDay,
      summary: {
        days: completedDays,
        fills,
        unfilled,
        completedWindows: prepared.windows.filter(
          (state) => state.status === 'completed',
        ).length,
        skippedWindows: prepared.windows.filter(
          (state) => state.status === 'skipped',
        ).length,
        failedWindows,
      },
    };
  }

  private async advanceWindowDay(
    prepared: PreparedBacktest,
    state: WindowState,
    date: string,
    day: {
      tradingDate: string;
      sessionOpen: Date | null;
      sessionClose: Date | null;
    },
    data: Awaited<ReturnType<StrategySessionDataService['loadDay']>>,
    assessment: ReturnType<StrategySessionDataService['assessDay']>,
  ) {
    state.tradingDayCount += 1;

    if (assessment.marketSkipReason) {
      const reason = assessment.marketSkipReason;
      const affected = prepared.instruments.filter(
        (instrument) => !state.planned.excludedIds.has(instrument.id),
      ).length;
      state.skipsByReason[reason] =
        (state.skipsByReason[reason] ?? 0) + affected;
      state.skippedDays += 1;
      const point = settleWindowPoint(state, date, 0, 0);
      await this.persistDay(state, date, [], [], point);
      return { fills: 0, unfilled: 0 };
    }

    for (const skip of assessment.skips) {
      if (state.planned.excludedIds.has(skip.instrumentId)) continue;
      state.skipsByReason[skip.reason] =
        (state.skipsByReason[skip.reason] ?? 0) + 1;
    }

    const eligible = assessment.eligible.filter(
      (instrument) => !state.planned.excludedIds.has(instrument.id),
    );
    if (eligible.length === 0) {
      state.skippedDays += 1;
      const point = settleWindowPoint(state, date, 0, 0);
      await this.persistDay(state, date, [], [], point);
      return { fills: 0, unfilled: 0 };
    }

    const bars = new Map<string, readonly Bar[]>();
    for (const instrument of eligible) {
      const rows = data.barsByInstrument.get(instrument.id) ?? [];
      bars.set(
        instrument.id,
        rows.map((bar) =>
          adjustBarForCorporateActions(bar, date, state.planned.adjustments),
        ),
      );
    }
    const volumeHistory = new Map(
      [...data.volumeHistory.entries()].map(([instrumentId, samples]) => [
        instrumentId,
        samples.map((sample) =>
          adjustVolumeSampleForCorporateActions(
            sample,
            state.planned.adjustments,
          ),
        ),
      ]),
    );

    const indexCoverage = data.coverageByInstrument.get(
      prepared.indexInstrument.id,
    );
    const result = runOrbSession(
      {
        runAt: new Date(),
        session: {
          tradingDate: date,
          open: day.sessionOpen!,
          close: day.sessionClose!,
        },
        instruments: eligible,
        bars,
        indexBars: [...data.indexHistory, ...data.indexBars],
        indexInstrument: prepared.indexInstrument,
        volumeHistory,
        initialCapital: state.equity,
        parameters: prepared.parameters,
        risk: prepared.risk,
        codeRef: prepared.run.codeRef,
        parameterHash: prepared.run.parameterHash,
        unverifiableExitInstruments: assessment.unverifiableExit.filter(
          (instrumentId) => !state.planned.excludedIds.has(instrumentId),
        ),
        coverage: {
          expectedBars: null,
          storedBars: null,
          indexExpectedBars: indexCoverage?.expectedBars ?? null,
          indexStoredBars: indexCoverage?.storedBars ?? null,
        },
      },
      state.port,
    );

    const persisted = this.buildDayArtifacts(prepared, state, date, result);
    state.evaluatedDays += 1;
    state.entryAttempts += result.entryExecutions.length;
    state.entryFills += persisted.entryFills;
    state.entryUnfilled += persisted.entryUnfilled;
    for (const trade of persisted.trades) state.trades.push(trade.metrics);
    const point = settleWindowPoint(
      state,
      date,
      persisted.trades.reduce(
        (total, trade) => total + trade.metrics.netPnl,
        0,
      ),
      persisted.exposure,
    );
    await this.persistDay(
      state,
      date,
      persisted.trades,
      persisted.intents,
      point,
    );
    return { fills: persisted.entryFills, unfilled: persisted.entryUnfilled };
  }

  private buildDayArtifacts(
    prepared: PreparedBacktest,
    state: WindowState,
    date: string,
    result: OrbSessionResult,
  ) {
    const entryByKey = new Map<string, OrbEntryExecution>();
    const trades: Array<{
      insert: BacktestTradeInsert;
      metrics: BacktestMetricsTrade;
    }> = [];
    const intents: DatabaseIntentInsert[] = [];

    for (const execution of result.entryExecutions) {
      const { order, fill } = execution;
      const filled = fill.decision === 'filled' && fill.fillPrice !== null;
      const intentId = randomUUID();
      if (filled) {
        entryByKey.set(
          `${order.instrumentId}:${fill.candleStart?.getTime() ?? order.signalAt.getTime()}`,
          execution,
        );
      }
      intents.push({
        id: intentId,
        instrumentId: order.instrumentId,
        tradeId: null,
        intentType: 'entry',
        side: 'buy',
        requestedAt: order.signalAt,
        candleStart: order.decisionBarStart,
        limitPrice: priceText(order.limitPrice),
        quantity: quantityText(order.quantity),
        status: filled
          ? 'filled'
          : fill.decision === 'rejected'
            ? 'rejected'
            : 'cancelled',
        reasonCode: fill.reasonCode,
        resolvedAt: fill.candleStart ?? order.signalAt,
        fillPrice: filled ? priceText(fill.fillPrice) : null,
        slippageTicks: fill.slippageTicks.toFixed(4),
        spreadTicks: fill.spreadTicks.toFixed(4),
        costs: filled
          ? (computeCostLeg({
              model: prepared.costModel,
              side: 'buy',
              quantity: order.quantity,
              price: fill.fillPrice!,
            }) as unknown as Record<string, unknown>)
          : {},
        evidence: {
          decisionBarStart: order.decisionBarStart.toISOString(),
          decisionBarClose: order.decisionBarClose,
          decisionBarLow: order.decisionBarLow,
          stopPrice: order.stopPrice,
          tickSize: order.tickSize,
          nextBarStart: order.nextBar?.timestamp.toISOString() ?? null,
        },
      });
    }

    let filledExits = 0;
    let exposure = 0;
    for (const execution of result.exitExecutions) {
      const { order, fill } = execution;
      if (fill.reasonCode !== 'filled') {
        intents.push({
          id: randomUUID(),
          instrumentId: order.instrumentId,
          tradeId: null,
          intentType: order.exitType,
          side: 'sell',
          requestedAt: fill.candleStart,
          candleStart: order.candleStart,
          limitPrice: null,
          quantity: quantityText(order.quantity),
          status: 'unfilled',
          reasonCode: fill.reasonCode,
          resolvedAt: null,
          fillPrice: null,
          slippageTicks: fill.slippageTicks.toFixed(4),
          spreadTicks: fill.spreadTicks.toFixed(4),
          costs: {},
          evidence: {},
        });
        continue;
      }

      const entry =
        entryByKey.get(`${order.instrumentId}:${order.entryAt.getTime()}`) ??
        [...entryByKey.entries()].find(
          ([key, value]) =>
            key.startsWith(`${order.instrumentId}:`) &&
            value.fill.fillPrice !== null,
        )?.[1];
      if (
        !entry ||
        entry.fill.fillPrice === null ||
        entry.fill.candleStart === null
      ) {
        continue;
      }

      filledExits += 1;
      const tradeId = randomUUID();
      const quantity = fill.quantity;
      const grossPnl = roundCurrency(
        (fill.fillPrice - entry.fill.fillPrice) * quantity,
      );
      const costs = computeCostSet({
        model: prepared.costModel,
        quantity,
        entryPrice: entry.fill.fillPrice,
        exitPrice: fill.fillPrice,
      });
      const netPnl = roundCurrency(grossPnl - costs.total);
      const tickSize = entry.order.tickSize;
      const slippageCost = roundCurrency(
        ((entry.fill.slippageTicks + entry.fill.spreadTicks) * tickSize +
          (fill.slippageTicks + fill.spreadTicks) * tickSize) *
          quantity,
      );
      const entrySignal = result.signals.find(
        (signal) =>
          signal.instrumentId === order.instrumentId &&
          signal.signalType === 'entry' &&
          signal.signalAt.getTime() === entry.order.signalAt.getTime(),
      );
      exposure = Math.max(
        exposure,
        roundCurrency(entry.fill.fillPrice * entry.order.quantity),
      );

      const insert: BacktestTradeInsert = {
        id: tradeId,
        instrumentId: order.instrumentId,
        entryAt: entry.fill.candleStart,
        exitAt: fill.candleStart,
        direction: 'long',
        quantity: quantityText(quantity),
        entryPrice: priceText(entry.fill.fillPrice)!,
        exitPrice: priceText(fill.fillPrice)!,
        grossPnl: moneyText(grossPnl),
        costsTotal: moneyText(costs.total),
        costs: costs as unknown as Record<string, unknown>,
        entrySlippageTicks: entry.fill.slippageTicks.toFixed(4),
        exitSlippageTicks: fill.slippageTicks.toFixed(4),
        initialStop: priceText(entry.order.stopPrice),
        target: priceText(entry.fill.targetPrice),
        exitReason: order.exitType,
        signalSnapshot: (entrySignal?.evidence ?? {}) as unknown as Record<
          string,
          unknown
        >,
      };
      trades.push({
        insert,
        metrics: {
          netPnl,
          grossPnl,
          costsTotal: costs.total,
          quantity,
          entryPrice: entry.fill.fillPrice,
          stopPrice: entry.order.stopPrice,
          entryAt: toDateText(entry.fill.candleStart),
          exitAt: toDateText(fill.candleStart),
          slippageCost,
        },
      });

      intents.push({
        id: randomUUID(),
        instrumentId: order.instrumentId,
        tradeId,
        intentType: order.exitType,
        side: 'sell',
        requestedAt: fill.candleStart,
        candleStart: order.candleStart,
        limitPrice: null,
        quantity: quantityText(quantity),
        status: 'filled',
        reasonCode: fill.reasonCode,
        resolvedAt: fill.candleStart,
        fillPrice: priceText(fill.fillPrice),
        slippageTicks: fill.slippageTicks.toFixed(4),
        spreadTicks: fill.spreadTicks.toFixed(4),
        costs: computeCostLeg({
          model: prepared.costModel,
          side: 'sell',
          quantity,
          price: fill.fillPrice,
        }) as unknown as Record<string, unknown>,
        evidence: {
          stopPrice: order.stopPrice,
          targetPrice: order.targetPrice,
          triggerBar: order.candleStart.toISOString(),
        },
      });
    }

    const entryFills = result.entryExecutions.filter(
      (execution) => execution.fill.decision === 'filled',
    ).length;
    return {
      trades,
      intents,
      entryFills,
      entryUnfilled: result.entryExecutions.length - entryFills,
      filledExits,
      exposure,
    };
  }

  private async persistDay(
    state: WindowState,
    date: string,
    trades: readonly { insert: BacktestTradeInsert }[],
    intents: readonly DatabaseIntentInsert[],
    point: BacktestEquityPoint,
  ) {
    await insertBacktestDayArtifacts({
      backtestRunId: state.row.backtestRunId,
      windowId: state.row.id,
      trades: trades.map((trade) => trade.insert),
      intents,
      equity: {
        curveDate: date,
        equity: moneyText(point.equity),
        cash: moneyText(point.cash),
        openPnl: moneyText(point.openPnl),
        drawdownPct: point.drawdownPct.toFixed(10),
        exposure: priceText(point.exposure),
      },
    });
    await updateBacktestWindow(state.row.id, { summary: this.summary(state) });
  }

  private summary(state: WindowState): BacktestWindowSummary {
    return {
      tradingDays: state.tradingDays.length,
      evaluatedDays: state.evaluatedDays,
      skippedDays: state.skippedDays,
      entryAttempts: state.entryAttempts,
      entryFills: state.entryFills,
      entryUnfilled: state.entryUnfilled,
      exclusions: state.planned.exclusions.length,
      skipsByReason: { ...state.skipsByReason },
    };
  }

  private async finalizeWindow(prepared: PreparedBacktest, state: WindowState) {
    const equity = buildEquityCurve({
      windowId: state.row.id,
      initialCapital: Number(prepared.run.initialCapital),
      tradingDays: state.tradingDays,
      trades: state.trades.map((trade) => ({
        entryDate: trade.entryAt.slice(0, 10),
        exitDate: trade.exitAt.slice(0, 10),
        netPnl: trade.netPnl,
        entryNotional: trade.entryPrice * trade.quantity,
      })),
    });
    const metrics = computeBacktestMetrics({
      initialCapital: Number(prepared.run.initialCapital),
      window: {
        fromDate: state.planned.fromDate,
        toDate: state.planned.toDate,
      },
      tradingDays: state.tradingDays,
      equity,
      trades: state.trades,
      entryAttempts: state.entryAttempts,
      entryFills: state.entryFills,
      entryUnfilled: state.entryUnfilled,
    });
    state.metrics = metrics;
    state.status = 'completed';
    state.error = null;
    await insertBacktestMetrics(
      prepared.run.id,
      state.row.id,
      backtestMetricRows(metrics, state.row.id).map((row) => ({
        metricKey: row.key,
        metricValue: String(row.value ?? 0),
        metricUnit: row.unit,
        metricGroup: row.group,
      })),
    );
    await updateBacktestWindow(state.row.id, {
      status: 'completed',
      error: null,
      finishedAt: new Date(),
      summary: this.summary(state),
    });
  }

  private async finalize(prepared: PreparedBacktest) {
    const completed = prepared.windows.filter(
      (state) => state.status === 'completed',
    );
    if (completed.length === 0) {
      throw new Error(
        'No backtest window completed; the run cannot be marked completed',
      );
    }
    const summaryMetrics =
      prepared.run.mode === 'suite'
        ? computeRunSummaryMetrics({
            initialCapital: Number(prepared.run.initialCapital),
            window: {
              fromDate: prepared.run.datasetFrom,
              toDate: prepared.run.datasetTo,
            },
            pool: poolRunSummaryWindows(
              completed.map((state) => ({
                windowType: state.planned.windowType,
                tradingDays: state.tradingDays,
                trades: state.trades,
                entryAttempts: state.entryAttempts,
                entryFills: state.entryFills,
                entryUnfilled: state.entryUnfilled,
              })),
            ),
          })
        : (completed[0]?.metrics ?? {});

    await insertBacktestMetrics(
      prepared.run.id,
      null,
      backtestMetricRows(summaryMetrics, null).map((row) => ({
        metricKey: row.key,
        metricValue: String(row.value ?? 0),
        metricUnit: row.unit,
        metricGroup: row.group,
      })),
    );

    const reviews =
      prepared.run.mode === 'suite'
        ? await this.buildPromotionReviews(prepared, completed)
        : [];
    await insertPromotionReviews(
      prepared.run.strategyVersionId,
      prepared.run.id,
      reviews,
    );

    await updateBacktestRun(prepared.run.id, {
      status: 'completed',
      finishedAt: new Date(),
      error: null,
    });

    const tradeCount = completed.reduce(
      (total, state) => total + state.trades.length,
      0,
    );
    const totalCosts = completed.reduce(
      (total, state) =>
        total + state.trades.reduce((sum, trade) => sum + trade.costsTotal, 0),
      0,
    );
    return {
      windows: prepared.windows.length,
      completedWindows: completed.length,
      skippedWindows: prepared.windows.filter(
        (state) => state.status === 'skipped',
      ).length,
      trades: tradeCount,
      costs: roundCurrency(totalCosts),
      netPnl: summaryMetrics.net_pnl ?? 0,
      reviews: reviews.length,
      gates: reviews.reduce(
        (total, review) => total + review.results.gates.length,
        0,
      ),
    };
  }

  private async buildPromotionReviews(
    prepared: PreparedBacktest,
    completed: readonly WindowState[],
  ) {
    const priorHoldoutRuns = await getPriorHoldoutRuns({
      strategyVersionId: prepared.run.strategyVersionId,
      parameterHash: prepared.run.parameterHash,
      excludeBacktestRunId: prepared.run.id,
    });
    const promotionWindows = completed.map((state) => ({
      windowId: state.row.id,
      windowType: state.planned.windowType,
      metrics: state.metrics,
    }));

    return PROMOTION_REVIEW_TYPES.map((reviewType) => {
      const matching = promotionWindows.filter(
        (window) => window.windowType === reviewType,
      );
      const matchingStates = completed.filter(
        (state) => state.planned.windowType === reviewType,
      );
      const evaluation = evaluatePromotionReview({
        reviewType,
        windows: promotionWindows,
        ...(matchingStates.length > 1
          ? { metrics: this.poolWindowMetrics(prepared, matchingStates) }
          : {}),
        hasApprovedConstituentSnapshot: false,
      });
      return {
        reviewType,
        status: 'draft' as const,
        thresholds: { ...PROMOTION_THRESHOLDS },
        results: {
          version: 1 as const,
          suiteVersion: prepared.run.suiteVersion,
          recommendedStatus: evaluation.recommendedStatus,
          gates: evaluation.gates,
          metrics: evaluation.metrics,
          windowIds: matching.map((window) => window.windowId),
          gateWaivers: [],
          holdoutUsage: {
            priorHoldoutRuns: priorHoldoutRuns.length,
            reused: priorHoldoutRuns.length > 0,
            priorRuns: priorHoldoutRuns.map((run) => ({
              runId: run.runId,
              finishedAt: run.finishedAt?.toISOString() ?? null,
            })),
          },
        },
      };
    });
  }

  private poolWindowMetrics(
    prepared: PreparedBacktest,
    states: readonly WindowState[],
  ): BacktestMetricValues {
    const dates = new Set<string>();
    const trades: BacktestMetricsTrade[] = [];
    let entryAttempts = 0;
    let entryFills = 0;
    let entryUnfilled = 0;
    for (const state of states) {
      for (const day of state.tradingDays) {
        if (dates.has(day)) {
          throw new RangeError('pooled review windows must not overlap');
        }
        dates.add(day);
      }
      trades.push(...state.trades);
      entryAttempts += state.entryAttempts;
      entryFills += state.entryFills;
      entryUnfilled += state.entryUnfilled;
    }
    const sorted = [...dates].sort();
    return computeRunSummaryMetrics({
      initialCapital: Number(prepared.run.initialCapital),
      window: {
        fromDate: states.reduce(
          (earliest, state) =>
            state.planned.fromDate < earliest
              ? state.planned.fromDate
              : earliest,
          states[0]!.planned.fromDate,
        ),
        toDate: states.reduce(
          (latest, state) =>
            state.planned.toDate > latest ? state.planned.toDate : latest,
          states[0]!.planned.toDate,
        ),
      },
      pool: {
        tradingDays: sorted,
        trades,
        entryAttempts,
        entryFills,
        entryUnfilled,
      },
    });
  }

  private async isCancelled(backtestRunId: string) {
    const job = await getBacktestJobRun(backtestRunId);
    return job?.status === 'cancelled';
  }
}
