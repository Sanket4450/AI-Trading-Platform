import {
  EXTERNAL_APIS,
  EXTERNAL_API_OUTCOMES,
  EXTERNAL_API_SERVICES,
} from './external-apis.constants.js';

export type ExternalApiService = (typeof EXTERNAL_API_SERVICES)[number];

/** Buckets a call's parameters fall into. Every recorded scope carries all three. */
export type ExternalApiScopePart = 'path' | 'query' | 'body';

export interface ExternalApiOperationDefinition {
  method: string;
  /** Path template. `:name` placeholders are filled from `requestScope.path`. */
  endpoint: string;
  /** Environment variable holding this service's base URL. */
  baseUrlEnv: string;
  /** Scope buckets this operation fills; the rest are recorded empty. */
  partitions: readonly ExternalApiScopePart[];
  /** Body keys that must never be persisted. */
  redact?: readonly string[];
}

export type ExternalApiCatalog = typeof EXTERNAL_APIS;
export type ExternalApiOperation<S extends ExternalApiService> = keyof ExternalApiCatalog[S] & string;
export type AnyExternalApiOperation = {
  [S in ExternalApiService]: ExternalApiOperation<S>;
}[ExternalApiService];

export type ExternalApiOutcome = (typeof EXTERNAL_API_OUTCOMES)[number];

export interface ExternalApiScope {
  path: Record<string, string>;
  query: Record<string, string>;
  body: Record<string, unknown>;
}
