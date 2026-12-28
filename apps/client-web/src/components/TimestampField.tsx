import { addDays, format, isAfter, isValid, parseISO, startOfDay } from 'date-fns';
import { Clock } from '../features/form-builder/components/icons.js';
import { Calendar } from '../features/form-builder/ui/calendar.js';
import { Input } from '../features/form-builder/ui/input.js';
import type { TimestampFormat } from '../features/form-builder/lib/form-types.js';
import { valueColorStyle } from '../features/form-builder/lib/field-colors.js';
import { cn } from '../features/form-builder/lib/utils.js';
import { claimOverlay } from '../lib/exclusive-overlay.js';
import { fieldDateInputClass } from '../lib/field-styles.js';
import React from 'react';

interface TimestampFieldProps {
  value: string | undefined;
  onChange: (iso: string) => void;
  formatPattern?: TimestampFormat;
  disabled?: boolean;
  valueColor?: string;
  className?: string;
  /** Exclusive minimum: dates on or before this date are disabled in the calendar. */
  minDate?: Date;
}

function parseValue(raw?: string) {
  if (!raw) return { date: undefined as Date | undefined, time: '12:00' };
  const d = parseISO(raw);
  if (!isValid(d)) return { date: undefined, time: '12:00' };
  return { date: d, time: format(d, 'HH:mm') };
}

function combine(date: Date | undefined, time: string): string {
  if (!date) return '';
  const [h, m] = time.split(':').map(Number);
  const next = new Date(date);
  next.setHours(h || 0, m || 0, 0, 0);
  return next.toISOString();
}

function openPicker(el: HTMLInputElement) {
  claimOverlay(() => {});
  if (typeof el.showPicker === 'function') {
    try {
      el.showPicker();
    } catch {
      /* unsupported / not allowed — native control still works */
    }
  }
}

export function TimestampField({
  value,
  onChange,
  disabled,
  valueColor,
  className,
  minDate,
}: TimestampFieldProps) {
  const { date, time } = parseValue(value);
  const customValue = valueColorStyle(valueColor);
  const minAllowedDateYmd = minDate
    ? format(addDays(startOfDay(minDate), 1), 'yyyy-MM-dd')
    : undefined;

  return (
    <div
      className={cn(
        'grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2',
        className,
      )}
    >
      <div className="min-w-0" style={customValue}>
        <Calendar
          mode="single"
          selected={date}
          disabled={disabled}
          min={minAllowedDateYmd}
          className={`h-9 ${fieldDateInputClass}`}
          onSelect={(d) => {
            if (
              d &&
              minDate &&
              !isAfter(startOfDay(d), startOfDay(minDate))
            ) {
              return;
            }
            onChange(combine(d, time));
          }}
          onClick={(e) => {
            if (disabled) return;
            openPicker(e.currentTarget);
          }}
        />
      </div>
      <div className="relative min-w-0 flex-1">
        <Clock className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="time"
          value={time}
          disabled={disabled || !date}
          onChange={(e) => onChange(combine(date, e.target.value))}
          onClick={(e) => {
            if (disabled || !date) return;
            openPicker(e.currentTarget);
          }}
          className="h-9 w-full min-w-0 cursor-pointer pl-9"
          style={customValue}
        />
      </div>
    </div>
  );
}
