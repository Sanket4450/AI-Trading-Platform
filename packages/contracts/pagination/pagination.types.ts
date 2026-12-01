import type { RouteSearchParams } from '../navigation/navigation.types.js';

export interface PaginationHrefInput {
  pathname: string;
  searchParams: RouteSearchParams;
  /** Param names owned by this paginator; they are cleared before the next state is applied. */
  names?: { offset?: string; after?: string; before?: string };
  changes: Record<string, string | number | null | undefined>;
}

