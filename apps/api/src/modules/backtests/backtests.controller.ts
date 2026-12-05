import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/auth/current-user.decorator.js';
import { ErrorResponseDto } from '../../common/dto/error-response.dto.js';
import { requestMeta } from '../../common/http/request-meta.js';
import { ApiSessionAuth } from '../../common/swagger/api-session-auth.decorator.js';
import { BacktestsService } from './backtests.service.js';
import { CreateBacktestDto } from './dto/create-backtest.dto.js';
import { ConfirmPromotionReviewDto } from './dto/confirm-promotion.dto.js';
import {
  BacktestEquityQueryDto,
  BacktestInstrumentQueryDto,
  BacktestIntentQueryDto,
  BacktestMetricsQueryDto,
  BacktestRunQueryDto,
  BacktestTradeQueryDto,
  BacktestWindowQueryDto,
} from './dto/backtest-query.dto.js';
import {
  BacktestEquityPointDto,
  BacktestMetricsResponseDto,
  BacktestOrderIntentListResponseDto,
  BacktestPromotionReviewDto,
  BacktestRunDetailDto,
  BacktestRunListResponseDto,
  BacktestSummaryDto,
  BacktestTradeListResponseDto,
  BacktestWindowDto,
} from './dto/backtest-response.dto.js';
import { EvaluationInstrumentListResponseDto } from '../strategies/dto/evaluation-response.dto.js';

function assertAdmin(user: AuthenticatedUser): void {
  if (user.role !== 'admin') {
    throw new ForbiddenException('This operation requires the admin user role');
  }
}

@ApiTags('backtests')
@ApiSessionAuth()
@Controller('backtests')
export class BacktestsController {
  constructor(private readonly backtests: BacktestsService) {}

  @Post()
  @HttpCode(202)
  @ApiOperation({
    summary: 'Create and enqueue a single or suite backtest run (admin only)',
    description:
      'Pins the strategy version and parameter, risk, cost and slippage configurations, validates coverage, persists planned windows and enqueues `backtest-execution`.',
  })
  @ApiAcceptedResponse({ type: BacktestRunDetailDto })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'Requires the admin user role',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Strategy or version not found',
  })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'An active run already exists',
  })
  @ApiUnprocessableEntityResponse({
    type: ErrorResponseDto,
    description:
      'Version not runnable, configuration invalid, coverage or account missing',
  })
  create(
    @Body() body: CreateBacktestDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    assertAdmin(user);
    return this.backtests.create(body, user.id, requestMeta(request));
  }

  @Get()
  @ApiOperation({ summary: 'List backtest runs' })
  @ApiOkResponse({ type: BacktestRunListResponseDto })
  list(@Query() query: BacktestRunQueryDto) {
    return this.backtests.list(query);
  }

  @Get('summary')
  @ApiOperation({
    summary: 'Summarise the filtered backtest runs by status and mode',
  })
  @ApiOkResponse({ type: BacktestSummaryDto })
  summary(@Query() query: BacktestRunQueryDto) {
    return this.backtests.summary(query);
  }

  @Get('instruments')
  @ApiOperation({
    summary: 'List sync-target equities with range coverage readiness',
    description:
      'Uses the backtest range limits rather than the shorter research-evaluation window. Classified provider omissions are exempt; every other missing or partial day blocks the instrument.',
  })
  @ApiOkResponse({ type: EvaluationInstrumentListResponseDto })
  @ApiUnprocessableEntityResponse({
    type: ErrorResponseDto,
    description: 'The range is outside the loaded NSE calendar',
  })
  instruments(@Query() query: BacktestInstrumentQueryDto) {
    return this.backtests.instruments(query);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Return one backtest run with pinned configs, universe, windows and metrics',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: BacktestRunDetailDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Run not found' })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.backtests.detail(id);
  }

  @Get(':id/windows')
  @ApiOperation({
    summary: 'List backtest windows with status, summary and metrics',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: BacktestWindowDto, isArray: true })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Run not found' })
  windows(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: BacktestWindowQueryDto,
  ) {
    return this.backtests.windows(id, query);
  }

  @Get(':id/trades')
  @ApiOperation({ summary: 'List closed simulated trades' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: BacktestTradeListResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Run not found' })
  trades(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: BacktestTradeQueryDto,
  ) {
    return this.backtests.trades(id, query);
  }

  @Get(':id/intents')
  @ApiOperation({
    summary: 'List simulated order intents, including unfilled entries',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: BacktestOrderIntentListResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Run not found' })
  intents(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: BacktestIntentQueryDto,
  ) {
    return this.backtests.intents(id, query);
  }

  @Get(':id/equity')
  @ApiOperation({
    summary: 'List stored equity points, optionally for one window',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: BacktestEquityPointDto, isArray: true })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Run or window not found',
  })
  equity(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: BacktestEquityQueryDto,
  ) {
    return this.backtests.equity(id, query);
  }

  @Get(':id/metrics')
  @ApiOperation({
    summary: 'Return metrics as a keyed map plus ordered rows',
    description:
      'Omit `windowId` for the run-level summary; supply it for one window. Missing metrics are absent, never invented.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: BacktestMetricsResponseDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Run or window not found',
  })
  metrics(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: BacktestMetricsQueryDto,
  ) {
    return this.backtests.metrics(id, query);
  }

  @Get(':id/promotion-reviews')
  @ApiOperation({ summary: 'List promotion gate reviews for one run' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: BacktestPromotionReviewDto, isArray: true })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Run not found' })
  promotionReviews(@Param('id', ParseUUIDPipe) id: string) {
    return this.backtests.promotionReviews(id);
  }

  @Patch(':id/promotion-reviews/:reviewId')
  @ApiOperation({
    summary: 'Confirm a promotion review (admin only)',
    description:
      'Sets passed/failed/waived with a note. A failed or blocked gate must be waived before the review can pass; a waiver never renders as a pass.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiParam({ name: 'reviewId', format: 'uuid' })
  @ApiOkResponse({ type: BacktestPromotionReviewDto })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'Requires the admin user role',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Run or review not found',
  })
  @ApiUnprocessableEntityResponse({
    type: ErrorResponseDto,
    description:
      'Note missing, gate not waived, or gate not part of the review',
  })
  confirmPromotionReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() body: ConfirmPromotionReviewDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    assertAdmin(user);
    return this.backtests.confirmPromotionReview(
      id,
      reviewId,
      body,
      user.id,
      requestMeta(request),
    );
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancel a queued or running backtest run (admin only)',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: BacktestRunDetailDto })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'Requires the admin user role',
  })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Run not found' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    assertAdmin(user);
    return this.backtests.cancel(id, user.id, requestMeta(request));
  }
}
