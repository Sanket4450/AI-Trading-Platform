'use client';

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import {
  DayPicker,
  getDefaultClassNames,
  type DayPickerProps,
  type DayProps,
} from 'react-day-picker';
import { cn } from '@/lib/utils';

/**
 * One background per day state. The cell owns the paint because react-day-picker
 * applies `selected` plus a range modifier to the same cell, and conflicting
 * utilities there resolve by stylesheet order instead of state.
 */
function dayStateClassNames(modifiers: DayProps['modifiers']) {
  const hoverable = !modifiers.disabled;

  if (modifiers.range_middle) {
    return cn(
      'bg-primary/15 text-foreground dark:bg-primary/25',
      hoverable && 'hover:bg-primary/25 dark:hover:bg-primary/30',
    );
  }
  if (modifiers.range_start || modifiers.range_end) {
    return cn(
      'bg-primary text-primary-foreground',
      hoverable && 'hover:bg-primary-strong hover:text-primary-foreground',
    );
  }
  if (modifiers.selected) {
    return cn(
      'rounded-md bg-primary text-primary-foreground',
      hoverable && 'hover:bg-primary-strong hover:text-primary-foreground',
    );
  }
  return hoverable ? 'hover:bg-accent hover:text-accent-foreground' : undefined;
}

/** Day cell that drops the non-DOM `day` object before spreading onto `<td>`. */
function CalendarDay({ modifiers, className, day: _day, ...props }: DayProps) {
  return (
    <td
      {...props}
      className={cn(
        className,
        'transition-colors',
        (modifiers.outside || modifiers.disabled) && 'opacity-40',
        dayStateClassNames(modifiers),
        modifiers.outside && !modifiers.selected && 'text-muted-foreground',
        modifiers.today && !modifiers.selected && 'rounded-md font-semibold text-primary-strong',
      )}
    />
  );
}

/** Shared shadcn calendar used by every date and date-range table filter. */
function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: DayPickerProps & { className?: string }) {
  const defaults = getDefaultClassNames();

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('bg-popover text-popover-foreground relative p-1', className)}
      classNames={{
        root: cn(defaults.root, 'w-fit'),
        months: cn(defaults.months, 'flex flex-col gap-3 sm:flex-row'),
        month: cn(defaults.month, 'flex flex-col gap-3'),
        nav: cn(defaults.nav, 'absolute inset-x-1 top-1 flex items-center justify-between'),
        button_previous: cn(
          defaults.button_previous,
          'border-border/70 hover:bg-accent inline-flex size-7 items-center justify-center rounded-md border',
        ),
        button_next: cn(
          defaults.button_next,
          'border-border/70 hover:bg-accent inline-flex size-7 items-center justify-center rounded-md border',
        ),
        month_caption: cn(defaults.month_caption, 'flex h-7 items-center justify-center px-8'),
        caption_label: cn(defaults.caption_label, 'text-sm font-medium'),
        month_grid: cn(defaults.month_grid, 'w-full border-collapse'),
        weekdays: cn(defaults.weekdays, 'flex'),
        weekday: cn(
          defaults.weekday,
          'text-muted-foreground flex size-8 items-center justify-center text-[0.7rem] font-medium',
        ),
        week: cn(defaults.week, 'mt-1 flex w-full'),
        day: cn(defaults.day, 'relative size-8 p-0 text-center text-xs'),
        day_button: cn(
          defaults.day_button,
          'focus-visible:ring-ring/60 inline-flex size-8 items-center justify-center rounded-md font-normal outline-none transition-colors focus-visible:ring-2',
        ),
        selected: cn(defaults.selected, 'font-medium'),
        range_start: cn(defaults.range_start, 'rounded-l-md'),
        range_middle: cn(defaults.range_middle, 'rounded-none'),
        range_end: cn(defaults.range_end, 'rounded-r-md'),
        today: cn(defaults.today, 'font-semibold'),
        outside: cn(defaults.outside, 'text-muted-foreground'),
        disabled: cn(defaults.disabled, 'text-muted-foreground'),
        hidden: cn(defaults.hidden, 'invisible'),
        ...classNames,
      }}
      components={{
        Day: CalendarDay,
        Chevron: ({ orientation }) =>
          orientation === 'left' ? (
            <ChevronLeftIcon className="size-4" />
          ) : (
            <ChevronRightIcon className="size-4" />
          ),
      }}
      {...props}
    />
  );
}

export { Calendar };
