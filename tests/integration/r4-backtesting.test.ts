import postgres from 'postgres';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ORB_CODE_REF } from '@ai-trading/domain';

const seedEnv = {
  email: 'integration@example.com',
  password: 'integration-password-123',
};

let container: StartedTestContainer;
let sql: postgres.Sql;
let databaseUrl: string;
let seededMarket: Awaited<ReturnType<typeof seedMarketDataInternal>> | null = null;

type JsonPayload = Parameters<postgres.Sql['json']>[0];

function minuteLabel(minute: number): string {
  const hours = Math.floor(minute / 60);
  const minutes = minute % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

interface CandleRow {
  instrument_id: string;
  candle_start: string;
  trading_date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  source_provider_id: string;
  is_final: boolean;
}

function buildCandles(input: {
  dates: string[];
  equities: { id: string; symbol: string }[];
  indexId: string;
  providerId: string;
}): CandleRow[] {
  const rows: CandleRow[] = [];
  let indexPrice = 20_000;
  for (const [dayIndex, date] of input.dates.entries()) {
    const breakout = dayIndex === 21;
    for (let minute = 0; minute < 375; minute += 1) {
      const label = minuteLabel(9 * 60 + 15 + minute);
      const start = new Date(`${date}T${label}:00.000+05:30`).toISOString();

      for (const equity of input.equities) {
        const isBreakoutBar =
          breakout && equity.symbol === 'RELIANCE' && label >= '09:30' && label <= '09:34';
        const isTargetBounce = breakout && equity.symbol === 'RELIANCE' && label === '09:35';
        rows.push({
          instrument_id: equity.id,
          candle_start: start,
          trading_date: date,
          open: isBreakoutBar ? 101 : isTargetBounce ? 101 : 100,
          high: isBreakoutBar ? 101.05 : isTargetBounce ? 102 : 100.05,
          low: isBreakoutBar ? 100.95 : isTargetBounce ? 101 : 99.95,
          close: isBreakoutBar ? 101 : isTargetBounce ? 101.5 : 100,
          volume: isBreakoutBar ? 1000 : isTargetBounce ? 1000 : 100,
          source_provider_id: input.providerId,
          is_final: true,
        });
      }

      rows.push({
        instrument_id: input.indexId,
        candle_start: start,
        trading_date: date,
        open: indexPrice,
        high: indexPrice + 0.5,
        low: indexPrice - 0.5,
        close: indexPrice,
        volume: 1000,
        source_provider_id: input.providerId,
        is_final: true,
      });
      indexPrice += 10;
    }
  }
  return rows;
}

function tracker() {
  return {
    enterStage: vi.fn<(jobRunId: string, stage: string) => void>(),
    progress: vi.fn<(jobRunId: string, stage: string, data: Record<string, unknown>) => void>(),
    completeStage:
      vi.fn<
        (jobRunId: string, stage: string, outcome?: string, data?: Record<string, unknown>) => void
      >(),
    warning: vi.fn<(jobRunId: string, stage: string, data: Record<string, unknown>) => void>(),
  };
}

beforeAll(async () => {
  container = await new GenericContainer('postgres:17-alpine')
    .withEnvironment({
      POSTGRES_USER: 'r4',
      POSTGRES_PASSWORD: 'r4',
      POSTGRES_DB: 'r4',
    })
    .withExposedPorts(5432)
    .withWaitStrategy(Wait.forListeningPorts())
    .withStartupTimeout(60_000)
    .start();

  databaseUrl = `postgresql://r4:r4@${container.getHost()}:${container.getMappedPort(5432)}/r4`;
  const { runMigrations } = await import('../../packages/database/migrate.js');
  await runMigrations(databaseUrl);
  process.env.DATABASE_URL = databaseUrl;
  const { seedDatabase } = await import('../../packages/database/seed.js');
  await seedDatabase(seedEnv);
  sql = postgres(databaseUrl, { max: 2, onnotice: () => undefined });
}, 120_000);

afterAll(async () => {
  await sql?.end({ timeout: 5 });
  const { closeDatabase } = await import('../../packages/database/client.js');
  await closeDatabase().catch(() => undefined);
  await container?.stop();
});

async function seedMarketDataInternal() {
  const { getSyncTargetEquities, getNifty50IndexInstruments } =
    await import('../../packages/database/index.js');
  const equities = (await getSyncTargetEquities()).filter((row) =>
    ['RELIANCE', 'HDFCBANK'].includes(row.symbol),
  );
  expect(equities).toHaveLength(2);
  const index = (await getNifty50IndexInstruments())[0]!;
  const [provider] = await sql<{ id: string }[]>`select id from providers where code = 'upstox'`;
  const dates = (
    await sql<{ trading_date: string }[]>`
      select tc.trading_date::text as trading_date
      from trading_calendar tc
      join exchanges e on e.id = tc.exchange_id
      where e.code = 'NSE' and tc.is_trading_day
        and (tc.session_open at time zone 'Asia/Kolkata')::time = '09:15:00'
        and (tc.session_close at time zone 'Asia/Kolkata')::time = '15:30:00'
        and tc.trading_date between '2026-09-01' and '2026-11-30'
      order by tc.trading_date
      limit 25
    `
  ).map((row) => row.trading_date);
  expect(dates).toHaveLength(25);

  const candles = buildCandles({
    dates,
    equities,
    indexId: index.id,
    providerId: provider!.id,
  });
  await sql`
    insert into market_candles_1m
      (instrument_id, candle_start, trading_date, open, high, low, close, volume,
       source_provider_id, is_final)
    select instrument_id, candle_start, trading_date, open, high, low, close, volume,
           source_provider_id, is_final
    from jsonb_to_recordset(${sql.json(candles as unknown as JsonPayload)}) as x(
      instrument_id uuid, candle_start timestamptz, trading_date date,
      open numeric, high numeric, low numeric, close numeric, volume numeric,
      source_provider_id uuid, is_final boolean)
  `;

  const coverage = dates.flatMap((date) =>
    [...equities.map((equity) => equity.id), index.id].map((instrumentId) => ({
      instrument_id: instrumentId,
      trading_date: date,
      expected_bars: 375,
      stored_bars: 375,
    })),
  );
  await sql`
    insert into instrument_day_coverage (instrument_id, trading_date, expected_bars, stored_bars)
    select instrument_id, trading_date, expected_bars, stored_bars
    from jsonb_to_recordset(${sql.json(coverage as unknown as JsonPayload)}) as x(
      instrument_id uuid, trading_date date, expected_bars int, stored_bars int)
    on conflict (instrument_id, trading_date) do update
      set expected_bars = excluded.expected_bars, stored_bars = excluded.stored_bars
  `;

  return { equities, index, dates };
}

async function seedMarketData() {
  if (!seededMarket) seededMarket = await seedMarketDataInternal();
  return seededMarket;
}

async function createService() {
  const { BacktestExecutionService } =
    await import('../../apps/worker/src/workers/backtest-execution/backtest-execution.service.js');
  const { StrategySessionDataService } =
    await import('../../apps/worker/src/workers/strategy-session-data/strategy-session-data.service.js');
  return new BacktestExecutionService(tracker() as never, new StrategySessionDataService());
}

async function runContext() {
  const [account] = await sql<{ id: string }[]>`select id from accounts limit 1`;
  const [user] = await sql<{ id: string }[]>`select id from users limit 1`;
  const [version] = await sql<{ id: string }[]>`
    select sv.id from strategy_versions sv
    join strategies s on s.id = sv.strategy_id
    where s.code = 'orb-15m' and sv.code_ref = ${ORB_CODE_REF}
  `;
  const [parameters] = await sql<{ id: string }[]>`
    select b.configuration_version_id as id
    from strategy_config_bindings b
    where b.strategy_version_id = ${version!.id} and b.role = 'parameters'
    limit 1
  `;
  const [risk] = await sql<{ id: string }[]>`
    select b.configuration_version_id as id
    from strategy_config_bindings b
    where b.strategy_version_id = ${version!.id} and b.role = 'risk'
    limit 1
  `;
  const [cost] = await sql<{ id: string }[]>`
    select b.configuration_version_id as id
    from strategy_config_bindings b
    where b.strategy_version_id = ${version!.id} and b.role = 'cost'
    limit 1
  `;
  const [slippage] = await sql<{ id: string }[]>`
    select b.configuration_version_id as id
    from strategy_config_bindings b
    where b.strategy_version_id = ${version!.id} and b.role = 'slippage'
    limit 1
  `;
  return {
    accountId: account!.id,
    userId: user!.id,
    versionId: version!.id,
    parametersId: parameters!.id,
    riskId: risk!.id,
    costId: cost!.id,
    slippageId: slippage!.id,
  };
}

describe('R4 backtest worker pipeline', () => {
  it('runs a single window, persists artifacts and is idempotent on a retry', async () => {
    const { equities, index, dates } = await seedMarketData();
    const context = await runContext();
    const { createBacktestRunWithJob } = await import('../../packages/database/index.js');
    const created = await createBacktestRunWithJob({
      strategyVersionId: context.versionId,
      configurationVersionId: context.parametersId,
      riskConfigurationVersionId: context.riskId,
      costModelConfigurationVersionId: context.costId,
      slippageModelConfigurationVersionId: context.slippageId,
      accountId: context.accountId,
      datasetFrom: dates[21]!,
      datasetTo: dates[22]!,
      initialCapital: '1000000.00',
      costModelVersion: 'nse-cash-intraday@1',
      slippageModelVersion: 'nse-cash-intraday@1',
      mode: 'single',
      suiteVersion: null,
      parameterHash: 'integration-parameter-hash',
      universe: {
        basis: 'current_constituents',
        marketInstrumentId: index.id,
        marketSymbol: index.symbol,
        instrumentIds: equities.map((equity) => equity.id),
        instrumentCount: equities.length,
      },
      parameters: { windowType: 'custom' },
      note: null,
      createdBy: context.userId,
      windows: [
        {
          windowIndex: 0,
          windowType: 'custom',
          fromDate: dates[21]!,
          toDate: dates[22]!,
          parameters: { slippageMultiplier: 1 },
        },
      ],
    });

    const service = await createService();
    await service.run('backtest-execution', {
      jobRunId: created.jobRun.id,
      backtestRunId: created.run.id,
    });

    const counts = async () => {
      const [row] = await sql<
        {
          trades: number;
          intents: number;
          equity: number;
          metrics: number;
          run_metrics: number;
        }[]
      >`
        select
          (select count(*)::int from backtest_trades where backtest_run_id = ${created.run.id}) as trades,
          (select count(*)::int from backtest_order_intents where backtest_run_id = ${created.run.id}) as intents,
          (select count(*)::int from backtest_equity_curve where backtest_run_id = ${created.run.id}) as equity,
          (select count(*)::int from backtest_metrics where backtest_run_id = ${created.run.id} and window_id is not null) as metrics,
          (select count(*)::int from backtest_metrics where backtest_run_id = ${created.run.id} and window_id is null) as run_metrics
      `;
      return row!;
    };

    const first = await counts();
    expect(first.trades).toBe(1);
    expect(first.intents).toBe(2);
    expect(first.equity).toBe(2);
    expect(first.metrics).toBeGreaterThan(0);
    expect(first.run_metrics).toBeGreaterThan(0);

    const [run] = await sql<{ status: string }[]>`
      select status from backtest_runs where id = ${created.run.id}
    `;
    expect(run?.status).toBe('completed');
    const [entry] = await sql<{ status: string; reason_code: string; fill_price: string }[]>`
      select status, reason_code, fill_price::text as fill_price
      from backtest_order_intents
      where backtest_run_id = ${created.run.id} and intent_type = 'entry'
    `;
    expect(entry).toMatchObject({ status: 'filled', reason_code: 'filled' });

    await service.run('backtest-execution', {
      jobRunId: created.jobRun.id,
      backtestRunId: created.run.id,
    });
    expect(await counts()).toEqual(first);
  }, 120_000);

  it('runs a suite with promotion reviews and a shortened preset', async () => {
    const { equities, index, dates } = await seedMarketData();
    const context = await runContext();
    const { createBacktestRunWithJob } = await import('../../packages/database/index.js');
    // The synthetic suite mirrors the R4 preset shape: three base windows, seven
    // contiguous walk-forward windows over validation+holdout, and one stress window.
    const windows = [
      { windowIndex: 0, windowType: 'development', fromDate: dates[0]!, toDate: dates[7]! },
      { windowIndex: 1, windowType: 'validation', fromDate: dates[8]!, toDate: dates[15]! },
      { windowIndex: 2, windowType: 'holdout', fromDate: dates[16]!, toDate: dates[24]! },
      { windowIndex: 3, windowType: 'walk_forward', fromDate: dates[8]!, toDate: dates[10]! },
      { windowIndex: 4, windowType: 'walk_forward', fromDate: dates[11]!, toDate: dates[13]! },
      { windowIndex: 5, windowType: 'walk_forward', fromDate: dates[14]!, toDate: dates[15]! },
      { windowIndex: 6, windowType: 'walk_forward', fromDate: dates[16]!, toDate: dates[18]! },
      { windowIndex: 7, windowType: 'walk_forward', fromDate: dates[19]!, toDate: dates[20]! },
      { windowIndex: 8, windowType: 'walk_forward', fromDate: dates[21]!, toDate: dates[22]! },
      { windowIndex: 9, windowType: 'walk_forward', fromDate: dates[23]!, toDate: dates[24]! },
      { windowIndex: 10, windowType: 'stress', fromDate: dates[16]!, toDate: dates[24]! },
    ].map((window) => ({
      ...window,
      parameters: { slippageMultiplier: window.windowType === 'stress' ? 1.5 : 1 },
    }));
    const created = await createBacktestRunWithJob({
      strategyVersionId: context.versionId,
      configurationVersionId: context.parametersId,
      riskConfigurationVersionId: context.riskId,
      costModelConfigurationVersionId: context.costId,
      slippageModelConfigurationVersionId: context.slippageId,
      accountId: context.accountId,
      datasetFrom: dates[0]!,
      datasetTo: dates[24]!,
      initialCapital: '1000000.00',
      costModelVersion: 'nse-cash-intraday@1',
      slippageModelVersion: 'nse-cash-intraday@1',
      mode: 'suite',
      suiteVersion: 'r4-2026-12',
      parameterHash: 'integration-suite-hash',
      universe: {
        basis: 'current_constituents',
        marketInstrumentId: index.id,
        marketSymbol: index.symbol,
        instrumentIds: equities.map((equity) => equity.id),
        instrumentCount: equities.length,
      },
      parameters: {},
      note: null,
      createdBy: context.userId,
      windows,
    });

    const service = await createService();
    await service.run('backtest-execution', {
      jobRunId: created.jobRun.id,
      backtestRunId: created.run.id,
    });

    const [run] = await sql<{ status: string }[]>`
      select status from backtest_runs where id = ${created.run.id}
    `;
    expect(run?.status).toBe('completed');

    const windowRows = await sql<{ window_type: string; status: string }[]>`
      select window_type, status from backtest_windows
      where backtest_run_id = ${created.run.id}
      order by window_index
    `;
    expect(windowRows).toHaveLength(11);
    expect(windowRows.filter((row) => row.window_type === 'walk_forward')).toHaveLength(7);
    expect(windowRows.every((row) => row.status === 'completed')).toBe(true);

    const reviews = await sql<{ review_type: string; status: string; results: unknown }[]>`
      select review_type, status, results from strategy_promotion_reviews
      where backtest_run_id = ${created.run.id}
      order by review_type
    `;
    expect(reviews).toHaveLength(5);
    expect(reviews.every((review) => review.status === 'draft')).toBe(true);
    expect(reviews.map((review) => review.review_type).sort()).toEqual([
      'development',
      'holdout',
      'stress',
      'validation',
      'walk_forward',
    ]);

    const holdout = reviews.find((review) => review.review_type === 'holdout');
    expect(holdout?.results).toMatchObject({
      recommendedStatus: 'failed',
      suiteVersion: 'r4-2026-12',
    });
  }, 180_000);

  it('cancels between days and keeps the completed artifacts', async () => {
    const { equities, index, dates } = await seedMarketData();
    const context = await runContext();
    const { createBacktestRunWithJob } = await import('../../packages/database/index.js');
    const created = await createBacktestRunWithJob({
      strategyVersionId: context.versionId,
      configurationVersionId: context.parametersId,
      riskConfigurationVersionId: context.riskId,
      costModelConfigurationVersionId: context.costId,
      slippageModelConfigurationVersionId: context.slippageId,
      accountId: context.accountId,
      datasetFrom: dates[21]!,
      datasetTo: dates[24]!,
      initialCapital: '1000000.00',
      costModelVersion: 'nse-cash-intraday@1',
      slippageModelVersion: 'nse-cash-intraday@1',
      mode: 'single',
      suiteVersion: null,
      parameterHash: 'integration-cancel-hash',
      universe: {
        basis: 'current_constituents',
        marketInstrumentId: index.id,
        marketSymbol: index.symbol,
        instrumentIds: equities.map((equity) => equity.id),
        instrumentCount: equities.length,
      },
      parameters: { windowType: 'custom' },
      note: null,
      createdBy: context.userId,
      windows: [
        {
          windowIndex: 0,
          windowType: 'custom',
          fromDate: dates[21]!,
          toDate: dates[24]!,
          parameters: { slippageMultiplier: 1 },
        },
      ],
    });

    const service = await createService();
    let checks = 0;
    vi.spyOn(
      service as unknown as { isCancelled: (runId: string) => Promise<boolean> },
      'isCancelled',
    ).mockImplementation(async () => {
      checks += 1;
      return checks > 2;
    });

    await service.run('backtest-execution', {
      jobRunId: created.jobRun.id,
      backtestRunId: created.run.id,
    });

    const [run] = await sql<{ status: string }[]>`
      select status from backtest_runs where id = ${created.run.id}
    `;
    expect(run?.status).toBe('cancelled');
    const [window] = await sql<{ status: string; error: { code?: string } | null }[]>`
      select status, error from backtest_windows where backtest_run_id = ${created.run.id}
    `;
    expect(window?.status).toBe('skipped');
    expect(window?.error?.code).toBe('cancelled');
    const [artifacts] = await sql<{ trades: number; equity: number }[]>`
      select
        (select count(*)::int from backtest_trades where backtest_run_id = ${created.run.id}) as trades,
        (select count(*)::int from backtest_equity_curve where backtest_run_id = ${created.run.id}) as equity
    `;
    expect(artifacts!.trades).toBeGreaterThan(0);
    expect(artifacts!.equity).toBe(2);
  }, 120_000);

  it('marks a failed window but keeps the other window readable', async () => {
    const { equities, index, dates } = await seedMarketData();
    const context = await runContext();
    const { createBacktestRunWithJob } = await import('../../packages/database/index.js');
    const created = await createBacktestRunWithJob({
      strategyVersionId: context.versionId,
      configurationVersionId: context.parametersId,
      riskConfigurationVersionId: context.riskId,
      costModelConfigurationVersionId: context.costId,
      slippageModelConfigurationVersionId: context.slippageId,
      accountId: context.accountId,
      datasetFrom: dates[0]!,
      datasetTo: dates[24]!,
      initialCapital: '1000000.00',
      costModelVersion: 'nse-cash-intraday@1',
      slippageModelVersion: 'nse-cash-intraday@1',
      mode: 'suite',
      suiteVersion: 'r4-2026-12',
      parameterHash: 'integration-failure-hash',
      universe: {
        basis: 'current_constituents',
        marketInstrumentId: index.id,
        marketSymbol: index.symbol,
        instrumentIds: equities.map((equity) => equity.id),
        instrumentCount: equities.length,
      },
      parameters: {},
      note: null,
      createdBy: context.userId,
      windows: [
        {
          windowIndex: 0,
          windowType: 'development',
          fromDate: dates[0]!,
          toDate: dates[7]!,
          parameters: { slippageMultiplier: 1 },
        },
        {
          windowIndex: 1,
          windowType: 'holdout',
          fromDate: dates[16]!,
          toDate: dates[24]!,
          parameters: { slippageMultiplier: 1 },
        },
      ],
    });

    const service = await createService();
    const state = service as unknown as {
      advanceWindowDay: (...args: unknown[]) => Promise<{ fills: number; unfilled: number }>;
    };
    const original = state.advanceWindowDay.bind(service);
    vi.spyOn(state, 'advanceWindowDay').mockImplementation(async (...args) => {
      const window = args[1] as { planned: { windowType: string } };
      if (window.planned.windowType === 'holdout') {
        throw new Error('synthetic window failure');
      }
      return original(...args);
    });

    await expect(
      service.run('backtest-execution', {
        jobRunId: created.jobRun.id,
        backtestRunId: created.run.id,
      }),
    ).rejects.toThrow(/window/i);

    const [run] = await sql<{ status: string; error: { message?: string } | null }[]>`
      select status, error from backtest_runs where id = ${created.run.id}
    `;
    expect(run?.status).toBe('failed');
    expect(run?.error?.message).toMatch(/window/i);
    const windows = await sql<{ window_type: string; status: string }[]>`
      select window_type, status from backtest_windows
      where backtest_run_id = ${created.run.id}
      order by window_index
    `;
    expect(windows.find((window) => window.window_type === 'development')?.status).toBe(
      'completed',
    );
    expect(windows.find((window) => window.window_type === 'holdout')?.status).toBe('failed');
  }, 120_000);
});
