export type StatTone =
  | 'default'
  | 'muted'
  | 'success'
  | 'info'
  | 'warning'
  | 'danger'
  | 'highlight';

export type StatGridColumns = 2 | 3 | 4 | 5;

export type TableActionTone = 'view' | 'edit' | 'refresh' | 'destructive' | 'neutral';

/** Icons are referenced by name so server components can pass a serializable value. */
export type TableActionIcon = 'view' | 'edit' | 'delete' | 'cancel' | 'refresh' | 'retry';

export interface MultiSelectOption {
  value: string;
  /** Primary line, such as a trading symbol. */
  label: string;
  /** Secondary line, shown muted under the label. */
  description?: string;
  /** Short trailing status such as "Complete" or "12 unresolved". */
  hint?: string;
  /** Disabled options stay visible so the operator can see why they cannot be chosen. */
  disabled?: boolean;
}

export interface SkeletonColumn {
  /** Width class for the header label. */
  header?: string;
  /** Width class for the first body line. */
  width?: string;
  /** Width class for the second body line. */
  secondaryWidth?: string;
  lines?: number;
  badge?: boolean;
  actions?: boolean;
}

export interface SelectFilterOption {
  value: string;
  label: string;
}

export interface FormMutation<Result> {
  request: () => Promise<Result>;
  successUrl: (result: Result) => string;
  errorUrl: (error: unknown) => string;
}

export type LoginFieldErrors = { email?: string; password?: string };
