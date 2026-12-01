/** Default upstream API base used when `API_URL` is not configured. */
export const DEFAULT_API_BASE_URL = 'http://localhost:8000/api/v1';

/** Browser-facing proxy prefixes served by the Next.js BFF. */
export const API_PROXY_BASE = '/api/proxy';
export const AUTH_PROXY_BASE = '/api/auth';
export const SESSION_EXPIRED_PATH = '/api/auth/session-expired';

/** Health checks must fail fast so a pre-auth page can still render. */
export const HEALTH_TIMEOUT_MS = 5_000;
