import { clientFetch } from '../../../lib/query.js';
import { resolveBrandColors } from '../../../lib/preferences/brand-theme.js';
import {
  DATE_FORMAT_OPTIONS,
  TIME_FORMAT_OPTIONS,
  type CronJobRow,
  type DateFormatId,
  type ModulePrefixConfig,
  type NumberPartMode,
  type PlatformLanguage,
  type PlatformLogoUpload,
  type PlatformSettings,
  type PlatformTheme,
  type ScheduleFrequency,
  type ScheduledTrigger,
  type RfpCategory,
  type RfpCategoryListParams,
  type RfpCategoryPage,
  type TimeFormatId,
  type TimestampFormatId,
} from './types.js';

type PlatformApi = {
  id: string;
  theme: string;
  language: string;
  timezone: string;
  dateFormat: string;
  timeFormat: string;
  websiteTitle: string | null;
  logoId: string | null;
  logoPreviewUrl: string | null;
  darkLogoId: string | null;
  darkLogoPreviewUrl: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
};

type CronJobApi = {
  id: string;
  jobName: string;
  description: string | null;
  scheduleFrequency: ScheduleFrequency | null;
  scheduleUnit: number | null;
  isActive: boolean;
  editable: boolean;
};

type ModulePrefixApi = {
  id: string;
  moduleId: string;
  systemPrefix: string;
  orgPrefix: string;
  numberMode: NumberPartMode;
  timestampFormat: string;
  sequenceSteps: string;
  sequenceStart: number;
  currentId: string | null;
  skipWorkflowApprovals?: boolean;
};

function asTheme(v: string): PlatformTheme {
  return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
}

function asLanguage(v: string): PlatformLanguage {
  return v === 'ar' ? 'ar' : 'en';
}

function asDateFormat(v: string): DateFormatId {
  const allowed = DATE_FORMAT_OPTIONS as readonly string[];
  return (allowed.includes(v) ? v : 'DD/MM/YYYY') as DateFormatId;
}

function asTimeFormat(v: string): TimeFormatId {
  const allowed = TIME_FORMAT_OPTIONS as readonly string[];
  return (allowed.includes(v) ? v : 'HH:mm') as TimeFormatId;
}

function asTimestampFormat(v: string): TimestampFormatId {
  const allowed: TimestampFormatId[] = [
    'YYYYMMDDHHmmss',
    'DDMMYYYYHHmmss',
    'MMDDYYYYHHmmss',
  ];
  return (
    allowed.includes(v as TimestampFormatId) ? v : 'YYYYMMDDHHmmss'
  ) as TimestampFormatId;
}

function mapPlatform(row: PlatformApi): PlatformSettings {
  return {
    id: row.id,
    theme: asTheme(row.theme),
    language: asLanguage(row.language),
    timezone: row.timezone || 'UTC',
    dateFormat: asDateFormat(row.dateFormat),
    timeFormat: asTimeFormat(row.timeFormat),
    websiteTitle: row.websiteTitle?.trim() || null,
    logoId: row.logoId,
    logoPreviewUrl: row.logoPreviewUrl,
    darkLogoId: row.darkLogoId,
    darkLogoPreviewUrl: row.darkLogoPreviewUrl,
    ...resolveBrandColors(row.primaryColor, row.secondaryColor),
  };
}

function mapPrefix(row: ModulePrefixApi): ModulePrefixConfig {
  return {
    id: row.id,
    moduleId: row.moduleId,
    systemPrefix: row.systemPrefix,
    orgPrefix: row.orgPrefix,
    numberMode: row.numberMode === 'timestamp' ? 'timestamp' : 'sequence',
    timestampFormat: asTimestampFormat(row.timestampFormat),
    sequenceSteps: row.sequenceSteps || '0000',
    sequenceStart: row.sequenceStart ?? 1,
    currentId: row.currentId,
    skipWorkflowApprovals: row.skipWorkflowApprovals === true,
  };
}

export type UpdatePlatformBody = {
  theme: PlatformTheme;
  language: PlatformLanguage;
  timezone: string;
  dateFormat: DateFormatId;
  timeFormat: TimeFormatId;
  websiteTitle?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  logo?: PlatformLogoUpload | null;
  darkLogo?: PlatformLogoUpload | null;
};

export const configurationsApi = {
  listCategories: (params: RfpCategoryListParams) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') query.set(key, String(value));
    });
    return clientFetch<RfpCategoryPage>(`/configurations/categories?${query}`);
  },

  createCategory: (name: string) =>
    clientFetch<RfpCategory>('/configurations/categories', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  getPlatform: async () =>
    mapPlatform(await clientFetch<PlatformApi>('/configurations/platform')),

  updatePlatform: async (body: UpdatePlatformBody) =>
    mapPlatform(
      await clientFetch<PlatformApi>('/configurations/platform', {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    ),

  listCronJobs: () =>
    clientFetch<CronJobApi[]>('/configurations/cron-jobs').then(
      (rows) => rows as CronJobRow[],
    ),

  updateCronJob: (id: string, body: { scheduleUnit: number }) =>
    clientFetch<CronJobApi>(`/configurations/cron-jobs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }).then((row) => row as CronJobRow),

  listModulePrefixes: async () =>
    (
      await clientFetch<ModulePrefixApi[]>('/configurations/module-prefixes')
    ).map(mapPrefix),

  updateModulePrefixes: async (items: ModulePrefixConfig[]) =>
    (
      await clientFetch<ModulePrefixApi[]>('/configurations/module-prefixes', {
        method: 'PUT',
        body: JSON.stringify({
          items: items.map((p) => ({
            id: p.id,
            orgPrefix: p.orgPrefix,
            numberMode: p.numberMode,
            timestampFormat: p.timestampFormat,
            sequenceSteps: p.sequenceSteps,
            skipWorkflowApprovals: p.skipWorkflowApprovals,
          })),
        }),
      })
    ).map(mapPrefix),

  listTriggers: () =>
    clientFetch<ScheduledTrigger[]>('/configurations/triggers'),

  updateTrigger: (id: string, body: { offsetDays: number }) =>
    clientFetch<ScheduledTrigger>(`/configurations/triggers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
};
