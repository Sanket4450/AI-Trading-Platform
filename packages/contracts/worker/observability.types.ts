/** BullMQ job projection used by the tracking wrapper. */
export type TrackedJob = {
  name: string;
  data: unknown;
  attemptsMade: number;
};

/** Row projection the external-API recorder broadcasts after a flush. */
export interface ApiCallBroadcastRow {
  id: number;
  jobRunId: string | null;
  instrumentId: string | null;
  startedAt: Date;
  latencyMs: number;
  service: string;
  operation: string;
  requestScope: unknown;
  statusCode: number | null;
  outcome: string;
  errorBody: string | null;
}
