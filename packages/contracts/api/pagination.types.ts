/** Sort value and unique tie-break of the last row on a page. */
export interface CursorKey {
  key: string;
  id: string;
}

export interface CursorPageInput<T> {
  items: T[];
  total: number;
  limit: number;
  hasExtra: boolean;
  fingerprint: string;
  keyOf: (item: T) => string;
  idOf: (item: T) => string;
  /** True when the request supplied `after`; the first row then has a newer neighbour. */
  hadAfter: boolean;
}

export interface BackwardPageInput<T> {
  /** Rows already re-ordered newest first. */
  items: T[];
  total: number;
  limit: number;
  hasExtra: boolean;
  fingerprint: string;
  keyOf: (item: T) => string;
  idOf: (item: T) => string;
}

export interface TimelinePageInput<T> {
  items: T[];
  total: number;
  limit: number;
  hasExtra: boolean;
  fingerprint: string;
  keyOf: (item: T) => string;
  idOf: (item: T) => string;
}
