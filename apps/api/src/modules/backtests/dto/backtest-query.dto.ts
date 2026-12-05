import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsUUID } from 'class-validator';
import { OffsetQueryDto } from '../../../common/pagination/pagination.dto.js';
import {
  BACKTEST_ORDER_INTENT_STATUSES,
  BACKTEST_ORDER_INTENT_TYPES,
  BACKTEST_RUN_MODES,
  BACKTEST_RUN_STATUSES,
} from '@ai-trading/contracts/backtesting';

export class BacktestRunQueryDto extends OffsetQueryDto {
  @ApiPropertyOptional({ enum: [...BACKTEST_RUN_STATUSES] })
  @IsOptional()
  @IsIn(BACKTEST_RUN_STATUSES)
  status?: string;

  @ApiPropertyOptional({ enum: [...BACKTEST_RUN_MODES] })
  @IsOptional()
  @IsIn(BACKTEST_RUN_MODES)
  mode?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Restrict to one strategy version.',
  })
  @IsOptional()
  @IsUUID()
  strategyVersionId?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    description: 'Runs whose dataset starts on or after this date.',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    description: 'Runs whose dataset ends on or before this date.',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class BacktestWindowQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  windowId?: string;
}

export class BacktestInstrumentQueryDto {
  @ApiProperty({ type: String, format: 'date', example: '2022-01-01' })
  @IsDateString()
  fromDate!: string;

  @ApiProperty({ type: String, format: 'date', example: '2026-09-30' })
  @IsDateString()
  toDate!: string;
}

export class BacktestTradeQueryDto extends OffsetQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  windowId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  instrumentId?: string;
}

export class BacktestIntentQueryDto extends OffsetQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  windowId?: string;

  @ApiPropertyOptional({ enum: [...BACKTEST_ORDER_INTENT_STATUSES] })
  @IsOptional()
  @IsIn(BACKTEST_ORDER_INTENT_STATUSES)
  status?: string;

  @ApiPropertyOptional({ enum: [...BACKTEST_ORDER_INTENT_TYPES] })
  @IsOptional()
  @IsIn(BACKTEST_ORDER_INTENT_TYPES)
  intentType?: string;
}

export class BacktestEquityQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  windowId?: string;
}

export class BacktestMetricsQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'A window id returns that window; omitted returns the run-level summary.',
  })
  @IsOptional()
  @IsUUID()
  windowId?: string;
}
