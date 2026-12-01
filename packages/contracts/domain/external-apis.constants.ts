import type {
  ExternalApiOperationDefinition,
  ExternalApiScopePart,
  ExternalApiService,
} from './external-apis.types.js';

export const EXTERNAL_API_SERVICES = ['upstox', 'upstox-assets'] as const;

export const EXTERNAL_API_SCOPE_PARTS: ExternalApiScopePart[] = ['path', 'query', 'body'];

export const EXTERNAL_APIS = {
  upstox: {
    'historical-candle': {
      method: 'GET',
      endpoint: '/v3/historical-candle/:instrumentKey/:unit/:interval/:to/:from',
      baseUrlEnv: 'UPSTOX_BASE_URL',
      partitions: ['path'],
    },
    'intraday-candle': {
      method: 'GET',
      endpoint: '/v3/historical-candle/intraday/:instrumentKey/:unit/:interval',
      baseUrlEnv: 'UPSTOX_BASE_URL',
      partitions: ['path'],
    },
    'market-holidays': {
      method: 'GET',
      endpoint: '/v2/market/holidays',
      baseUrlEnv: 'UPSTOX_BASE_URL',
      partitions: [],
    },
    'market-timings': {
      method: 'GET',
      endpoint: '/v2/market/timings/:date',
      baseUrlEnv: 'UPSTOX_BASE_URL',
      partitions: ['path'],
    },
  },
  'upstox-assets': {
    'instrument-master': {
      method: 'GET',
      endpoint: '/market-quote/instruments/exchange/NSE.json.gz',
      baseUrlEnv: 'UPSTOX_INSTRUMENTS_URL',
      partitions: [],
    },
  },
} as const satisfies Record<ExternalApiService, Record<string, ExternalApiOperationDefinition>>;

/** Every HTTP call is classified before it is recorded; the UI and retry policy read this. */
export const EXTERNAL_API_OUTCOMES = [
  'success',
  'contract_error',
  'auth_error',
  'client_error',
  'throttled',
  'server_error',
  'timeout',
  'network_error',
  'unknown',
] as const;

/** Raw error payloads are capped here; the database rejects anything longer. */
export const EXTERNAL_API_ERROR_BODY_LIMIT = 8192;
