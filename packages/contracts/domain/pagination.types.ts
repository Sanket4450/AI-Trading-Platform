export type PaginationMode = 'cursor' | 'offset';

/**
 * Response metadata shared by every paginated endpoint.
 *
 * - `mode=cursor`: `nextCursor` moves to older rows, `prevCursor` to newer rows.
 * - `mode=offset`: `offset` is the current window start; cursors are `null`.
 * - `total` is always the exact count for the request's filters.
 */
export interface PaginationMeta {
  mode: PaginationMode;
  limit: number;
  total: number;
  hasMore: boolean;
  nextCursor: string | null;
  prevCursor: string | null;
  offset: number | null;
}

/** Envelope every paginated list endpoint returns. */
export interface Paginated<T> {
  items: T[];
  page: PaginationMeta;
}
