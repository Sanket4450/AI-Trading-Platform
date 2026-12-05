import { BACKTEST_SINGLE_WINDOW_TYPES } from './backtesting.constants.js';
import type { BacktestDateRange } from './backtesting.types.js';
import { BACKTEST_MAX_DAYS, BACKTEST_SUITE_PRESET } from './windows.constants.js';
import type {
  BacktestSingleWindowInput,
  BacktestSingleWindowValidationOptions,
  BacktestSuitePreset,
  BacktestWalkForwardPreset,
  BacktestWindowPlan,
  BacktestWindowTimelineSpan,
  BacktestWindowValidationOptions,
} from './windows.types.js';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function utcDate(date: string): Date {
  const match = ISO_DATE_PATTERN.exec(date);
  if (!match) throw new TypeError(`Invalid ISO date: ${date}`);
  const [, year, month, day] = match;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (Number.isNaN(parsed.getTime()) || isoDate(parsed) !== date) {
    throw new TypeError(`Invalid ISO date: ${date}`);
  }
  return parsed;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isIsoDate(value: string): boolean {
  try {
    utcDate(value);
    return true;
  } catch {
    return false;
  }
}

export function compareIsoDates(left: string, right: string): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

export function addCalendarDays(date: string, days: number): string {
  const parsed = utcDate(date);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return isoDate(parsed);
}

/** Calendar-month arithmetic anchored on a first-of-month style date. */
export function addCalendarMonths(date: string, months: number): string {
  const parsed = utcDate(date);
  parsed.setUTCMonth(parsed.getUTCMonth() + months);
  return isoDate(parsed);
}

export function calendarDaysInclusive(range: BacktestDateRange): number {
  const from = utcDate(range.fromDate).getTime();
  const to = utcDate(range.toDate).getTime();
  return Math.floor((to - from) / 86_400_000) + 1;
}

export function rangeContainsDate(range: BacktestDateRange, date: string): boolean {
  return compareIsoDates(range.fromDate, date) <= 0 && compareIsoDates(date, range.toDate) <= 0;
}

/** Contiguous, non-overlapping walk-forward windows inside the preset bounds. */
export function planWalkForwardWindows(
  preset: BacktestWalkForwardPreset,
): BacktestWindowPlan[] {
  if (preset.windowMonths < 1 || preset.stepMonths < preset.windowMonths) {
    throw new RangeError('Walk-forward windows must be at least one month and must not overlap');
  }
  const plans: BacktestWindowPlan[] = [];
  let cursor = preset.fromDate;
  while (compareIsoDates(cursor, preset.toDate) <= 0) {
    const plannedEnd = addCalendarDays(addCalendarMonths(cursor, preset.windowMonths), -1);
    const toDate = compareIsoDates(plannedEnd, preset.toDate) <= 0 ? plannedEnd : preset.toDate;
    plans.push({
      index: plans.length,
      type: 'walk_forward',
      fromDate: cursor,
      toDate,
      slippageMultiplier: 1,
    });
    cursor = addCalendarDays(toDate, 1);
  }
  return plans;
}

/**
 * The R4 suite: development, validation, holdout, contiguous walk-forward windows
 * and the stress window over the holdout range. Eleven windows for the default preset.
 */
export function planSuiteWindows(preset: BacktestSuitePreset = BACKTEST_SUITE_PRESET): BacktestWindowPlan[] {
  const base = preset.baseWindows.map((window, index) => ({
    index,
    type: window.type,
    fromDate: window.fromDate,
    toDate: window.toDate,
    slippageMultiplier: 1,
  }));
  const walkForward = planWalkForwardWindows(preset.walkForward).map((window, offset) => ({
    ...window,
    index: base.length + offset,
  }));
  const stressBase = base.find((window) => window.type === preset.stress.baseWindow);
  if (!stressBase) {
    throw new RangeError(`Suite stress base window ${preset.stress.baseWindow} is missing`);
  }
  return [
    ...base,
    ...walkForward,
    {
      index: base.length + walkForward.length,
      type: 'stress',
      fromDate: stressBase.fromDate,
      toDate: stressBase.toDate,
      slippageMultiplier: preset.stress.slippageMultiplier,
    },
  ];
}

/** Returns human-readable errors; empty means the range is accepted. */
export function validateWindowRange(
  range: BacktestDateRange,
  options: BacktestWindowValidationOptions = {},
): string[] {
  const errors: string[] = [];
  if (!isIsoDate(range.fromDate)) errors.push('fromDate must be an ISO date');
  if (!isIsoDate(range.toDate)) errors.push('toDate must be an ISO date');
  if (errors.length > 0) return errors;
  if (compareIsoDates(range.fromDate, range.toDate) > 0) {
    errors.push('fromDate must be on or before toDate');
  }
  if (options.notAfter && compareIsoDates(range.toDate, options.notAfter) > 0) {
    errors.push(`toDate must be on or before ${options.notAfter}`);
  }
  const maxDays = options.maxDays ?? BACKTEST_MAX_DAYS;
  if (calendarDaysInclusive(range) > maxDays) {
    errors.push(`range must not exceed ${maxDays} calendar days`);
  }
  return errors;
}

/** A single run creates exactly one window; preset types must match the preset range. */
export function validateSingleWindow(
  input: BacktestSingleWindowInput,
  options: BacktestSingleWindowValidationOptions = {},
): string[] {
  const errors = validateWindowRange(input, options);
  if (!(BACKTEST_SINGLE_WINDOW_TYPES as readonly string[]).includes(input.windowType)) {
    errors.push('windowType must be development, validation, holdout or custom');
    return errors;
  }
  if (input.windowType === 'custom') return errors;

  const preset = options.preset ?? BACKTEST_SUITE_PRESET;
  const base = preset.baseWindows.find((window) => window.type === input.windowType);
  if (!base) {
    errors.push(`Suite preset has no ${input.windowType} window`);
    return errors;
  }
  if (input.fromDate !== base.fromDate || input.toDate !== base.toDate) {
    errors.push(`${input.windowType} must match the suite preset range exactly`);
  }
  return errors;
}

/**
 * Places each window as a percentage of the shared date span, so the UI renders every window
 * against one axis even when their ranges overlap.
 */
export function placeBacktestWindowTimeline(
  windows: readonly (BacktestDateRange & { readonly id: string })[],
): BacktestWindowTimelineSpan | null {
  if (windows.length === 0) return null;
  let fromDate = windows[0].fromDate;
  let toDate = windows[0].toDate;
  for (const window of windows) {
    if (compareIsoDates(window.fromDate, fromDate) < 0) fromDate = window.fromDate;
    if (compareIsoDates(window.toDate, toDate) > 0) toDate = window.toDate;
  }
  const spanStart = utcDate(fromDate).getTime();
  const spanEnd = utcDate(toDate).getTime();
  const spanMs = Math.max(spanEnd - spanStart, 86_400_000);
  return {
    fromDate,
    toDate,
    placements: windows.map((window) => {
      const start = utcDate(window.fromDate).getTime();
      const end = utcDate(window.toDate).getTime();
      return {
        id: window.id,
        leftPct: ((start - spanStart) / spanMs) * 100,
        widthPct: Math.max(((end - start) / spanMs) * 100, 0.8),
      };
    }),
  };
}

export function planSingleWindow(
  input: BacktestSingleWindowInput,
  preset: BacktestSuitePreset = BACKTEST_SUITE_PRESET,
): BacktestWindowPlan {
  const errors = validateSingleWindow(input, { preset });
  if (errors.length > 0) throw new RangeError(errors.join('; '));
  return {
    index: 0,
    type: input.windowType,
    fromDate: input.fromDate,
    toDate: input.toDate,
    slippageMultiplier: 1,
  };
}
