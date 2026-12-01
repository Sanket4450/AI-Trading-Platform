export interface RateLimitConfig {
  perSecond: number;
  perMinute: number;
  per30Minutes: number;
}

export interface RateLimitState {
  pausedUntil: number | null;
  availableSecond: number;
  availableMinute: number;
  available30Minutes: number;
}

/**
 * The provider budget is global to the account, not per worker process. The
 * production implementation is Redis-backed; this interface keeps the worker
 * and tests honest about the three windows.
 */
export interface RateLimiter {
  acquire(): Promise<void>;
  pause(milliseconds: number): Promise<void>;
  state(): Promise<RateLimitState>;
}

