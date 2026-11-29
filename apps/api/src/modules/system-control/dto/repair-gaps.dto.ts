import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class RepairGapsDto {
  @ApiPropertyOptional({
    description:
      'Start of the sweep window. A coverage rebuild still covers the full target window.',
    example: '2022-01-01',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description: 'Force-refetch attempts per gap in this run.',
    minimum: 1,
    maximum: 5,
    default: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  attempts?: number;

  @ApiPropertyOptional({
    description: 'Rebuild coverage before the sweep so missing rows are visible.',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  rebuildCoverage?: boolean;

  @ApiPropertyOptional({
    description: 'Cursor trading date from a truncated run.',
    example: '2026-11-20',
  })
  @IsOptional()
  @IsDateString()
  afterTradingDate?: string;

  @ApiPropertyOptional({
    description: 'Cursor instrument id from a truncated run.',
    format: 'uuid',
  })
  @IsOptional()
  @IsUUID()
  afterInstrumentId?: string;
}
