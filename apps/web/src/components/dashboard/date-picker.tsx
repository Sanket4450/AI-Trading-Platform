'use client';

import { useState, type ComponentProps } from 'react';
import { CalendarIcon } from 'lucide-react';
import type { Matcher } from 'react-day-picker';
import {
  formatLocalDate,
  formatLocalDateTime,
  parseIsoDate,
  parseLocalDateTimeValue,
  PICKER_HOUR_OPTIONS,
  PICKER_MINUTE_OPTIONS,
  toIsoDate,
  toLocalDateTimeValue,
} from '@ai-trading/contracts';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TruncatedText } from '@/components/ui/truncated-text';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

/** Keeps a picker controllable from a form or self-managed, mirroring the hidden form value. */
function usePickerValue(
  value: string | undefined,
  defaultValue: string | undefined,
  onValueChange: ((value: string) => void) | undefined,
) {
  const [internal, setInternal] = useState(defaultValue ?? '');
  const current = value ?? internal;

  function commit(next: string) {
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  }

  return [current, commit] as const;
}

/** The whole trigger is the input, so clicking anywhere in the field opens the calendar. */
function PickerTrigger({
  label,
  placeholder,
  required,
  className,
  ...props
}: ComponentProps<'button'> & {
  label: string;
  placeholder: string;
  required?: boolean;
}) {
  return (
    <button
      type="button"
      aria-required={required || undefined}
      {...props}
      className={cn(
        'border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 flex h-8 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border bg-transparent px-2.5 py-1 text-left text-base outline-none transition-colors focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        className,
      )}
    >
      <TruncatedText
        className={cn(!label && 'text-muted-foreground')}
        tooltip={label || placeholder}
      >
        {label || placeholder}
      </TruncatedText>
      <CalendarIcon className="text-muted-foreground size-4 shrink-0" />
    </button>
  );
}

function ClearButton({ onClear }: { onClear: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-7 px-2 text-[11px]"
      onClick={onClear}
    >
      Clear
    </Button>
  );
}

/** Single calendar date; the form value is `yyyy-mm-dd`. */
export function DatePicker({
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  placeholder = 'Pick a date',
  disabled,
  required,
  clearable,
  disabledDays,
  className,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  disabledDays?: Matcher | Matcher[];
  className?: string;
}) {
  const [current, commit] = usePickerValue(value, defaultValue, onValueChange);
  const [open, setOpen] = useState(false);
  const selected = parseIsoDate(current);
  const showClear = (clearable ?? !required) && current.length > 0;

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <PickerTrigger
            id={id}
            label={selected ? formatLocalDate(selected) : ''}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            className={className}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected ?? new Date()}
            disabled={disabledDays}
            onSelect={(next) => {
              if (!next) return;
              commit(toIsoDate(next));
              setOpen(false);
            }}
          />
          {showClear ? (
            <div className="border-border/70 flex justify-end border-t p-2">
              <ClearButton
                onClear={() => {
                  commit('');
                  setOpen(false);
                }}
              />
            </div>
          ) : null}
        </PopoverContent>
      </Popover>
      {name ? <input type="hidden" name={name} value={current} readOnly /> : null}
    </>
  );
}

/** Calendar plus hour and minute listboxes; the form value is `yyyy-mm-ddThh:mm`. */
export function DateTimePicker({
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  placeholder = 'Pick date and time',
  disabled,
  required,
  clearable,
  disabledDays,
  className,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  disabledDays?: Matcher | Matcher[];
  className?: string;
}) {
  const [current, commit] = usePickerValue(value, defaultValue, onValueChange);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(() => parseLocalDateTimeValue(current) ?? new Date());
  const selected = parseLocalDateTimeValue(current);
  const showClear = (clearable ?? !required) && current.length > 0;

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) setDraft(parseLocalDateTimeValue(current) ?? new Date());
  }

  function selectDay(day: Date | undefined) {
    if (!day) return;
    setDraft(
      (previous) =>
        new Date(
          day.getFullYear(),
          day.getMonth(),
          day.getDate(),
          previous.getHours(),
          previous.getMinutes(),
        ),
    );
  }

  function updateTime(part: 'hours' | 'minutes', raw: string) {
    const amount = Number(raw);
    setDraft((previous) => {
      const next = new Date(previous);
      if (part === 'hours') next.setHours(amount);
      else next.setMinutes(amount);
      return next;
    });
  }

  return (
    <>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <PickerTrigger
            id={id}
            label={selected ? formatLocalDateTime(selected) : ''}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            className={className}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            selected={draft}
            defaultMonth={draft}
            disabled={disabledDays}
            onSelect={selectDay}
          />
          <div className="border-border/70 flex items-center justify-between gap-2 border-t p-2">
            <div className="flex items-center gap-1">
              <Select
                value={String(draft.getHours()).padStart(2, '0')}
                onValueChange={(next) => updateTime('hours', next)}
              >
                <SelectTrigger size="sm" aria-label="Hour" className="w-[4.25rem] tabular-nums">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PICKER_HOUR_OPTIONS.map((hour) => (
                    <SelectItem key={hour} value={hour}>
                      {hour}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-muted-foreground text-xs">:</span>
              <Select
                value={String(draft.getMinutes()).padStart(2, '0')}
                onValueChange={(next) => updateTime('minutes', next)}
              >
                <SelectTrigger size="sm" aria-label="Minute" className="w-[4.25rem] tabular-nums">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PICKER_MINUTE_OPTIONS.map((minute) => (
                    <SelectItem key={minute} value={minute}>
                      {minute}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-1">
              {showClear ? (
                <ClearButton
                  onClear={() => {
                    commit('');
                    setOpen(false);
                  }}
                />
              ) : null}
              <Button
                type="button"
                size="sm"
                className="h-7 px-2 text-[11px]"
                onClick={() => {
                  commit(toLocalDateTimeValue(draft));
                  setOpen(false);
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      {name ? <input type="hidden" name={name} value={current} readOnly /> : null}
    </>
  );
}
