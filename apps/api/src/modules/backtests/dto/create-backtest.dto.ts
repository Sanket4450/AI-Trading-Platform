import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  BACKTEST_MAX_INSTRUMENTS,
  BACKTEST_RUN_MODES,
  BACKTEST_SINGLE_WINDOW_TYPES,
} from '@ai-trading/contracts/backtesting';

export class CreateBacktestDto {
  @ApiProperty({
    enum: [...BACKTEST_RUN_MODES],
    description:
      'A suite uses the fixed R4 preset; a single run creates one window.',
  })
  @IsIn(BACKTEST_RUN_MODES)
  mode!: 'single' | 'suite';

  @ApiProperty({
    format: 'uuid',
    description: 'Runnable strategy version to pin.',
  })
  @IsUUID()
  strategyVersionId!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Explicit parameter configuration version; defaults to the effective binding.',
  })
  @IsOptional()
  @IsUUID()
  configurationVersionId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Explicit risk configuration version; defaults to the effective binding.',
  })
  @IsOptional()
  @IsUUID()
  riskConfigurationVersionId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Explicit cost model configuration version; defaults to the effective binding.',
  })
  @IsOptional()
  @IsUUID()
  costModelConfigurationVersionId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Explicit slippage model configuration version; defaults to the effective binding.',
  })
  @IsOptional()
  @IsUUID()
  slippageModelConfigurationVersionId?: string;

  @ApiProperty({
    example: 1000000,
    minimum: 0.01,
    description: 'Capital restored at the start of every window.',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  initialCapital!: number;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    maxItems: BACKTEST_MAX_INSTRUMENTS,
    description:
      'Optional subset of fully covered sync-target equities; defaults to every eligible equity.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(BACKTEST_MAX_INSTRUMENTS)
  @IsUUID(undefined, { each: true })
  instrumentIds?: string[];

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    description: 'Required for a single run; forbidden for a suite run.',
  })
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    description: 'Required for a single run; forbidden for a suite run.',
  })
  @IsOptional()
  @IsDateString()
  toDate?: string;

  @ApiPropertyOptional({
    enum: [...BACKTEST_SINGLE_WINDOW_TYPES],
    description:
      'Required for a single run; preset types must match the suite range exactly.',
  })
  @IsOptional()
  @IsIn(BACKTEST_SINGLE_WINDOW_TYPES)
  windowType?: 'development' | 'validation' | 'holdout' | 'custom';

  @ApiPropertyOptional({
    maxLength: 160,
    description: 'Optional run name; the server derives one when absent.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 10,
    description:
      'Custom single runs only; the suite stress window is fixed at 1.5.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(10)
  stressSlippageMultiplier?: number;
}
