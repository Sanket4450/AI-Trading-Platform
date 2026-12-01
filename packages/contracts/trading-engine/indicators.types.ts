import type { Bar } from '../domain/index.js';

export interface FiveMinuteBar extends Bar {
  readonly timeframe: '5m';
  /** True only when all five 1-minute bars are present and contiguous. */
  readonly complete: boolean;
  readonly minuteCount: number;
}

/**
 * Rolls 1-minute bars into IST five-minute bars. A partial group is returned as incomplete so
 * callers can skip the day instead of filling a bar.
 */
export interface VwapResult {
  readonly vwap: number | null;
  readonly volume: number;
}

/** Cumulative VWAP from the session open through the decision bar inclusive. */
