import type { InternalOrderStatus } from './order-status.types.js';

export const STATUS_MAP: Record<string, InternalOrderStatus> = {
  'put order req received': 'submitted',
  'validation pending': 'submitted',
  open: 'open',
  'trigger pending': 'open',
  'partially filled': 'partially_filled',
  complete: 'filled',
  cancelled: 'cancelled',
  rejected: 'rejected',
  'modify pending': 'submitted',
  'modification requested': 'submitted',
  'not modified': 'open',
};

