import {
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
} from '../domain/pagination.constants.js';
import {
  DEFAULT_AFTER_PARAM,
  DEFAULT_BEFORE_PARAM,
  DEFAULT_OFFSET_PARAM,
} from './pagination.constants.js';
import type { PaginationHrefInput } from './pagination.types.js';

export function readLimit(value: string | string[] | undefined): number {
  const parsed = Number(Array.isArray(value) ? value[0] : value);
  if (!Number.isInteger(parsed) || parsed < 1) return PAGINATION_DEFAULT_LIMIT;
  return Math.min(parsed, PAGINATION_MAX_LIMIT);
}

export function readOffset(value: string | string[] | undefined): number {
  const parsed = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}

export function readCursorValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value || undefined;
}

/** Builds a URL that keeps every filter except the paginator's own state. */
export function paginationHref({
  pathname,
  searchParams,
  names = {},
  changes,
}: PaginationHrefInput): string {
  const offsetName = names.offset ?? DEFAULT_OFFSET_PARAM;
  const afterName = names.after ?? DEFAULT_AFTER_PARAM;
  const beforeName = names.before ?? DEFAULT_BEFORE_PARAM;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    if (key === offsetName || key === afterName || key === beforeName) continue;
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (entry) query.append(key, entry);
    }
  }

  for (const [key, value] of Object.entries(changes)) {
    query.delete(key);
    if (value !== null && value !== undefined && value !== '') {
      query.set(key, String(value));
    }
  }

  const serialized = query.toString();
  return serialized ? `${pathname}?${serialized}` : pathname;
}
