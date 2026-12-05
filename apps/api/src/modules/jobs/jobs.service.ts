import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import {
  isQuantifiedStage,
  jobTypeOf,
  QUEUES,
  queueNameOf,
  stagesForJob,
} from '@ai-trading/domain';
import {
  cancelBacktestRunByJobRunId,
  cancelEvaluationRunByJobRunId,
  getAllJobRunEvents,
  getInstrument,
  getJobRun,
  getJobRunEventsPage,
  getJobRunSummary,
  getLatestJobRunEvent,
  listJobApiCalls,
  listTrackedJobRuns,
  recordAudit,
  summarizeExternalApiCalls,
  updateJobRun,
} from '@ai-trading/database';
import {
  PAGINATION_DEFAULT_LIMIT,
  type JobRunBroadcast,
} from '@ai-trading/domain';
import {
  filterFingerprint,
  parseTimestampCursor,
  readDirectionalCursor,
  readCursor,
} from '../../common/pagination/cursor.js';
import { backwardPage, forwardPage } from '../../common/pagination/page.js';
import {
  CLOSED_JOB_EVENT_TYPES,
  TERMINAL_JOB_STATUSES,
  type RequestMeta,
} from '@ai-trading/contracts';
import type { JobApiCallQueryDto } from './dto/job-api-call-query.dto.js';
import type { JobEventQueryDto } from './dto/job-event-query.dto.js';
import type { JobQueryDto } from './dto/job-query.dto.js';
import { createApiCallMapper } from '../api-calls/api-call.mapper.js';
import { JobEventsPublisher } from './jobs-events.publisher.js';
import type {
  JobEventRow as EventRow,
  JobRunRow as RunRow,
  TrackedJobListRow as ListRow,
} from '@ai-trading/database';

function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function durationOf(
  startedAt: Date | null,
  finishedAt: Date | null,
): number | null {
  if (!startedAt || !finishedAt) return null;
  return Math.max(0, finishedAt.getTime() - startedAt.getTime());
}

function mapEvent(event: EventRow) {
  return {
    id: event.id,
    occurredAt: event.occurredAt.toISOString(),
    stage: event.stage,
    type: event.type,
    data: recordOf(event.data),
  };
}

function progressOf(jobName: string, latest: EventRow | null) {
  if (!latest) return null;
  const stages = stagesForJob(jobName);
  const stageIndex = stages.indexOf(latest.stage);
  if (stageIndex < 0) return null;

  const data = recordOf(latest.data);
  const completed = latest.type === 'progress' ? Number(data.index ?? 0) : null;
  const total = latest.type === 'progress' ? Number(data.total ?? 0) : null;

  return {
    stage: latest.stage,
    stageIndex: stageIndex + 1,
    stageTotal: stages.length,
    completed: Number.isFinite(completed) ? completed : null,
    total: Number.isFinite(total) ? total : null,
  };
}

function mapRun(row: RunRow, latest: EventRow | null) {
  return {
    id: row.id,
    jobName: row.jobName,
    queueName: queueNameOf(row.jobName) ?? 'unknown',
    jobType: jobTypeOf(row.jobName) ?? 'ingestion',
    status: row.status,
    instrumentId: row.instrumentId,
    attempt: row.attempt,
    maxAttempts: row.maxAttempts,
    payload: recordOf(row.payload),
    result: row.result === null ? null : recordOf(row.result),
    error: row.error === null ? null : recordOf(row.error),
    durationMs: durationOf(row.startedAt, row.finishedAt),
    latestEvent: latest ? mapEvent(latest) : null,
    progress: progressOf(row.jobName, latest),
    createdAt: row.createdAt.toISOString(),
    startedAt: iso(row.startedAt),
    finishedAt: iso(row.finishedAt),
  };
}

function mapListRun(row: ListRow) {
  const latest: EventRow | null =
    row.latestEventId === null
      ? null
      : {
          id: row.latestEventId,
          jobRunId: row.id,
          stage: row.latestStage ?? 'prepare',
          type: row.latestType ?? 'entered',
          occurredAt: row.latestOccurredAt ?? row.createdAt,
          data: row.latestData ?? {},
        };

  return {
    id: row.id,
    jobName: row.jobName,
    queueName: queueNameOf(row.jobName) ?? 'unknown',
    jobType: jobTypeOf(row.jobName) ?? 'ingestion',
    status: row.status,
    instrumentId: row.instrumentId,
    attempt: row.attempt,
    maxAttempts: row.maxAttempts,
    payload: {},
    result: row.result === null ? null : recordOf(row.result),
    error: row.error === null ? null : recordOf(row.error),
    durationMs: durationOf(row.startedAt, row.finishedAt),
    latestEvent: latest ? mapEvent(latest) : null,
    progress: progressOf(row.jobName, latest),
    createdAt: row.createdAt.toISOString(),
    startedAt: iso(row.startedAt),
    finishedAt: iso(row.finishedAt),
  };
}

function broadcastOf(row: RunRow): JobRunBroadcast {
  return {
    id: row.id,
    jobName: row.jobName,
    queueName: queueNameOf(row.jobName) ?? 'unknown',
    status: row.status,
    instrumentId: row.instrumentId,
    attempt: row.attempt,
    maxAttempts: row.maxAttempts,
    createdAt: row.createdAt.toISOString(),
    startedAt: iso(row.startedAt),
    finishedAt: iso(row.finishedAt),
    result: row.result === null ? null : recordOf(row.result),
    error: row.error === null ? null : recordOf(row.error),
  };
}

/** Derives the fixed stage rail from the catalog plus the recorded facts. */
function deriveStages(run: RunRow, events: EventRow[]) {
  const terminal = TERMINAL_JOB_STATUSES.has(run.status);

  return stagesForJob(run.jobName).map((key) => {
    const stageEvents = events.filter((event) => event.stage === key);
    const entered =
      stageEvents.find((event) => event.type === 'entered') ?? null;
    const closed =
      [...stageEvents]
        .reverse()
        .find((event) => CLOSED_JOB_EVENT_TYPES.has(event.type)) ?? null;
    const progress =
      [...stageEvents].reverse().find((event) => event.type === 'progress') ??
      null;

    let status = 'pending';
    if (closed) {
      status = closed.type === 'completed' ? 'succeeded' : closed.type;
    } else if (entered) {
      status =
        run.status === 'failed' ? 'failed' : terminal ? 'skipped' : 'running';
    }

    const data = recordOf(closed?.data);
    const progressData = recordOf(progress?.data);

    return {
      key,
      status,
      quantified: isQuantifiedStage(run.jobName, key),
      completed:
        progressData.index === undefined ? null : Number(progressData.index),
      total:
        progressData.total === undefined ? null : Number(progressData.total),
      enteredAt: iso(entered?.occurredAt),
      completedAt: iso(closed?.occurredAt),
      durationMs: typeof data.durationMs === 'number' ? data.durationMs : null,
    };
  });
}

@Injectable()
export class JobsService {
  private readonly mapApiCall: ReturnType<typeof createApiCallMapper>;

  constructor(
    @InjectQueue(QUEUES.historicalData) private readonly historicalQueue: Queue,
    @InjectQueue(QUEUES.maintenance) private readonly maintenanceQueue: Queue,
    @InjectQueue(QUEUES.strategyEvaluation)
    private readonly strategyQueue: Queue,
    @InjectQueue(QUEUES.backtestExecution)
    private readonly backtestQueue: Queue,
    private readonly events: JobEventsPublisher,
    config: ConfigService,
  ) {
    this.mapApiCall = createApiCallMapper(config);
  }

  async list(query: JobQueryDto) {
    const fingerprint = filterFingerprint({
      scope: 'jobs',
      status: query.status ?? [],
      instrumentId: query.instrumentId ?? null,
      search: query.search ?? null,
    });
    const { after, before } = readDirectionalCursor(query, fingerprint);
    const limit = query.limit ?? PAGINATION_DEFAULT_LIMIT;

    const result = await listTrackedJobRuns({
      limit,
      status: query.status,
      instrumentId: query.instrumentId,
      search: query.search,
      after: after ? parseTimestampCursor(after) : undefined,
      before: before ? parseTimestampCursor(before) : undefined,
    });

    const items = result.items.map(mapListRun);
    const keyOf = (item: (typeof items)[number]) => item.createdAt;
    const idOf = (item: (typeof items)[number]) => item.id;

    if (before) {
      return backwardPage({
        items: items.reverse(),
        total: result.total,
        limit,
        hasExtra: result.hasExtra,
        fingerprint,
        keyOf,
        idOf,
      });
    }

    return forwardPage({
      items,
      total: result.total,
      limit,
      hasExtra: result.hasExtra,
      fingerprint,
      keyOf,
      idOf,
      hadAfter: Boolean(after),
    });
  }

  summary() {
    return getJobRunSummary();
  }

  async listEvents(id: string, query: JobEventQueryDto) {
    const run = await getJobRun(id);
    if (!run) throw new NotFoundException('Job not found');

    const fingerprint = filterFingerprint({
      scope: 'job-events',
      jobRunId: id,
    });
    const cursor = readCursor(query.after, fingerprint);
    const afterId = cursor ? Number(cursor.key) : undefined;
    if (afterId !== undefined && !Number.isInteger(afterId)) {
      throw new BadRequestException(
        'Pagination cursor has an invalid event id',
      );
    }
    const limit = query.limit ?? PAGINATION_DEFAULT_LIMIT;

    const result = await getJobRunEventsPage(id, { limit, afterId });
    const items = result.items.map(mapEvent);

    return forwardPage({
      items,
      total: result.total,
      limit,
      hasExtra: result.hasExtra,
      fingerprint,
      keyOf: (item) => String(item.id),
      idOf: (item) => String(item.id),
      hadAfter: Boolean(cursor),
    });
  }

  /**
   * One run's outbound calls, newest first. Method and URL are projected from the catalogue so
   * the browser never needs the endpoint templates.
   */
  async listApiCalls(id: string, query: JobApiCallQueryDto) {
    const run = await getJobRun(id);
    if (!run) throw new NotFoundException('Job not found');

    const fingerprint = filterFingerprint({
      scope: 'job-api-calls',
      jobRunId: id,
      outcomes: query.outcome ?? [],
      services: query.service ?? [],
    });
    const { after, before } = readDirectionalCursor(query, fingerprint);
    const afterId = after ? Number(after.key) : undefined;
    const beforeId = before ? Number(before.key) : undefined;
    if (afterId !== undefined && !Number.isInteger(afterId)) {
      throw new BadRequestException('Pagination cursor has an invalid call id');
    }
    if (beforeId !== undefined && !Number.isInteger(beforeId)) {
      throw new BadRequestException('Pagination cursor has an invalid call id');
    }
    const limit = query.limit ?? PAGINATION_DEFAULT_LIMIT;

    const [result, summary] = await Promise.all([
      listJobApiCalls({
        jobRunId: id,
        limit,
        afterId,
        beforeId,
        outcomes: query.outcome,
        services: query.service,
      }),
      summarizeExternalApiCalls({
        jobRunId: id,
        outcomes: query.outcome,
        services: query.service,
      }),
    ]);
    const items = result.items.map((row) => this.mapApiCall(row));

    const keyOf = (item: (typeof items)[number]) => String(item.id);
    const idOf = (item: (typeof items)[number]) => String(item.id);

    const page = before
      ? backwardPage({
          items,
          total: result.total,
          limit,
          hasExtra: result.hasExtra,
          fingerprint,
          keyOf,
          idOf,
        })
      : forwardPage({
          items,
          total: result.total,
          limit,
          hasExtra: result.hasExtra,
          fingerprint,
          keyOf,
          idOf,
          hadAfter: Boolean(after),
        });

    return { ...page, summary };
  }

  async detail(id: string) {
    const run = await getJobRun(id);
    if (!run) throw new NotFoundException('Job not found');
    const fingerprint = filterFingerprint({
      scope: 'job-events',
      jobRunId: id,
    });
    const [allEvents, latest, eventPage, instrument] = await Promise.all([
      getAllJobRunEvents(id),
      getLatestJobRunEvent(id),
      getJobRunEventsPage(id, { limit: PAGINATION_DEFAULT_LIMIT }),
      run.instrumentId
        ? getInstrument(run.instrumentId)
        : Promise.resolve(null),
    ]);
    const events = eventPage.items.map(mapEvent);

    return {
      run: mapRun(run, latest),
      instrument: instrument
        ? { symbol: instrument.tradingSymbol, name: instrument.name }
        : null,
      stages: deriveStages(run, allEvents),
      events,
      eventsPage: forwardPage({
        items: events,
        total: eventPage.total,
        limit: PAGINATION_DEFAULT_LIMIT,
        hasExtra: eventPage.hasExtra,
        fingerprint,
        keyOf: (item) => String(item.id),
        idOf: (item) => String(item.id),
        hadAfter: false,
      }).page,
      progress: progressOf(run.jobName, latest),
    };
  }

  async cancel(id: string, actorUserId: string, meta: RequestMeta) {
    const run = await getJobRun(id);
    if (!run) throw new NotFoundException('Job not found');
    if (TERMINAL_JOB_STATUSES.has(run.status)) return run;

    const updated = await updateJobRun(id, {
      status: 'cancelled',
      finishedAt: new Date(),
    });
    await cancelEvaluationRunByJobRunId(id);
    await cancelBacktestRunByJobRunId(id);
    if (updated) {
      this.events.publish({ type: 'run', run: broadcastOf(updated) });
    }

    const queueName = queueNameOf(run.jobName);
    const queue =
      queueName === QUEUES.maintenance
        ? this.maintenanceQueue
        : queueName === QUEUES.strategyEvaluation
          ? this.strategyQueue
          : queueName === QUEUES.backtestExecution
            ? this.backtestQueue
            : this.historicalQueue;
    await queue.remove(id).catch(() => undefined);

    await recordAudit({
      actorUserId,
      accountId: null,
      action: 'data.job_cancelled',
      entityType: 'job_run',
      entityId: id,
      beforeState: { status: run.status },
      afterState: { status: 'cancelled', jobName: run.jobName },
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return updated;
  }
}
