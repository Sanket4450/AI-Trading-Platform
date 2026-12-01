/**
 * Timeline and run context share one height band so the two cards always line up.
 */
export const JOB_PANEL_MIN_HEIGHT_PX = 320;
export const JOB_PANEL_MAX_HEIGHT_PX = 560;

/** Single panel height band shared by the timeline and run context. */
export const JOB_PANEL_HEIGHT = {
  minHeight: JOB_PANEL_MIN_HEIGHT_PX,
  maxHeight: JOB_PANEL_MAX_HEIGHT_PX,
};

/** First events rendered before the operator asks for the full history. */
export const TIMELINE_EVENT_WINDOW = 20;

/** Socket.IO namespace that pushes job updates to the dashboard. */
export const JOBS_SOCKET_NAMESPACE = '/jobs';

/** Filter options shared by the job ledger and its live view. */
export const JOB_STATUS_OPTIONS = [
  { value: 'queued', label: 'Queued' },
  { value: 'running', label: 'Running' },
  { value: 'succeeded', label: 'Succeeded' },
  { value: 'failed', label: 'Failed' },
  { value: 'partially_failed', label: 'Partially failed' },
  { value: 'cancelled', label: 'Cancelled' },
] as const;

/** Live refresh cadence for the provider-call table. */
export const API_CALLS_LIVE_REFRESH_MS = 800;
