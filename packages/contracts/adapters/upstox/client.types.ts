import type { ExternalApiCallContext, ExternalApiCallSink } from '../external-api.types.js';

export interface UpstoxInstrument {
  instrument_key: string;
  exchange_token?: string;
  trading_symbol?: string;
  name?: string;
  short_name?: string;
  isin?: string;
  exchange?: string;
  segment?: string;
  instrument_type?: string;
  lot_size?: number;
  tick_size?: number;
  freeze_quantity?: number;
  qty_multiplier?: number;
  security_type?: string;
  cas_eligible?: boolean;
}

export type UpstoxCandle = [
  timestamp: string,
  open: number,
  high: number,
  low: number,
  close: number,
  volume: number,
  openInterest?: number,
];

export interface UpstoxCandleResponse {
  status: string;
  data: { candles: UpstoxCandle[] };
}

export interface UpstoxHoliday {
  date: string;
  description: string;
  holiday_type: string;
  closed_exchanges: string[];
  open_exchanges: {
    exchange: string;
    start_time: number;
    end_time: number;
  }[];
}

export interface UpstoxMarketTiming {
  exchange: string;
  start_time: number;
  end_time: number;
}

export interface UpstoxErrorDetail {
  error_code?: string;
  message?: string;
  property_path?: string;
  invalid_value?: string;
}

export interface UpstoxErrorEnvelope {
  status: 'error';
  errors: UpstoxErrorDetail[];
}

export interface UpstoxClientOptions {
  baseUrl?: string;
  instrumentsUrl?: string;
  apiKey?: string;
  accessToken?: string;
  networkEnabled?: boolean;
  timeoutMs?: number;
  /** Receives one record per attempt; the recorder owns batching and persistence. */
  sink?: ExternalApiCallSink;
  context?: ExternalApiCallContext;
}

export type UpstoxErrorClass =
  | 'success'
  | 'contract'
  | 'request'
  | 'auth'
  | 'permission'
  | 'reference'
  | 'throttle'
  | 'transient';

export interface UpstoxErrorClassification {
  kind: UpstoxErrorClass;
  retryable: boolean;
  errorCode: string | null;
  retryAfterSeconds: number | null;
  message: string;
}

export interface CandleRequest {
  instrumentKey: string;
  from: string;
  to: string;
  unit?: 'minutes' | 'hours' | 'days' | 'weeks' | 'months';
  interval?: number;
  timeoutMs?: number;
  /** Resolved instrument, recorded with the call when the caller knows it. */
  instrumentId?: string | null;
}

/**
 * Read-only Upstox client for R1/R2.
 *
 * There is deliberately no order, modify or cancel method. The API has no
 * order route and the worker has no execution processor, so even a
 * misconfiguration cannot reach a broker write endpoint.
 */
