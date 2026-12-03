import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { QUEUES } from '@ai-trading/domain';
import { JobObservabilityModule } from '../../observability/observability.module.js';
import { StrategySessionDataService } from '../strategy-session-data/strategy-session-data.service.js';
import { BacktestExecutionProcessor } from './backtest-execution.processor.js';
import { BacktestExecutionService } from './backtest-execution.service.js';

@Module({
  imports: [
    BullModule.registerQueue({ name: QUEUES.backtestExecution }),
    JobObservabilityModule,
  ],
  providers: [
    StrategySessionDataService,
    BacktestExecutionService,
    BacktestExecutionProcessor,
  ],
})
export class BacktestExecutionModule {}
