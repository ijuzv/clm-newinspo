export type PlatformTheme = 'light' | 'dark' | 'system';
export type PlatformLanguage = 'en' | 'ar';
export type NumberPartMode = 'sequence' | 'timestamp';
export type DateFormatId =
  | 'DD/MM/YYYY'
  | 'MM/DD/YYYY'
  | 'YYYY-MM-DD'
  | 'DD MMM YYYY'
  | 'MMM DD, YYYY'
  | 'DD-MM-YYYY'
  | 'YYYY/MM/DD'
  | 'DD.MM.YYYY'
  | 'MMMM DD, YYYY'
  | 'DD MMMM YYYY';
export type TimeFormatId =
  | 'HH:mm'
  | 'hh:mm a'
  | 'HH:mm:ss'
  | 'hh:mm:ss a'
  | 'HH:mm:ss.SSS';
export type TimestampFormatId =
  | 'YYYYMMDDHHmmss'
  | 'DDMMYYYYHHmmss'
  | 'MMDDYYYYHHmmss';
export type ScheduleFrequency =
  | 'seconds'
  | 'mins'
  | 'hours'
  | 'daily'
  | 'weekly'
  | 'monthly';

export type PlatformSettings = {
  id: string;
  theme: PlatformTheme;
  language: PlatformLanguage;
  timezone: string;
  dateFormat: DateFormatId;
  timeFormat: TimeFormatId;
  websiteTitle: string | null;
  logoId: string | null;
  /** Presigned or local preview URL for editor / shell (light). */
  logoPreviewUrl: string | null;
  darkLogoId: string | null;
  /** Presigned or local preview URL for editor / shell (dark). */
  darkLogoPreviewUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
};

export type PlatformLogoUpload = {
  fileKey: string;
  originalFileName?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
};

export type CronJobRow = {
  id: string;
  jobName: string;
  description: string | null;
  scheduleFrequency: ScheduleFrequency | null;
  scheduleUnit: number | null;
  isActive: boolean;
  editable: boolean;
};

export type ModulePrefixConfig = {
  id: string;
  moduleId: string;
  systemPrefix: string;
  orgPrefix: string;
  numberMode: NumberPartMode;
  timestampFormat: TimestampFormatId;
  sequenceSteps: string;
  sequenceStart: number;
  currentId: string | null;
  skipWorkflowApprovals: boolean;
};

export type TriggerOffsetDirection = 'before' | 'after';

export type ScheduledTrigger = {
  id: string;
  triggerType: string;
  entityType: string;
  offsetDays: number;
  offsetDirection: TriggerOffsetDirection;
  anchorField: string;
  action: string;
  payload: unknown | null;
  isActive: boolean;
};

export type RfpCategory = {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
};

export type RfpCategoryListParams = {
  page: number;
  pageSize: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  status?: string;
};

export type RfpCategoryPage = {
  items: RfpCategory[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type ScheduledTriggerInput = {
  triggerType: string;
  entityType: string;
  offsetDays: number;
  offsetDirection: TriggerOffsetDirection;
  anchorField: string;
  action: string;
  isActive: boolean;
};

export const TIMEZONE_OPTIONS = [
  'UTC',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Europe/London',
  'America/New_York',
  'Australia/Sydney',
] as const;

export const DATE_FORMAT_OPTIONS: DateFormatId[] = [
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
  'DD MMM YYYY',
  'MMM DD, YYYY',
  'DD-MM-YYYY',
  'YYYY/MM/DD',
  'DD.MM.YYYY',
  'MMMM DD, YYYY',
  'DD MMMM YYYY',
];

export const TIME_FORMAT_OPTIONS: TimeFormatId[] = [
  'HH:mm',
  'hh:mm a',
  'HH:mm:ss',
  'hh:mm:ss a',
  'HH:mm:ss.SSS',
];

export const TIMESTAMP_FORMAT_OPTIONS: TimestampFormatId[] = [
  'DDMMYYYYHHmmss',
  'YYYYMMDDHHmmss',
  'MMDDYYYYHHmmss',
];

export const TIMESTAMP_FORMAT_LABELS: Record<TimestampFormatId, string> = {
  YYYYMMDDHHmmss: 'yyyy:mm:dd hh:mm:ss',
  DDMMYYYYHHmmss: 'dd:mm:yyyy hh:mm:ss',
  MMDDYYYYHHmmss: 'mm:dd:yyyy hh:mm:ss',
};

export function formatCronSchedule(
  frequency: ScheduleFrequency | null,
  unit: number | null,
): string {
  if (!frequency) return '—';
  const n = unit ?? 1;
  switch (frequency) {
    case 'seconds':
      return `Every ${n} second${n === 1 ? '' : 's'}`;
    case 'mins':
      return `Every ${n} minute${n === 1 ? '' : 's'}`;
    case 'hours':
      return `Every ${n} hour${n === 1 ? '' : 's'}`;
    case 'daily':
      return n === 1 ? 'Daily' : `Every ${n} days`;
    case 'weekly':
      return n === 1 ? 'Weekly' : `Every ${n} weeks`;
    case 'monthly':
      return n === 1 ? 'Monthly' : `Every ${n} months`;
    default:
      return '—';
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatTimestampToken(
  format: TimestampFormatId,
  now = new Date(),
): string {
  const y = now.getUTCFullYear();
  const m = pad2(now.getUTCMonth() + 1);
  const d = pad2(now.getUTCDate());
  const h = pad2(now.getUTCHours());
  const min = pad2(now.getUTCMinutes());
  const s = pad2(now.getUTCSeconds());
  switch (format) {
    case 'DDMMYYYYHHmmss':
      return `${d}${m}${y}${h}${min}${s}`;
    case 'MMDDYYYYHHmmss':
      return `${m}${d}${y}${h}${min}${s}`;
    case 'YYYYMMDDHHmmss':
    default:
      return `${y}${m}${d}${h}${min}${s}`;
  }
}

/** DB column is INTEGER (V101); older code/APIs may still pass padded strings. */
export function parseSequenceCursor(
  lastGeneratedCode: string | number | null | undefined,
): number {
  if (lastGeneratedCode == null || lastGeneratedCode === '') return 0;
  if (typeof lastGeneratedCode === 'number') {
    return Number.isFinite(lastGeneratedCode) ? lastGeneratedCode : 0;
  }
  const n = Number.parseInt(String(lastGeneratedCode).replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : 0;
}

export function nextSequenceNumber(
  lastGeneratedCode: string | number | null | undefined,
): number {
  return parseSequenceCursor(lastGeneratedCode) + 1;
}

/** Matches `modulePrefixSettings.sequenceCode` VARCHAR(10). */
export const SEQUENCE_WIDTH_MAX = 10;

export function sequenceWidthFromSteps(steps: string): number {
  return Math.min(
    Math.max(steps.replace(/[^0]/g, '').length || 4, 1),
    SEQUENCE_WIDTH_MAX,
  );
}

export function sequenceFitsWidth(n: number, width: number): boolean {
  return n >= 1 && n <= 10 ** width - 1;
}

/** True when next sequence fits the current Steps width (or no cursor yet). */
export function sequencePadFitsNext(cfg: ModulePrefixConfig): boolean {
  if (cfg.numberMode !== 'sequence' || !cfg.currentId) return true;
  return sequenceFitsWidth(
    nextSequenceNumber(cfg.currentId),
    sequenceWidthFromSteps(cfg.sequenceSteps),
  );
}

/** Preview: SYSTEM-orgPrefix-numberPart e.g. CTR-ACNE-0001 (next sequence). */
export function previewModuleCode(cfg: ModulePrefixConfig): string {
  const org = cfg.orgPrefix.trim().toUpperCase();
  const mid = org ? `-${org}` : '';
  if (cfg.numberMode === 'timestamp') {
    return `${cfg.systemPrefix}${mid}-${formatTimestampToken(cfg.timestampFormat)}`;
  }
  const width = sequenceWidthFromSteps(cfg.sequenceSteps);
  const next = nextSequenceNumber(cfg.currentId);
  const padded = String(next).padStart(width, '0');
  return `${cfg.systemPrefix}${mid}-${padded}`;
}

/** Last issued full code when sequence mode has a cursor; otherwise null. */
export function currentModuleCode(cfg: ModulePrefixConfig): string | null {
  if (cfg.numberMode !== 'sequence' || !cfg.currentId?.trim()) return null;
  const org = cfg.orgPrefix.trim().toUpperCase();
  const mid = org ? `-${org}` : '';
  const width = sequenceWidthFromSteps(cfg.sequenceSteps);
  const n = parseSequenceCursor(cfg.currentId);
  if (n < 1) return null;
  const padded = String(n).padStart(width, '0');
  return `${cfg.systemPrefix}${mid}-${padded}`;
}

/** Up to 5 A–Z letters. */
export function sanitizeOrgPrefix(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 5);
}

/** Zeros only while typing (max 10). */
export function sanitizeSequenceStepsInput(raw: string): string {
  return raw.replace(/[^0]/g, '').slice(0, SEQUENCE_WIDTH_MAX);
}

/** Normalize to zero-pad template, e.g. "000" / "00000" → same width of zeros. */
export function normalizeSequenceSteps(raw: string): string {
  const len = Math.max(sanitizeSequenceStepsInput(raw).length, 1);
  return '0'.repeat(Math.min(len, SEQUENCE_WIDTH_MAX));
}
