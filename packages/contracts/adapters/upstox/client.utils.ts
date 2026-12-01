import type {
  UpstoxErrorClassification,
  UpstoxErrorEnvelope,
} from './client.types.js';

export class UpstoxApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string,
    readonly errorCode: string | null = null,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = 'UpstoxApiError';
  }
}

export function parseUpstoxErrorEnvelope(body: string): UpstoxErrorEnvelope | null {
  try {
    const parsed: unknown = JSON.parse(body);
    if (
      parsed &&
      typeof parsed === 'object' &&
      (parsed as { status?: unknown }).status === 'error' &&
      Array.isArray((parsed as { errors?: unknown }).errors)
    ) {
      return parsed as UpstoxErrorEnvelope;
    }
  } catch {
    // A non-JSON error body is classified by HTTP status only.
  }
  return null;
}

export function classifyUpstoxError(error: unknown): UpstoxErrorClassification {
  if (error instanceof UpstoxApiError) {
    const envelope = parseUpstoxErrorEnvelope(error.body);
    const errorCode = error.errorCode ?? envelope?.errors[0]?.error_code ?? null;
    const message = envelope?.errors[0]?.message ?? error.message;
    if (error.status === 400) {
      return { kind: 'request', retryable: false, errorCode, retryAfterSeconds: null, message };
    }
    if (error.status === 401) {
      return { kind: 'auth', retryable: false, errorCode, retryAfterSeconds: null, message };
    }
    if (error.status === 403) {
      return { kind: 'permission', retryable: false, errorCode, retryAfterSeconds: null, message };
    }
    if (error.status === 404) {
      return { kind: 'reference', retryable: false, errorCode, retryAfterSeconds: null, message };
    }
    if (error.status === 429) {
      return {
        kind: 'throttle',
        retryable: true,
        errorCode,
        retryAfterSeconds: error.retryAfterSeconds,
        message,
      };
    }
    if (error.status >= 500) {
      return { kind: 'transient', retryable: true, errorCode, retryAfterSeconds: null, message };
    }
    return { kind: 'contract', retryable: false, errorCode, retryAfterSeconds: null, message };
  }

  if (error instanceof Error) {
    const transient =
      error.name === 'TimeoutError' ||
      error.name === 'AbortError' ||
      /fetch failed|socket|network|ECONN|ENOTFOUND|EAI_AGAIN/i.test(error.message);
    return {
      kind: transient ? 'transient' : 'contract',
      retryable: transient,
      errorCode: null,
      retryAfterSeconds: null,
      message: error.message,
    };
  }

  return {
    kind: 'contract',
    retryable: false,
    errorCode: null,
    retryAfterSeconds: null,
    message: 'Unknown Upstox failure',
  };
}

