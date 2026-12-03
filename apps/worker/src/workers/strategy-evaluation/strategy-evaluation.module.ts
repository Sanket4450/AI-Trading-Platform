import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { QUEUES } from '@ai-trading/domain';
import { JobObservabilityModule } from '../../observability/observability.module.js';
import { StrategySessionDataService } from '../strategy-session-data/strategy-session-data.service.js';
import { StrategyEvaluationProcessor } from './strategy-evaluation.processor.js';
import { StrategyEvaluationService } from './strategy-evaluation.service.js';

@Module({
  imports: [
    BullModule.registerQueue({ name: QUEUES.strategyEvaluation }),
    JobObservabilityModule,
  ],
  providers: [
    StrategySessionDataService,
    StrategyEvaluationService,
    StrategyEvaluationProcessor,
  ],
})
export class StrategyEvaluationModule {}
