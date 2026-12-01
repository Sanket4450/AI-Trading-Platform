import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { OffsetQueryDto } from '../../../common/pagination/pagination.dto.js';
import { CONFIGURATION_TYPES } from '@ai-trading/contracts';

export class ListConfigurationDto extends OffsetQueryDto {
  @ApiPropertyOptional({ enum: [...CONFIGURATION_TYPES] })
  @IsOptional()
  @IsIn(CONFIGURATION_TYPES)
  configType?: string;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  scopeKey?: string;
}
