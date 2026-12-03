/** Corporate actions that can be reconstructed from OHLC and a usable factor. */
export const ADJUSTABLE_CORPORATE_ACTIONS = ['split', 'bonus'] as const;

/** Corporate actions that cannot be reconstructed from OHLC alone. */
export const UNRECONSTRUCTABLE_CORPORATE_ACTIONS = [
  'merger',
  'demerger',
  'rights',
  'symbol_change',
] as const;

/** Only confirmed or applied actions are effective for a historical replay. */
export const EFFECTIVE_CORPORATE_ACTION_STATUSES = ['confirmed', 'applied'] as const;
