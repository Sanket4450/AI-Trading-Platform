import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { QUEUES } from '@ai-trading/domain';
import { JobTrackingService } from '../../observability/job-tracking.service.js';
import { BacktestExecutionService } from './backtest-execution.service.js';

@Processor(QUEUES.backtestExecution, { concurrency: 1 })
export class BacktestExecutionProcessor extends WorkerHost {
  constructor(
    private readonly backtest: BacktestExecutionService,
    private readonly tracking: JobTrackingService,
  ) {
    super();
  }

  process(job: Job): Promise<unknown> {
    return this.tracking.run(job, () =>
      this.backtest.run(job.name, job.data as Record<string, unknown>),
    );
  }
}
