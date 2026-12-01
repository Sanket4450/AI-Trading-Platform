import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional } from 'class-validator';
import { BINDING_ROLES } from '@ai-trading/contracts';

export class EffectiveConfigQueryDto {
  @ApiPropertyOptional({
    enum: [...BINDING_ROLES],
    default: 'parameters',
  })
  @IsOptional()
  @IsIn(BINDING_ROLES)
  role?: (typeof BINDING_ROLES)[number];

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    description: 'Effective timestamp; defaults to now.',
  })
  @IsOptional()
  @IsISO8601()
  at?: string;
}
