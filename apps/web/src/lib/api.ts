import { cookies } from 'next/headers';
import { env } from '@ai-trading/configuration';
import {
  HEALTH_TIMEOUT_MS,
  SESSION_COOKIE,
  type HealthResponse,
  type SessionUser,
} from '@ai-trading/contracts';
import { ApiError, UnauthorizedError } from '@ai-trading/contracts';

/**
 * Server-side API client for React Server Components. Mutations run in the browser through
 * `lib/api-browser.ts` and the `/api/proxy` route handler instead.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const headers = new Headers(init.headers);
  headers.set('accept', 'application/json');
  if (init.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  if (token) {
    headers.set('authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${env.API_URL}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  if (response.status === 401) {
    throw new UnauthorizedError(await response.text());
  }
  if (!response.ok) {
    throw new ApiError(
      `API request failed: ${response.status} ${response.statusText}`,
      response.status,
      await response.text(),
    );
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export async function getSession() {
  return apiFetch<{ user: SessionUser }>('/auth/session');
}

/** Reads the public health endpoint so pre-auth pages can show the active trading mode. */
export async function getPublicHealth(): Promise<HealthResponse | null> {
  try {
    const response = await fetch(`${env.API_URL}/health`, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as HealthResponse;
  } catch {
    return null;
  }
}
