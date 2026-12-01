import { STATUS_MAP } from './order-status.constants.js';
import type { InternalOrderStatus } from './order-status.types.js';

export type { InternalOrderStatus };

/**
 * Upstox order statuses are lower-case, space-separated strings. Unknown
 * values are deliberately surfaced as `unknown` so the caller can raise a risk
 * event rather than guessing a terminal state.
 */
export function mapUpstoxOrderStatus(status: string): InternalOrderStatus {
  return STATUS_MAP[status.trim().toLowerCase()] ?? 'unknown';
}
