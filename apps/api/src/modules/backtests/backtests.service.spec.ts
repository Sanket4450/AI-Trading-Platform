import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Queue } from 'bullmq';
import {
  ORB_CODE_REF,
  ORB_PARAMETER_DEFAULTS,
  ORB_PARAMETER_SCHEMA,
  ORB_STRATEGY_CODE,
} from '@ai-trading/domain';

const strategyId = '11111111-1111-1111-1111-111111111111';
const versionId = '22222222-2222-2222-2222-222222222222';
const runId = '33333333-3333-3333-3333-333333333333';
const jobId = '44444444-4444-4444-4444-444444444444';
const accountId = '55555555-5555-5555-5555-555555555555';
const indexId = '66666666-6666-6666-6666-666666666666';
const equityId = '77777777-7777-7777-7777-777777777777';
const parametersId = '88888888-8888-8888-8888-888888888888';
const riskId = '99999999-9999-9999-9999-999999999999';
const costId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const slippageId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const reviewId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const windowId = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

const riskPayload = {
  riskPerTradePct: 0.005,
  dailyLossLimitPct: 0.01,
  maxOpenPositions: 1,
  maxEntriesPerDay: 2,
  maxDrawdownPct: 0.08,
  killSwitchEnabled: true,
};

const costPayload = {
  model: 'nse-cash-intraday',
  version: 1,
  brokeragePct: 0.0003,
  brokerageCapPerOrder: 20,
  sttSellPct: 0.00025,
  exchangePct: 0.0000297,
  sebiPct: 0.000001,
  stampBuyPct: 0.00003,
  gstPct: 0.18,
  dpChargePerSell: 0,
};

const slippagePayload = {
  model: 'nse-cash-intraday',
  version: 1,
  slippageTicks: 1,
  spreadTicks: 1,
  stressMultiplier: 1.5,
};

const version = {
  id: versionId,
  strategyId,
  strategyCode: ORB_STRATEGY_CODE,
  version: 2,
  codeRef: ORB_CODE_REF,
  parameterSchema: ORB_PARAMETER_SCHEMA,
  status: 'active',
  changelog: null,
  releasedAt: new Date('2026-01-01T00:00:00.000Z'),
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const strategy = {
  id: strategyId,
  code: ORB_STRATEGY_CODE,
  name: 'Opening range breakout',
  description: null,
  status: 'active',
  createdBy: 'actor',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  versions: [version],
};

const detailRow = {
  id: runId,
  strategyId,
  strategyVersionId: versionId,
  configurationVersionId: parametersId,
  riskConfigurationVersionId: riskId,
  costModelConfigurationVersionId: costId,
  slippageModelConfigurationVersionId: slippageId,
  accountId,
  name: `${ORB_STRATEGY_CODE} suite · 2022-01-01 → 2026-09-30`,
  datasetFrom: '2022-01-01',
  datasetTo: '2026-09-30',
  initialCapital: '1000000.00',
  costModelVersion: 'nse-cash-intraday@1',
  slippageModelVersion: 'nse-cash-intraday@1',
  status: 'queued',
  mode: 'suite',
  suiteVersion: 'r4-2026-12',
  parameterHash: 'parameter-hash',
  universe: {
    basis: 'current_constituents',
    marketInstrumentId: indexId,
    marketSymbol: 'NIFTY 50',
    instrumentIds: [equityId],
    instrumentCount: 1,
  },
  parameters: {},
  error: null,
  createdAt: new Date('2026-12-03T00:00:00.000Z'),
  startedAt: null,
  finishedAt: null,
  createdBy: 'actor',
  strategyCode: ORB_STRATEGY_CODE,
  strategyName: 'Opening range breakout',
  version: 2,
  codeRef: ORB_CODE_REF,
  parameterSchema: ORB_PARAMETER_SCHEMA,
  versionStatus: 'active',
  parameterPayload: ORB_PARAMETER_DEFAULTS,
  parameterConfigVersion: 1,
  parameterConfigHash: 'parameter-hash',
  parameterConfigScopeKey: ORB_STRATEGY_CODE,
  parameterConfigType: 'strategy',
  riskVersion: 1,
  riskPayload,
  riskHash: 'risk-hash',
  riskScopeKey: 'global',
  riskConfigType: 'risk',
  costVersion: 1,
  costPayload,
  costHash: 'cost-hash',
  costScopeKey: 'nse-cash-intraday',
  costConfigType: 'cost_model',
  slippageVersion: 1,
  slippagePayload,
  slippageHash: 'slippage-hash',
  slippageScopeKey: 'nse-cash-intraday',
  slippageConfigType: 'slippage_model',
  jobRunId: jobId,
};

const db = vi.hoisted(() => ({
  getStrategyVersion: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getStrategy: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getConfigurationVersion: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  resolveEffectiveConfiguration:
    vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getTradingCalendarBounds: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getTradingDaysInRange: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  findActiveBacktestRun: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getSyncTargetEquities: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getNifty50IndexInstruments: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getCoverageInRange: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getProviderOmissionsInRange:
    vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  listActiveBacktestAccounts: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  createBacktestRunWithJob: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  deleteBacktestRunAndJob: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getBacktestRun: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getBacktestWindowRowsWithMetrics:
    vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getBacktestRunSummary: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  listBacktestRuns: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  listBacktestMetrics: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  listBacktestTrades: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  listBacktestOrderIntents: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  listBacktestEquityPoints: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  listBacktestPromotionReviews:
    vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  getBacktestPromotionReview: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  updateBacktestPromotionReview:
    vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  cancelBacktestRun: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  updateJobRun: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  recordAudit: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock('@ai-trading/database', () => db);

import { BacktestsService } from './backtests.service.js';
import type { CreateBacktestDto } from './dto/create-backtest.dto.js';
import { BacktestsController } from './backtests.controller.js';

const meta = {
  requestId: 'request-1',
  ipAddress: '127.0.0.1',
  userAgent: 'vitest',
};

const suiteBody = {
  mode: 'suite' as const,
  strategyVersionId: versionId,
  initialCapital: 1_000_000,
} satisfies CreateBacktestDto;

function harness() {
  const queue = {
    add: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
    remove: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  };
  queue.add.mockResolvedValue({ id: jobId });
  queue.remove.mockResolvedValue(undefined);
  const service = new BacktestsService(queue as unknown as Queue);
  return { service, queue };
}

beforeEach(() => {
  vi.clearAllMocks();
  db.getStrategyVersion.mockResolvedValue(version);
  db.getStrategy.mockResolvedValue(strategy);
  db.resolveEffectiveConfiguration.mockImplementation(
    async (_versionId: unknown, role: unknown) => {
      if (role === 'parameters') {
        return {
          configurationVersionId: parametersId,
          configType: 'strategy',
          scopeKey: ORB_STRATEGY_CODE,
          payload: ORB_PARAMETER_DEFAULTS,
          payloadHash: 'parameter-hash',
          version: 1,
        };
      }
      if (role === 'risk') {
        return {
          configurationVersionId: riskId,
          configType: 'risk',
          scopeKey: 'global',
          payload: riskPayload,
          payloadHash: 'risk-hash',
          version: 1,
        };
      }
      if (role === 'cost') {
        return {
          configurationVersionId: costId,
          configType: 'cost_model',
          scopeKey: 'nse-cash-intraday',
          payload: costPayload,
          payloadHash: 'cost-hash',
          version: 1,
        };
      }
      return {
        configurationVersionId: slippageId,
        configType: 'slippage_model',
        scopeKey: 'nse-cash-intraday',
        payload: slippagePayload,
        payloadHash: 'slippage-hash',
        version: 1,
      };
    },
  );
  db.getTradingCalendarBounds.mockResolvedValue({
    fromDate: '2022-01-01',
    toDate: '2027-12-31',
  });
  db.getTradingDaysInRange.mockResolvedValue([{ tradingDate: '2022-01-03' }]);
  db.findActiveBacktestRun.mockResolvedValue(null);
  db.getSyncTargetEquities.mockResolvedValue([
    { id: equityId, symbol: 'RELIANCE', name: 'Reliance' },
  ]);
  db.getNifty50IndexInstruments.mockResolvedValue([
    { id: indexId, symbol: 'NIFTY 50', exchange: 'NSE' },
  ]);
  db.getCoverageInRange.mockResolvedValue([
    {
      instrumentId: equityId,
      tradingDate: '2022-01-03',
      expectedBars: 375,
      storedBars: 375,
    },
    {
      instrumentId: indexId,
      tradingDate: '2022-01-03',
      expectedBars: 375,
      storedBars: 375,
    },
  ]);
  db.getProviderOmissionsInRange.mockResolvedValue([]);
  db.listActiveBacktestAccounts.mockResolvedValue([
    { id: accountId, code: 'upstox', mode: 'backtesting' },
  ]);
  db.createBacktestRunWithJob.mockResolvedValue({
    run: { id: runId },
    jobRun: { id: jobId },
  });
  db.getBacktestRun.mockResolvedValue(detailRow);
  db.getBacktestWindowRowsWithMetrics.mockResolvedValue([]);
  db.listBacktestMetrics.mockResolvedValue([]);
  db.getBacktestRunSummary.mockResolvedValue({
    total: 1,
    queued: 1,
    running: 0,
    completed: 0,
    failed: 0,
    cancelled: 0,
    single: 0,
    suite: 1,
  });
  db.listBacktestRuns.mockResolvedValue({ items: [], total: 0 });
  db.listBacktestTrades.mockResolvedValue({ items: [], total: 0 });
  db.listBacktestOrderIntents.mockResolvedValue({ items: [], total: 0 });
  db.listBacktestEquityPoints.mockResolvedValue([]);
  db.cancelBacktestRun.mockResolvedValue({ ...detailRow, status: 'cancelled' });
  db.updateJobRun.mockResolvedValue({});
});

describe('createBacktest', () => {
  it('pins the suite preset, derives a name, enqueues the run and audits it', async () => {
    const { service, queue } = harness();

    await service.create(suiteBody, 'actor', meta);

    expect(db.createBacktestRunWithJob).toHaveBeenCalledWith(
      expect.objectContaining({
        strategyVersionId: versionId,
        configurationVersionId: parametersId,
        riskConfigurationVersionId: riskId,
        costModelConfigurationVersionId: costId,
        slippageModelConfigurationVersionId: slippageId,
        accountId,
        name: `${ORB_STRATEGY_CODE} suite · 2022-01-01 → 2026-09-30`,
        datasetFrom: '2022-01-01',
        datasetTo: '2026-09-30',
        initialCapital: '1000000.00',
        mode: 'suite',
        suiteVersion: 'r4-2026-12',
      }),
    );
    const input = db.createBacktestRunWithJob.mock.calls[0]![0] as {
      windows: Array<{
        windowType: string;
        parameters: Record<string, unknown>;
      }>;
    };
    expect(input.windows).toHaveLength(11);
    expect(input.windows[10]).toMatchObject({
      windowType: 'stress',
      parameters: { slippageMultiplier: 1.5 },
    });
    expect(queue.add).toHaveBeenCalledWith(
      'backtest-execution',
      { jobRunId: jobId, backtestRunId: runId },
      expect.objectContaining({ jobId, attempts: 1 }),
    );
    expect(db.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'backtest.run.created',
        entityId: runId,
      }),
    );
  });

  it('rejects dates and a stress multiplier on a suite run', async () => {
    const { service, queue } = harness();

    await expect(
      service.create(
        { ...suiteBody, fromDate: '2022-01-01', toDate: '2022-12-31' },
        'actor',
        meta,
      ),
    ).rejects.toThrow(/forbidden for a suite/i);
    await expect(
      service.create(
        { ...suiteBody, stressSlippageMultiplier: 2 },
        'actor',
        meta,
      ),
    ).rejects.toThrow(/fixed at 1.5/i);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('requires a window type and dates for a single run', async () => {
    const { service } = harness();

    await expect(
      service.create({ ...suiteBody, mode: 'single' }, 'actor', meta),
    ).rejects.toThrow(/required for a single run/i);
  });

  it('refuses a second active run for the same version', async () => {
    const { service, queue } = harness();
    db.findActiveBacktestRun.mockResolvedValue({ id: 'active' });

    await expect(service.create(suiteBody, 'actor', meta)).rejects.toThrow(
      /already queued or running/i,
    );
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('rolls the run and job back when the queue is unavailable', async () => {
    const { service, queue } = harness();
    queue.add.mockRejectedValueOnce(new Error('redis down'));

    await expect(service.create(suiteBody, 'actor', meta)).rejects.toThrow(
      'The background queue is unavailable',
    );
    expect(db.deleteBacktestRunAndJob).toHaveBeenCalledWith(runId, jobId);
  });
});

describe('promotion review confirmation', () => {
  const failedGate = {
    key: 'oos_trade_count',
    label: 'Out-of-sample closed trades',
    applicable: true,
    threshold: 200,
    observed: 10,
    status: 'failed',
    note: null,
  };
  const review = {
    id: reviewId,
    strategyVersionId: versionId,
    backtestRunId: runId,
    reviewType: 'holdout',
    status: 'draft',
    thresholds: {},
    results: {
      version: 1,
      suiteVersion: 'r4-2026-12',
      recommendedStatus: 'failed',
      gates: [failedGate],
      metrics: {},
      windowIds: [windowId],
      gateWaivers: [],
      holdoutUsage: { priorHoldoutRuns: 0, reused: false },
    },
    reviewedBy: null,
    reviewedAt: null,
    notes: null,
    createdAt: new Date('2026-12-03T00:00:00.000Z'),
  };

  beforeEach(() => {
    db.getBacktestPromotionReview.mockResolvedValue(review);
    db.updateBacktestPromotionReview.mockImplementation(
      async (_id: unknown, values: unknown) => ({
        ...review,
        ...(values as Record<string, unknown>),
      }),
    );
    db.listBacktestPromotionReviews.mockResolvedValue([review]);
  });

  it('rejects a pass while an applicable gate is failed', async () => {
    const { service } = harness();

    await expect(
      service.confirmPromotionReview(
        runId,
        reviewId,
        { status: 'passed' },
        'actor',
        meta,
      ),
    ).rejects.toThrow(/must be waived/i);
  });

  it('allows a pass after the gate is waived and stores the waiver', async () => {
    const { service } = harness();

    const result = await service.confirmPromotionReview(
      runId,
      reviewId,
      {
        status: 'passed',
        gateWaivers: [
          { gateKey: 'oos_trade_count', note: 'Small sample accepted' },
        ],
      },
      'actor',
      meta,
    );

    expect(result.status).toBe('passed');
    const values = db.updateBacktestPromotionReview.mock.calls[0]![1] as {
      results: { gateWaivers: Array<{ gateKey: string; waivedBy: string }> };
    };
    expect(values.results.gateWaivers).toEqual([
      expect.objectContaining({
        gateKey: 'oos_trade_count',
        waivedBy: 'actor',
      }),
    ]);
  });

  it('requires a note to waive the whole review', async () => {
    const { service } = harness();

    await expect(
      service.confirmPromotionReview(
        runId,
        reviewId,
        { status: 'waived' },
        'actor',
        meta,
      ),
    ).rejects.toThrow(/note is required/i);
  });

  it('requires a note to pass a reused holdout', async () => {
    const { service } = harness();
    db.getBacktestPromotionReview.mockResolvedValue({
      ...review,
      results: {
        ...review.results,
        gates: [],
        holdoutUsage: { priorHoldoutRuns: 1, reused: true },
      },
    });

    await expect(
      service.confirmPromotionReview(
        runId,
        reviewId,
        { status: 'passed' },
        'actor',
        meta,
      ),
    ).rejects.toThrow(/reuses a holdout/i);
  });
});

describe('cancelBacktest', () => {
  it('marks the run and job cancelled, removes the queue entry and audits it', async () => {
    const { service, queue } = harness();

    await service.cancel(runId, 'actor', meta);

    expect(db.cancelBacktestRun).toHaveBeenCalledWith(runId);
    expect(db.updateJobRun).toHaveBeenCalledWith(jobId, {
      status: 'cancelled',
      finishedAt: expect.any(Date),
    });
    expect(queue.remove).toHaveBeenCalledWith(jobId);
    expect(db.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'backtest.run.cancelled',
        entityId: runId,
      }),
    );
  });
});

describe('read endpoints', () => {
  it('maps list filters to the repository and returns an offset page', async () => {
    const { service } = harness();

    const result = await service.list({
      status: 'completed',
      mode: 'suite',
      strategyVersionId: versionId,
      from: '2022-01-01',
      to: '2026-09-30',
      limit: 10,
      offset: 5,
    });

    expect(db.listBacktestRuns).toHaveBeenCalledWith({
      statuses: ['completed'],
      modes: ['suite'],
      strategyVersionId: versionId,
      fromDate: '2022-01-01',
      toDate: '2026-09-30',
      limit: 10,
      offset: 5,
    });
    expect(result.page).toMatchObject({ mode: 'offset', limit: 10, offset: 5 });
  });

  it('maps summary filters to the repository', async () => {
    const { service } = harness();

    await service.summary({
      status: 'failed',
      mode: 'single',
      strategyVersionId: versionId,
      from: '2022-01-01',
      to: '2026-09-30',
    });

    expect(db.getBacktestRunSummary).toHaveBeenCalledWith({
      statuses: ['failed'],
      modes: ['single'],
      strategyVersionId: versionId,
      fromDate: '2022-01-01',
      toDate: '2026-09-30',
    });
  });

  it('lists instrument readiness for a suite-length range', async () => {
    const { service } = harness();

    const result = await service.instruments({
      fromDate: '2022-01-01',
      toDate: '2026-09-30',
    });

    expect(db.getTradingDaysInRange).toHaveBeenCalledWith(
      '2022-01-01',
      '2026-09-30',
    );
    expect(result.instruments).toEqual([
      expect.objectContaining({ symbol: 'RELIANCE', selectable: true }),
    ]);
    expect(result.eligibleCount).toBe(1);
    expect(result.index.symbol).toBe('NIFTY 50');
  });

  it('maps trade and intent filters to their repositories', async () => {
    const { service } = harness();
    db.listBacktestTrades.mockResolvedValue({ items: [], total: 0 });
    db.listBacktestOrderIntents.mockResolvedValue({ items: [], total: 0 });

    await service.trades(runId, {
      windowId,
      instrumentId: equityId,
      limit: 5,
      offset: 10,
    });
    expect(db.listBacktestTrades).toHaveBeenCalledWith({
      backtestRunId: runId,
      windowId,
      instrumentId: equityId,
      limit: 5,
      offset: 10,
    });

    await service.intents(runId, {
      status: 'unfilled',
      intentType: 'entry',
      limit: 5,
      offset: 10,
    });
    expect(db.listBacktestOrderIntents).toHaveBeenCalledWith({
      backtestRunId: runId,
      windowId: undefined,
      status: 'unfilled',
      intentType: 'entry',
      limit: 5,
      offset: 10,
    });
  });

  it('returns run-level metrics by default and one window when asked', async () => {
    const { service } = harness();
    db.listBacktestMetrics.mockResolvedValue([
      {
        windowId: null,
        metricKey: 'trade_count',
        metricValue: '3',
        metricUnit: 'count',
        metricGroup: 'activity',
      },
    ]);
    db.getBacktestWindowRowsWithMetrics.mockResolvedValue([
      {
        id: windowId,
        backtestRunId: runId,
        windowIndex: 0,
        windowType: 'custom',
        fromDate: '2026-09-01',
        toDate: '2026-09-30',
        parameters: {},
        summary: {},
        status: 'completed',
        error: null,
        startedAt: null,
        finishedAt: null,
        createdAt: new Date('2026-12-03T00:00:00.000Z'),
        metrics: [],
      },
    ]);

    const runLevel = await service.metrics(runId, {});
    expect(runLevel).toMatchObject({
      windowId: null,
      metrics: { trade_count: 3 },
    });

    const windowLevel = await service.metrics(runId, { windowId });
    expect(windowLevel.windowId).toBe(windowId);
  });
});

describe('RBAC', () => {
  const actor = {
    id: 'actor',
    email: 'operator@example.com',
    displayName: 'Operator',
    role: 'operator',
    sessionId: 'session-1',
  };

  it('rejects non-admin create, cancel and review confirmation', async () => {
    const controller = new BacktestsController({} as never);
    const request = {} as never;

    expect(() => controller.create(suiteBody, actor, request)).toThrow(
      /admin/i,
    );
    expect(() => controller.cancel(runId, actor, request)).toThrow(/admin/i);
    expect(() =>
      controller.confirmPromotionReview(
        runId,
        reviewId,
        { status: 'failed' },
        actor,
        request,
      ),
    ).toThrow(/admin/i);
  });
});
