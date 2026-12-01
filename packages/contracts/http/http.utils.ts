/** Splits a comma-separated origin list into trimmed, non-empty entries. */
export function parseOriginList(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * FormData values are `string | File`. Form mutations only accept text fields,
 * so this helper keeps the narrowing explicit and avoids stringifying a File.
 */
export function formString(formData: FormData, key: string, fallback = ''): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : fallback;
}

/** Pulls the operator-facing message out of a Nest error body, or null when it has none. */
export function apiMessage(body: string): string | null {
  try {
    const parsed = JSON.parse(body) as { message?: unknown };
    if (Array.isArray(parsed.message)) {
      const lines = parsed.message.filter((line): line is string => typeof line === 'string');
      return lines.length > 0 ? lines.join('; ') : null;
    }
    return typeof parsed.message === 'string' && parsed.message ? parsed.message : null;
  } catch {
    return null;
  }
}

/** Normalizes a repeated or comma-separated query parameter into a trimmed list. */
export function toList(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined;

  const items: unknown[] = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : [];
  const values: string[] = [];
  for (const item of items) {
    if (typeof item === 'string') values.push(item.trim());
    else if (typeof item === 'number' || typeof item === 'boolean') values.push(String(item));
  }
  return values.filter(Boolean);
}

/**
 * Builds the upstream URL for a proxied API path. Returns null for anything that could escape
 * the configured API base, so the proxy can only address real API routes.
 */
export function upstreamUrl(
  segments: string[],
  search = '',
  baseUrl: string,
): string | null {
  if (segments.length === 0) return null;

  const safe = segments.every(
    (segment) =>
      segment.length > 0 &&
      segment !== '.' &&
      segment !== '..' &&
      !segment.includes('/') &&
      !segment.includes('\\'),
  );
  if (!safe) return null;

  return `${baseUrl}/${segments.map(encodeURIComponent).join('/')}${search}`;
}
