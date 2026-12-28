import { format, isValid, parseISO } from 'date-fns';
import {
  DATE_FORMAT_OPTIONS,
  TIME_FORMAT_OPTIONS,
  type DateFormatId,
  type TimeFormatId,
} from '../../features/configurations/api/types.js';

const DATE_KEY = 'clm.dateFormat';
const TIME_KEY = 'clm.timeFormat';

/** Platform token (DD/MM/YYYY) → date-fns pattern. */
const DATE_FNS_DATE: Record<DateFormatId, string> = {
  'DD/MM/YYYY': 'dd/MM/yyyy',
  'MM/DD/YYYY': 'MM/dd/yyyy',
  'YYYY-MM-DD': 'yyyy-MM-dd',
  'DD MMM YYYY': 'dd MMM yyyy',
  'MMM DD, YYYY': 'MMM dd, yyyy',
  'DD-MM-YYYY': 'dd-MM-yyyy',
  'YYYY/MM/DD': 'yyyy/MM/dd',
  'DD.MM.YYYY': 'dd.MM.yyyy',
  'MMMM DD, YYYY': 'MMMM dd, yyyy',
  'DD MMMM YYYY': 'dd MMMM yyyy',
};

const DATE_FNS_TIME: Record<TimeFormatId, string> = {
  'HH:mm': 'HH:mm',
  'hh:mm a': 'hh:mm a',
  'HH:mm:ss': 'HH:mm:ss',
  'hh:mm:ss a': 'hh:mm:ss a',
  'HH:mm:ss.SSS': 'HH:mm:ss.SSS',
};

const DEFAULT_DATE: DateFormatId = 'DD/MM/YYYY';
const DEFAULT_TIME: TimeFormatId = 'HH:mm';

type Listener = () => void;
const listeners = new Set<Listener>();

function notify() {
  for (const l of listeners) l();
}

export function isDateFormatId(v: string): v is DateFormatId {
  return (DATE_FORMAT_OPTIONS as readonly string[]).includes(v);
}

export function isTimeFormatId(v: string): v is TimeFormatId {
  return (TIME_FORMAT_OPTIONS as readonly string[]).includes(v);
}

function readLs(key: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLs(key: string, value: string) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore quota / private mode */
  }
}

function loadCachedDate(): DateFormatId {
  const d = readLs(DATE_KEY);
  return d && isDateFormatId(d) ? d : DEFAULT_DATE;
}

function loadCachedTime(): TimeFormatId {
  const t = readLs(TIME_KEY);
  return t && isTimeFormatId(t) ? t : DEFAULT_TIME;
}

let cachedDate: DateFormatId = loadCachedDate();
let cachedTime: TimeFormatId = loadCachedTime();

export function getAppDateFormat(): DateFormatId {
  return cachedDate;
}

export function getAppTimeFormat(): TimeFormatId {
  return cachedTime;
}

/** Persist + update in-memory formats (call after platform Save / hydrate). */
export function setAppDateTimeFormats(
  dateFormat: DateFormatId,
  timeFormat: TimeFormatId,
) {
  cachedDate = dateFormat;
  cachedTime = timeFormat;
  writeLs(DATE_KEY, dateFormat);
  writeLs(TIME_KEY, timeFormat);
  notify();
}

export function subscribeAppDateTimeFormats(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (value == null || value === '') return null;
  if (value instanceof Date) {
    return isValid(value) ? value : null;
  }
  const parsed = value.includes('T') ? parseISO(value) : new Date(value);
  return isValid(parsed) ? parsed : null;
}

export function formatAppDate(
  value: string | Date | null | undefined,
  _locale?: string,
): string {
  const date = toDate(value);
  if (!date) return value ? String(value) : '—';
  try {
    return format(date, DATE_FNS_DATE[cachedDate] ?? 'dd/MM/yyyy');
  } catch {
    return '—';
  }
}

export function formatAppTime(value: string | Date | null | undefined): string {
  const date = toDate(value);
  if (!date) return value ? String(value) : '—';
  try {
    return format(date, DATE_FNS_TIME[cachedTime] ?? 'HH:mm');
  } catch {
    return '—';
  }
}

export function formatAppDateTime(
  value: string | Date | null | undefined,
  _locale?: string,
): string {
  const date = toDate(value);
  if (!date) return value ? String(value) : '—';
  try {
    const d = DATE_FNS_DATE[cachedDate] ?? 'dd/MM/yyyy';
    const t = DATE_FNS_TIME[cachedTime] ?? 'HH:mm';
    return format(date, `${d} ${t}`);
  } catch {
    return '—';
  }
}
