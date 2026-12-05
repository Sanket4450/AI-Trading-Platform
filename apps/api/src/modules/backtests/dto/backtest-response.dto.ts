import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '../../../common/pagination/pagination.dto.js';

export class BacktestErrorDto {
  @ApiProperty()
  code!: string;

  @ApiProperty()
  message!: string;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    required: false,
  })
  day?: string;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    required: false,
  })
  windowId?: string;
}

export class BacktestConfigurationSnapshotDto {
  @ApiProperty({ format: 'uuid' })
  configurationVersionId!: string;

  @ApiProperty()
  configType!: string;

  @ApiProperty()
  scopeKey!: string;

  @ApiProperty()
  version!: number;

  @ApiProperty()
  payloadHash!: string;
}

export class BacktestRunConfigurationsDto {
  @ApiProperty({ type: BacktestConfigurationSnapshotDto })
  parameters!: BacktestConfigurationSnapshotDto;

  @ApiProperty({ type: BacktestConfigurationSnapshotDto, nullable: true })
  risk!: BacktestConfigurationSnapshotDto | null;

  @ApiProperty({ type: BacktestConfigurationSnapshotDto, nullable: true })
  cost!: BacktestConfigurationSnapshotDto | null;

  @ApiProperty({ type: BacktestConfigurationSnapshotDto, nullable: true })
  slippage!: BacktestConfigurationSnapshotDto | null;
}

export class BacktestRunDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  strategyId!: string;

  @ApiProperty({ format: 'uuid' })
  strategyVersionId!: string;

  @ApiProperty({ example: 1 })
  version!: number;

  @ApiProperty({ example: 'opening-range-breakout@1.0.0' })
  codeRef!: string;

  @ApiProperty({ format: 'uuid' })
  configurationVersionId!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  riskConfigurationVersionId!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  costModelConfigurationVersionId!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  slippageModelConfigurationVersionId!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  accountId!: string | null;

  @ApiProperty({ type: String, format: 'date' })
  datasetFrom!: string;

  @ApiProperty({ type: String, format: 'date' })
  datasetTo!: string;

  @ApiProperty({ example: '1000000.00' })
  initialCapital!: string;

  @ApiProperty({ example: 'nse-cash-intraday@1' })
  costModelVersion!: string;

  @ApiProperty({ example: 'nse-cash-intraday@1' })
  slippageModelVersion!: string;

  @ApiProperty({ enum: ['single', 'suite'] })
  mode!: string;

  @ApiProperty({ type: String, nullable: true })
  suiteVersion!: string | null;

  @ApiProperty({
    enum: ['queued', 'running', 'completed', 'failed', 'cancelled'],
  })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  parameterHash!: string | null;

  @ApiProperty({ type: Object, additionalProperties: true })
  universe!: Record<string, unknown>;

  @ApiProperty({ type: Object, additionalProperties: true })
  parameters!: Record<string, unknown>;

  @ApiProperty({ type: BacktestErrorDto, nullable: true })
  error!: BacktestErrorDto | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  startedAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  finishedAt!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  jobRunId!: string | null;

  @ApiProperty({ required: false })
  windowsTotal?: number;

  @ApiProperty({ required: false })
  windowsCompleted?: number;
}

export class BacktestMetricRowDto {
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  windowId!: string | null;

  @ApiProperty()
  key!: string;

  @ApiProperty({ type: Number, nullable: true })
  value!: number | null;

  @ApiProperty()
  unit!: string;

  @ApiProperty()
  group!: string;
}

export class BacktestMetricsResponseDto {
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  windowId!: string | null;

  @ApiProperty({ type: Object, additionalProperties: true })
  metrics!: Record<string, number | null>;

  @ApiProperty({ type: [BacktestMetricRowDto] })
  rows!: BacktestMetricRowDto[];
}

export class BacktestWindowDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  backtestRunId!: string;

  @ApiProperty()
  windowIndex!: number;

  @ApiProperty({
    enum: [
      'development',
      'validation',
      'holdout',
      'walk_forward',
      'stress',
      'custom',
    ],
  })
  windowType!: string;

  @ApiProperty({ type: String, format: 'date' })
  fromDate!: string;

  @ApiProperty({ type: String, format: 'date' })
  toDate!: string;

  @ApiProperty({
    enum: ['queued', 'running', 'completed', 'failed', 'skipped'],
  })
  status!: string;

  @ApiProperty({ type: Object, additionalProperties: true })
  parameters!: Record<string, unknown>;

  @ApiProperty({ type: Object, additionalProperties: true })
  summary!: Record<string, unknown>;

  @ApiProperty({ type: BacktestErrorDto, nullable: true })
  error!: BacktestErrorDto | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  startedAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  finishedAt!: string | null;

  @ApiProperty({ type: Object, additionalProperties: true })
  metrics!: Record<string, number | null>;
}

export class BacktestRunDetailDto extends BacktestRunDto {
  @ApiProperty()
  strategyCode!: string;

  @ApiProperty()
  strategyName!: string;

  @ApiProperty()
  parameterVersion!: number;

  @ApiProperty({ type: Number, nullable: true })
  riskVersion!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  costModelConfigVersion!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  slippageModelConfigVersion!: number | null;

  @ApiProperty({ type: BacktestRunConfigurationsDto })
  configurations!: BacktestRunConfigurationsDto;

  @ApiProperty({ type: Object, additionalProperties: true, nullable: true })
  universeSnapshot!: Record<string, unknown> | null;

  @ApiProperty({ type: [BacktestWindowDto] })
  windows!: BacktestWindowDto[];

  @ApiProperty({ type: Object, additionalProperties: true })
  summaryMetrics!: Record<string, number | null>;
}

export class BacktestRunListResponseDto {
  @ApiProperty({ type: [BacktestRunDto] })
  items!: BacktestRunDto[];

  @ApiProperty({ type: PaginationMetaDto })
  page!: PaginationMetaDto;
}

export class BacktestTradeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  backtestRunId!: string;

  @ApiProperty({ format: 'uuid' })
  windowId!: string;

  @ApiProperty()
  windowType!: string;

  @ApiProperty({ format: 'uuid' })
  instrumentId!: string;

  @ApiProperty({ example: 'RELIANCE' })
  symbol!: string;

  @ApiProperty({ enum: ['long', 'short'] })
  direction!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  entryAt!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  exitAt!: string;

  @ApiProperty()
  quantity!: number;

  @ApiProperty()
  entryPrice!: number;

  @ApiProperty()
  exitPrice!: number;

  @ApiProperty()
  grossPnl!: number;

  @ApiProperty()
  costsTotal!: number;

  @ApiProperty({ type: Object, additionalProperties: true })
  costs!: Record<string, unknown>;

  @ApiProperty({ type: Number, nullable: true })
  entrySlippageTicks!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  exitSlippageTicks!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  initialStop!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  target!: number | null;

  @ApiProperty()
  exitReason!: string;
}

export class BacktestTradeListResponseDto {
  @ApiProperty({ type: [BacktestTradeDto] })
  items!: BacktestTradeDto[];

  @ApiProperty({ type: PaginationMetaDto })
  page!: PaginationMetaDto;
}

export class BacktestOrderIntentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  backtestRunId!: string;

  @ApiProperty({ format: 'uuid' })
  windowId!: string;

  @ApiProperty()
  windowType!: string;

  @ApiProperty({ format: 'uuid' })
  instrumentId!: string;

  @ApiProperty({ example: 'RELIANCE' })
  symbol!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  tradeId!: string | null;

  @ApiProperty({ enum: ['entry', 'stop', 'target', 'eod'] })
  intentType!: string;

  @ApiProperty({ enum: ['buy', 'sell'] })
  side!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  requestedAt!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  candleStart!: string;

  @ApiProperty({ type: Number, nullable: true })
  limitPrice!: number | null;

  @ApiProperty()
  quantity!: number;

  @ApiProperty({ enum: ['filled', 'unfilled', 'cancelled', 'rejected'] })
  status!: string;

  @ApiProperty()
  reasonCode!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  resolvedAt!: string | null;

  @ApiProperty({ type: Number, nullable: true })
  fillPrice!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  slippageTicks!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  spreadTicks!: number | null;
}

export class BacktestOrderIntentListResponseDto {
  @ApiProperty({ type: [BacktestOrderIntentDto] })
  items!: BacktestOrderIntentDto[];

  @ApiProperty({ type: PaginationMetaDto })
  page!: PaginationMetaDto;
}

export class BacktestEquityPointDto {
  @ApiProperty({ format: 'uuid' })
  windowId!: string;

  @ApiProperty({ type: String, format: 'date' })
  curveDate!: string;

  @ApiProperty()
  equity!: number;

  @ApiProperty()
  cash!: number;

  @ApiProperty()
  openPnl!: number;

  @ApiProperty()
  drawdownPct!: number;

  @ApiProperty({ type: Number, nullable: true })
  exposure!: number | null;
}

export class BacktestPromotionReviewDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  strategyVersionId!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  backtestRunId!: string | null;

  @ApiProperty({
    enum: ['development', 'validation', 'holdout', 'walk_forward', 'stress'],
  })
  reviewType!: string;

  @ApiProperty({ enum: ['draft', 'passed', 'failed', 'waived'] })
  status!: string;

  @ApiProperty({ type: Object, additionalProperties: true })
  thresholds!: Record<string, unknown>;

  @ApiProperty({ type: Object, additionalProperties: true })
  results!: Record<string, unknown>;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  reviewedBy!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  reviewedAt!: string | null;

  @ApiProperty({ type: String, nullable: true })
  notes!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;
}

export class BacktestSummaryDto {
  @ApiProperty()
  total!: number;

  @ApiProperty()
  queued!: number;

  @ApiProperty()
  running!: number;

  @ApiProperty()
  completed!: number;

  @ApiProperty()
  failed!: number;

  @ApiProperty()
  cancelled!: number;

  @ApiProperty()
  completed24h!: number;

  @ApiProperty()
  failed24h!: number;

  @ApiProperty()
  cancelled24h!: number;

  @ApiProperty()
  single!: number;

  @ApiProperty()
  suite!: number;
}
