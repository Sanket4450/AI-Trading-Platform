import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';
import { CREDENTIAL_TYPES } from '@ai-trading/contracts';

export class CreateCredentialDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  providerId!: string;

  @ApiProperty({ enum: [...CREDENTIAL_TYPES] })
  @IsIn(CREDENTIAL_TYPES)
  credentialType!: (typeof CREDENTIAL_TYPES)[number];

  @ApiProperty({
    minLength: 1,
    format: 'password',
    description: 'Plaintext value; encrypted before persistence.',
  })
  @IsString()
  @MinLength(1)
  value!: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  expiresAt?: string;
}
