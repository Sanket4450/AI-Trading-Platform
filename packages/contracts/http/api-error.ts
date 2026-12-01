/**
 * API error contract shared by the server client (`lib/api.ts`) and the browser client
 * (`lib/api-browser.ts`). Framework-free so client components can import it safely.
 */
import { apiMessage } from './http.utils.js';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class UnauthorizedError extends ApiError {
  constructor(body: string) {
    super('Authentication required', 401, body);
    this.name = 'UnauthorizedError';
  }
}

/**
 * Prefers the API's own explanation over the generic "API request failed: 400" text so
 * validation errors reach the operator instead of a bare status code.
 */
export function apiErrorMessage(error: unknown, fallback = 'Request failed'): string {
  if (!(error instanceof Error)) return fallback;
  if (error instanceof ApiError) {
    return apiMessage(error.body) ?? error.message;
  }
  return error.message;
}
