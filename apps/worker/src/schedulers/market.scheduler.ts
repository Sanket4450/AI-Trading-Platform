import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Cron } from '@nestjs/schedule';
import type { Queue } from 'bullmq';
import { QUEUES } from '@ai-trading/domain';
import { istToday } from '@ai-trading/market-data';
import {
  createJobRun,
  deleteJobRun,
  getTradingCalendarRow,
} from '@ai-trading/database';

@Injectable()
export class MarketScheduler {
  private readonly logger = new Logger(MarketScheduler.name);

  constructor(
    private readonly config: ConfigService,
    @InjectQueue(QUEUES.historicalData) private readonly historicalQueue: Queue,
    @InjectQueue(QUEUES.maintenance) private readonly maintenanceQueue: Queue,
  ) {}

  private get enabled(): boolean {
    return (
      this.config.get<boolean | string>('WORKER_SCHEDULES_ENABLED', true) ===
        true || this.config.get<string>('WORKER_SCHEDULES_ENABLED') === 'true'
    );
  }

  private async isTradingDay(): Promise<boolean> {
    const today = istToday();
    const row = await getTradingCalendarRow(today);
    return Boolean(row?.is_trading_day);
  }

  @Cron('0 8 * * 1-5', { timeZone: 'Asia/Kolkata' })
  async preMarketInstrumentSync(): Promise<void> {
    if (!this.enabled) return;
    await this.enqueue(this.historicalQueue, 'instrument-sync', {
      source: 'schedule',
    });
  }

  @Cron('5 8 * * 1-5', { timeZone: 'Asia/Kolkata' })
  async preMarketCalendarSync(): Promise<void> {
    if (!this.enabled) return;
    await this.enqueue(this.historicalQueue, 'calendar-sync', {
      source: 'schedule',
    });
  }

  @Cron('15 8 * * 1-5', { timeZone: 'Asia/Kolkata' })
  async historicalFinalize(): Promise<void> {
    if (!this.enabled || !(await this.isTradingDay())) return;
    await this.enqueue(
      this.historicalQueue,
      'historical-finalize',
      { source: 'schedule' },
      1,
    );
  }

  @Cron('30 8 * * 1-5', { timeZone: 'Asia/Kolkata' })
  async ingestionReconcile(): Promise<void> {
    if (!this.enabled) return;
    await this.enqueue(this.historicalQueue, 'ingestion-reconcile', {
      source: 'schedule',
    });
  }

  @Cron('0 16 * * 1-5', { timeZone: 'Asia/Kolkata' })
  async intradaySync(): Promise<void> {
    if (!this.enabled || !(await this.isTradingDay())) return;
    await this.enqueue(
      this.historicalQueue,
      'intraday-sync',
      { source: 'schedule' },
      1,
    );
  }

  @Cron('15 16 * * 1-5', { timeZone: 'Asia/Kolkata' })
  async coverageRecompute(): Promise<void> {
    if (!this.enabled || !(await this.isTradingDay())) return;
    await this.enqueue(this.historicalQueue, 'coverage-recompute', {
      source: 'schedule',
    });
  }

  @Cron('30 16 * * 1-5', { timeZone: 'Asia/Kolkata' })
  async qualityScan(): Promise<void> {
    if (!this.enabled || !(await this.isTradingDay())) return;
    await this.enqueue(this.historicalQueue, 'quality-scan', {
      source: 'schedule',
      days: 10,
    });
  }

  @Cron('0 18 * * 1-5', { timeZone: 'Asia/Kolkata' })
  async postMarketRefresh(): Promise<void> {
    if (!this.enabled) return;
    await this.enqueue(this.maintenanceQueue, 'refresh-materialized-view', {
      source: 'schedule',
    });
  }

  @Cron('0 9 * * 6', { timeZone: 'Asia/Kolkata' })
  async weeklyFullQualityScan(): Promise<void> {
    if (!this.enabled) return;
    await this.enqueue(this.historicalQueue, 'quality-scan', {
      source: 'schedule',
      full: true,
    });
  }

  /**
   * Full-history gap sweep. It force-refetches every stored short day once so a
   * transient omission is healed and an identical refetch becomes evidence of a
   * provider omission, instead of sitting unclassified forever.
   */
  @Cron('45 8 1 * *', { timeZone: 'Asia/Kolkata' })
  async monthlyGapRepair(): Promise<void> {
    if (!this.enabled) return;
    await this.enqueue(
      this.historicalQueue,
      'historical-finalize',
      {
        source: 'schedule',
        scope: 'full',
        rebuildCoverage: true,
        attempts: 3,
      },
      1,
    );
  }

  @Cron('0 8 1 * *', { timeZone: 'Asia/Kolkata' })
  async monthlyPartitionMaintenance(): Promise<void> {
    if (!this.enabled) return;
    await this.enqueue(this.maintenanceQueue, 'ensure-partitions', {
      source: 'schedule',
    });
  }

  private async enqueue(
    queue: Queue,
    jobName: string,
    payload: Record<string, unknown>,
    priority = 10,
  ): Promise<void> {
    const jobRun = await createJobRun({
      jobName,
      status: 'queued',
      payload,
      maxAttempts: 3,
    });

    try {
      await queue.add(
        jobName,
        { ...payload, jobRunId: jobRun.id },
        {
          jobId: jobRun.id,
          priority,
          attempts: 3,
          backoff: { type: 'exponential', delay: 10_000 },
          removeOnComplete: 200,
          removeOnFail: 500,
        },
      );
      this.logger.log(`Queued scheduled job ${jobName} (${jobRun.id})`);
    } catch (error) {
      await deleteJobRun(jobRun.id);
      this.logger.error(`Failed to queue ${jobName}: ${String(error)}`);
    }
  }
}
