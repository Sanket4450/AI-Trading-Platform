export const DEFAULT_OFFSET_PARAM = 'offset';
export const DEFAULT_AFTER_PARAM = 'after';
export const DEFAULT_BEFORE_PARAM = 'before';

/** Query keys owned by a paginator; they are cleared before the next state is applied. */
export const PAGINATION_KEYS = [
  DEFAULT_OFFSET_PARAM,
  DEFAULT_AFTER_PARAM,
  DEFAULT_BEFORE_PARAM,
] as const;
