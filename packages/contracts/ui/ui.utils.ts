import type { StatTone } from './ui.types.js';

/**
 * Sign-based tone for P&L and return figures: positive is green, zero or missing stays neutral,
 * and a negative value is red.
 */
export function signedValueTone(value: number | string | null | undefined): StatTone {
  if (value === null || value === undefined || value === '') return 'default';
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return 'default';
  return number > 0 ? 'success' : 'danger';
}
