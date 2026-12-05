import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { QUEUES } from '@ai-trading/domain';
import { BacktestsController } from './backtests.controller.js';
import { BacktestsService } from './backtests.service.js';

@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.backtestExecution })],
  controllers: [BacktestsController],
  providers: [BacktestsService],
})
export class BacktestsModule {}
