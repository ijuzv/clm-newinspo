export type PlatformTheme = 'light' | 'dark' | 'system';
export type ScheduleFrequency =
  | 'seconds'
  | 'mins'
  | 'hours'
  | 'daily'
  | 'weekly'
  | 'monthly';
export type CodePart = 'sequence' | 'timestamp';

export type PlatformLogoUploadDto = {
  fileKey: string;
  originalFileName?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
};

export type PlatformSettingsDto = {
  id: string;
  theme: PlatformTheme;
  language: string;
  timezone: string;
  dateFormat: string;
  timeFormat: string;
  websiteTitle: string | null;
  logoId: string | null;
  /** Presigned URL for configurations editor / shell (light). */
  logoPreviewUrl: string | null;
  darkLogoId: string | null;
  /** Presigned URL for configurations editor / shell (dark). */
  darkLogoPreviewUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
};

export type UpdatePlatformSettingsDto = {
  theme?: PlatformTheme;
  language?: string;
  timezone?: string;
  dateFormat?: string;
  timeFormat?: string;
  websiteTitle?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  /** Set to upload meta to replace; null to clear; omit to leave unchanged. */
  logo?: PlatformLogoUploadDto | null;
  darkLogo?: PlatformLogoUploadDto | null;
};

export type CronJobDto = {
  id: string;
  jobName: string;
  description: string | null;
  scheduleFrequency: ScheduleFrequency | null;
  scheduleUnit: number | null;
  isActive: boolean;
  /** Fusion sync interval is editable in UI; others are display-only. */
  editable: boolean;
};

export type UpdateCronJobDto = {
  scheduleFrequency?: ScheduleFrequency;
  scheduleUnit?: number;
  isActive?: boolean;
};

export type ModulePrefixDto = {
  id: string;
  moduleId: string;
  systemPrefix: string;
  orgPrefix: string;
  numberMode: CodePart;
  timestampFormat: string;
  sequenceSteps: string;
  sequenceStart: number;
  currentId: string | null;
  skipWorkflowApprovals: boolean;
};

export type UpdateModulePrefixDto = {
  id: string;
  orgPrefix?: string;
  numberMode?: CodePart;
  timestampFormat?: string;
  sequenceSteps?: string;
  skipWorkflowApprovals?: boolean;
};

export type ModulePrefixKey =
  | 'rfp'
  | 'proposals'
  | 'evaluation'
  | 'formsubmissions'
  | 'contracts';

export function sanitizeOrgPrefix(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 5);
}

/** Matches `modulePrefixSettings.sequenceCode` VARCHAR(10). */
export const SEQUENCE_WIDTH_MAX = 10;

export function sequenceWidth(sequenceCode: string | null | undefined): number {
  const len = (sequenceCode ?? '0000').replace(/\D/g, '').length || 4;
  return Math.min(Math.max(len, 1), SEQUENCE_WIDTH_MAX);
}

/** Steps template: one or more zeros only. */
export function isZeroPadTemplate(raw: string): boolean {
  return /^0+$/.test(raw);
}

export function normalizeSequenceCode(
  sequenceCode: string | null | undefined,
): string {
  return '0'.repeat(sequenceWidth(sequenceCode));
}

/** Add zeros until `n` fits, or SEQUENCE_WIDTH_MAX. */
export function growSequenceWidth(width: number, n: number): number {
  let w = width;
  while (w < SEQUENCE_WIDTH_MAX && !sequenceFitsWidth(n, w)) {
    w += 1;
  }
  return w;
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

export function padSequence(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

export function sequenceFitsWidth(n: number, width: number): boolean {
  return n >= 1 && n <= 10 ** width - 1;
}

export function formatModuleCode(
  systemPrefix: string,
  orgPrefix: string,
  numberPart: string,
): string {
  return `${systemPrefix}-${orgPrefix}-${numberPart}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatTimestampToken(
  format: string | null | undefined,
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

export const FUSION_JOB_NAME = 'oracle-fusion-sync';

export type TriggerOffsetDirection = 'before' | 'after';

export type ScheduledTriggerDto = {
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

export type CreateScheduledTriggerDto = {
  triggerType: string;
  entityType: string;
  offsetDays: number;
  offsetDirection?: TriggerOffsetDirection;
  anchorField: string;
  action: string;
  payload?: unknown | null;
  isActive?: boolean;
};

export type UpdateScheduledTriggerDto = {
  offsetDays?: number;
};

export const CONTRACT_RENEWAL_TRIGGER_TYPE = 'contract_renewal';
export const SHOW_RENEWAL_BUTTON_ACTION = 'show_renewal_button';
