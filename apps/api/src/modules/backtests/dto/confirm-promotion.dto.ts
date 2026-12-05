import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  PROMOTION_CONFIRMATION_STATUSES,
  PROMOTION_GATE_KEYS,
} from '@ai-trading/contracts/backtesting';
import type { PromotionGateKey } from '@ai-trading/contracts/backtesting';

export class PromotionGateWaiverDto {
  @ApiProperty({ enum: [...PROMOTION_GATE_KEYS] })
  @IsIn(PROMOTION_GATE_KEYS)
  gateKey!: PromotionGateKey;

  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  note!: string;
}

export class ConfirmPromotionReviewDto {
  @ApiProperty({ enum: [...PROMOTION_CONFIRMATION_STATUSES] })
  @IsIn(PROMOTION_CONFIRMATION_STATUSES)
  status!: 'passed' | 'failed' | 'waived';

  @ApiPropertyOptional({
    maxLength: 2000,
    description:
      'Required for waived, and for passed when holdout re-use was recorded.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @ApiPropertyOptional({
    type: [PromotionGateWaiverDto],
    description:
      'Named gates set aside with a written note. A waiver never renders as a pass.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PROMOTION_GATE_KEYS.length)
  @ValidateNested({ each: true })
  @Type(() => PromotionGateWaiverDto)
  gateWaivers?: PromotionGateWaiverDto[];
}
