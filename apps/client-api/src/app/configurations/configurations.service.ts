import { Injectable } from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { tryPresignedDownloadUrl } from '../common/s3-presign.helper.js';
import {
  clearPlatformLogo,
  replacePlatformLogo,
} from '../form-submissions/file-attachments.helper.js';
import { ApiError } from '../user-management/common/api-error.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  normalizeHexColor,
  resolveBrandColor,
} from './brand-colors.js';
import {
  FUSION_JOB_NAME,
  CONTRACT_RENEWAL_TRIGGER_TYPE,
  SHOW_RENEWAL_BUTTON_ACTION,
  formatModuleCode,
  formatTimestampToken,
  growSequenceWidth,
  isZeroPadTemplate,
  nextSequenceNumber,
  normalizeSequenceCode,
  padSequence,
  sanitizeOrgPrefix,
  sequenceFitsWidth,
  SEQUENCE_WIDTH_MAX,
  sequenceWidth,
  type CodePart,
  type CronJobDto,
  type ModulePrefixDto,
  type ModulePrefixKey,
  type PlatformSettingsDto,
  type PlatformTheme,
  type ScheduleFrequency,
  type ScheduledTriggerDto,
  type TriggerOffsetDirection,
  type UpdateCronJobDto,
  type UpdateModulePrefixDto,
  type UpdatePlatformSettingsDto,
  type UpdateScheduledTriggerDto,
} from './configurations.types.js';

const THEMES = new Set<PlatformTheme>(['light', 'dark', 'system']);
const CODE_PARTS = new Set<CodePart>(['sequence', 'timestamp']);
const FREQUENCIES = new Set<ScheduleFrequency>([
  'seconds',
  'mins',
  'hours',
  'daily',
  'weekly',
  'monthly',
]);

function isRfpPrefixModule(module: string | null | undefined): boolean {
  return (module ?? '').trim().toLowerCase() === 'rfp';
}

type PrefixTx = Prisma.TransactionClient;
type PrefixDb = PrismaService | PrefixTx;

type LockedPrefixRow = {
  id: string;
  systemPrefix: string | null;
  organizationPrefix: string | null;
  codePart: string | null;
  sequenceCode: string | null;
  timestampFormat: string | null;
  lastGeneratedCode: number | null;
};

const UNIQUE_RETRY_MAX = 50;

/**
 * Next `{system}-{org}-{seq|timestamp}` for a module. Sequence writes
 * lastGeneratedCode; timestamp does not. Call from the same TX as the insert
 * when possible so FOR UPDATE holds until commit.
 */
export async function allocateModuleCode(
  db: PrefixDb,
  module: ModulePrefixKey,
): Promise<string> {
  if (db instanceof PrismaService) {
    return db.$transaction((tx) => allocateModuleCodeInTx(tx, module));
  }
  return allocateModuleCodeInTx(db, module);
}

async function allocateModuleCodeInTx(
  tx: PrefixTx,
  module: ModulePrefixKey,
): Promise<string> {
  const rows = await tx.$queryRaw<LockedPrefixRow[]>`
    SELECT id, "systemPrefix", "organizationPrefix", "codePart", "sequenceCode",
           "timestampFormat", "lastGeneratedCode"
    FROM admin."modulePrefixSettings"
    WHERE module = ${module} AND "isActive" = true
    ORDER BY "createdAt" ASC
    FOR UPDATE
  `;
  const row = rows[0];
  if (!row) {
    throw new ApiError(
      'ENTITY_NOT_FOUND',
      `Module prefix settings not found for ${module}.`,
    );
  }

  const system = row.systemPrefix?.trim() ?? '';
  const org = sanitizeOrgPrefix(row.organizationPrefix ?? '');
  if (!system || !org) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'System prefix and organization prefix are required.',
    );
  }

  if (row.codePart === 'timestamp') {
    let now = new Date();
    for (let i = 0; i < UNIQUE_RETRY_MAX; i += 1) {
      const code = formatModuleCode(
        system,
        org,
        formatTimestampToken(row.timestampFormat, now),
      );
      if (!(await moduleCodeTaken(tx, module, code))) return code;
      now = new Date(now.getTime() + 1000);
    }
    throw new ApiError(
      'CODE_ALREADY_EXISTS',
      `Could not allocate a unique timestamp code for ${module}.`,
    );
  }

  let width = sequenceWidth(row.sequenceCode);
  let n = nextSequenceNumber(row.lastGeneratedCode);
  for (let i = 0; i < UNIQUE_RETRY_MAX; i += 1) {
    width = growSequenceWidth(width, n);
    if (!sequenceFitsWidth(n, width)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        `Sequence overflow for ${module}: Steps cannot grow past ${SEQUENCE_WIDTH_MAX} digits.`,
      );
    }
    const token = padSequence(n, width);
    const code = formatModuleCode(system, org, token);
    if (!(await moduleCodeTaken(tx, module, code))) {
      const sequenceCode = '0'.repeat(width);
      await tx.modulePrefixSettings.update({
        where: { id: row.id },
        data: {
          lastGeneratedCode: n,
          ...(sequenceCode !== (row.sequenceCode ?? '')
            ? { sequenceCode }
            : {}),
          updatedAt: new Date(),
        },
      });
      return code;
    }
    n += 1;
  }
  throw new ApiError(
    'CODE_ALREADY_EXISTS',
    `Could not allocate a unique sequence code for ${module}.`,
  );
}

async function moduleCodeTaken(
  tx: PrefixTx,
  module: ModulePrefixKey,
  code: string,
): Promise<boolean> {
  switch (module) {
    case 'formsubmissions': {
      const row = await tx.formSubmission.findFirst({
        where: { formSubmissionsCode: code },
        select: { id: true },
      });
      return !!row;
    }
    case 'rfp': {
      const row = await tx.rfpSubmissions.findFirst({
        where: { rfpNumber: code },
        select: { id: true },
      });
      return !!row;
    }
    case 'proposals': {
      const row = await tx.proposalSubmissions.findFirst({
        where: { proposalCode: code },
        select: { id: true },
      });
      return !!row;
    }
    case 'contracts': {
      const row = await tx.contractDetails.findFirst({
        where: { contractCode: code },
        select: { id: true },
      });
      return !!row;
    }
    case 'evaluation': {
      const row = await tx.proposalEvaluationApproval.findFirst({
        where: { evaluationNumber: code },
        select: { id: true },
      });
      return !!row;
    }
    default:
      return false;
  }
}

@Injectable()
export class ConfigurationsService {
  constructor(private readonly db: PrismaService) {}

  async getPlatform(): Promise<PlatformSettingsDto> {
    const row = await this.ensurePlatform();
    return this.mapPlatform(row);
  }

  async updatePlatform(
    session: UserSession,
    body: UpdatePlatformSettingsDto,
  ): Promise<PlatformSettingsDto> {
    const actorId = await resolveActorProfileId(this.db, session);
    const current = await this.ensurePlatform();

    if (body.theme !== undefined && !THEMES.has(body.theme)) {
      throw new ApiError('VALIDATION_ERROR', 'Invalid platform theme.');
    }

    const websiteTitle =
      body.websiteTitle === undefined
        ? undefined
        : body.websiteTitle === null
          ? null
          : body.websiteTitle.trim().slice(0, 120) || null;

    const primaryColor =
      body.primaryColor === undefined
        ? undefined
        : normalizeHexColor(body.primaryColor);
    if (body.primaryColor !== undefined && !primaryColor) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Primary color must be a hex value.',
      );
    }
    const secondaryColor =
      body.secondaryColor === undefined
        ? undefined
        : normalizeHexColor(body.secondaryColor);
    if (body.secondaryColor !== undefined && !secondaryColor) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Secondary color must be a hex value.',
      );
    }

    await this.db.$transaction(async (tx) => {
      await tx.platformSettings.update({
        where: { id: current.id },
        data: {
          ...(body.theme !== undefined ? { platformTheme: body.theme } : {}),
          ...(body.language !== undefined ? { language: body.language } : {}),
          ...(body.timezone !== undefined ? { timeZone: body.timezone } : {}),
          ...(body.dateFormat !== undefined
            ? { dateFormat: body.dateFormat }
            : {}),
          ...(body.timeFormat !== undefined
            ? { timeFormat: body.timeFormat }
            : {}),
          ...(websiteTitle !== undefined ? { websiteTitle } : {}),
          ...(primaryColor ? { primaryColor } : {}),
          ...(secondaryColor ? { secondaryColor } : {}),
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });

      if (body.logo === null) {
        await clearPlatformLogo(tx, current.id, actorId, 'light');
      } else if (body.logo !== undefined) {
        if (!body.logo.fileKey?.trim()) {
          throw new ApiError('VALIDATION_ERROR', 'Logo fileKey is required.');
        }
        await replacePlatformLogo(tx, current.id, body.logo, actorId, 'light');
      }

      if (body.darkLogo === null) {
        await clearPlatformLogo(tx, current.id, actorId, 'dark');
      } else if (body.darkLogo !== undefined) {
        if (!body.darkLogo.fileKey?.trim()) {
          throw new ApiError(
            'VALIDATION_ERROR',
            'Dark logo fileKey is required.',
          );
        }
        await replacePlatformLogo(
          tx,
          current.id,
          body.darkLogo,
          actorId,
          'dark',
        );
      }
    });

    const updated = await this.db.platformSettings.findUniqueOrThrow({
      where: { id: current.id },
    });
    return this.mapPlatform(updated);
  }

  async listCronJobs(): Promise<CronJobDto[]> {
    const rows = await this.db.cronJobs.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => this.mapCron(r));
  }

  async updateCronJob(
    session: UserSession,
    id: string,
    body: UpdateCronJobDto,
  ): Promise<CronJobDto> {
    const actorId = await resolveActorProfileId(this.db, session);
    const existing = await this.db.cronJobs.findFirst({
      where: { id, isActive: true },
    });
    if (!existing) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Cron job not found.');
    }

    if (existing.jobName !== FUSION_JOB_NAME) {
      throw new ApiError(
        'FORBIDDEN',
        'Only Oracle Fusion sync schedule can be edited.',
      );
    }

    if (
      body.scheduleFrequency !== undefined &&
      !FREQUENCIES.has(body.scheduleFrequency)
    ) {
      throw new ApiError('VALIDATION_ERROR', 'Invalid schedule frequency.');
    }

    if (
      body.scheduleUnit !== undefined &&
      (!Number.isFinite(body.scheduleUnit) || body.scheduleUnit < 1)
    ) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Schedule unit must be a positive integer.',
      );
    }

    const updated = await this.db.cronJobs.update({
      where: { id },
      data: {
        ...(body.scheduleFrequency !== undefined
          ? { scheduleFrequency: body.scheduleFrequency }
          : {}),
        ...(body.scheduleUnit !== undefined
          ? { scheduleUnit: body.scheduleUnit }
          : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });

    return this.mapCron(updated);
  }

  async listModulePrefixes(): Promise<ModulePrefixDto[]> {
    const rows = await this.db.modulePrefixSettings.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => this.mapPrefix(r));
  }

  async updateModulePrefixes(
    session: UserSession,
    items: UpdateModulePrefixDto[],
  ): Promise<ModulePrefixDto[]> {
    if (!Array.isArray(items) || items.length === 0) {
      throw new ApiError('VALIDATION_ERROR', 'At least one prefix is required.');
    }

    for (const item of items) {
      if (!item.id) {
        throw new ApiError('VALIDATION_ERROR', 'Prefix id is required.');
      }
      if (item.numberMode !== undefined && !CODE_PARTS.has(item.numberMode)) {
        throw new ApiError('VALIDATION_ERROR', 'Invalid code part mode.');
      }
    }

    const actorId = await resolveActorProfileId(this.db, session);
    const now = new Date();

    await this.db.$transaction(async (tx) => {
      for (const item of items) {
        const existing = await tx.modulePrefixSettings.findFirst({
          where: { id: item.id, isActive: true },
        });
        if (!existing) {
          throw new ApiError('ENTITY_NOT_FOUND', 'Prefix settings not found.');
        }

        const org =
          item.orgPrefix !== undefined
            ? sanitizeOrgPrefix(item.orgPrefix)
            : sanitizeOrgPrefix(existing.organizationPrefix ?? '');
        if (!org) {
          throw new ApiError(
            'VALIDATION_ERROR',
            'Organization prefix is required.',
          );
        }

        if (
          item.sequenceSteps !== undefined &&
          !isZeroPadTemplate(item.sequenceSteps.trim())
        ) {
          throw new ApiError(
            'VALIDATION_ERROR',
            'Sequence steps must contain only zeros.',
          );
        }

        const steps =
          item.sequenceSteps !== undefined
            ? normalizeSequenceCode(item.sequenceSteps)
            : normalizeSequenceCode(existing.sequenceCode);
        const last = existing.lastGeneratedCode;
        // lastGeneratedCode is an int cursor; only validate next seq fits Steps width.
        if (last != null && last > 0) {
          const width = sequenceWidth(steps);
          const next = nextSequenceNumber(last);
          if (!sequenceFitsWidth(next, width)) {
            throw new ApiError(
              'VALIDATION_ERROR',
              'Steps are too small for the last generated sequence.',
            );
          }
        }

        await tx.modulePrefixSettings.update({
          where: { id: item.id },
          data: {
            organizationPrefix: org,
            ...(item.numberMode !== undefined
              ? { codePart: item.numberMode }
              : {}),
            ...(item.timestampFormat !== undefined
              ? { timestampFormat: item.timestampFormat }
              : {}),
            ...(item.sequenceSteps !== undefined
              ? { sequenceCode: steps }
              : {}),
            ...(isRfpPrefixModule(existing.module) &&
            typeof item.skipWorkflowApprovals === 'boolean'
              ? { skipWorkflowApprovals: item.skipWorkflowApprovals }
              : {}),
            updatedBy: actorId,
            updatedAt: now,
          },
        });
      }
    });

    return this.listModulePrefixes();
  }

  async listTriggers(): Promise<ScheduledTriggerDto[]> {
    const rows = await this.db.scheduledTriggers.findMany({
      orderBy: [{ triggerType: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((r) => this.mapTrigger(r));
  }

  async updateTrigger(
    session: UserSession,
    id: string,
    body: UpdateScheduledTriggerDto,
  ): Promise<ScheduledTriggerDto> {
    const existing = await this.db.scheduledTriggers.findFirst({
      where: { id },
    });
    if (!existing) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Trigger not found.');
    }

    if (
      body.offsetDays === undefined ||
      !Number.isFinite(body.offsetDays) ||
      !Number.isInteger(body.offsetDays) ||
      body.offsetDays < 1
    ) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'offsetDays must be a whole number of at least 1.',
      );
    }

    const actorId = await resolveActorProfileId(this.db, session);
    const updated = await this.db.scheduledTriggers.update({
      where: { id },
      data: {
        offsetDays: body.offsetDays,
        offsetDirection: 'before',
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
    return this.mapTrigger(updated);
  }

  /**
   * Active contract renewal window rule (tenant-wide).
   * Used by repository renew eligibility.
   */
  async getContractRenewalOffsetDays(): Promise<number | null> {
    const row = await this.db.scheduledTriggers.findFirst({
      where: {
        isActive: true,
        triggerType: CONTRACT_RENEWAL_TRIGGER_TYPE,
        action: SHOW_RENEWAL_BUTTON_ACTION,
        entityType: 'contract',
      },
      orderBy: { updatedAt: 'desc' },
      select: { offsetDays: true, offsetDirection: true },
    });
    if (!row) return null;
    // ponytail: only `before` + contractEndDate is consumed for renew button
    if (row.offsetDirection !== 'before') return null;
    return row.offsetDays;
  }

  private async ensurePlatform() {
    const existing = await this.db.platformSettings.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
    });
    if (existing) return existing;

    return this.db.platformSettings.create({
      data: {
        platformTheme: 'system',
        language: 'en',
        timeZone: 'Asia/Kolkata',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: 'HH:mm',
        primaryColor: DEFAULT_PRIMARY_COLOR,
        secondaryColor: DEFAULT_SECONDARY_COLOR,
        isActive: true,
        updatedAt: new Date(),
      },
    });
  }

  private async mapPlatform(row: {
    id: string;
    platformTheme: string | null;
    language: string | null;
    timeZone: string | null;
    dateFormat: string | null;
    timeFormat: string | null;
    websiteTitle?: string | null;
    logoId: string | null;
    darkLogoId?: string | null;
    primaryColor?: string | null;
    secondaryColor?: string | null;
  }): Promise<PlatformSettingsDto> {
    const [logoPreviewUrl, darkLogoPreviewUrl] = await Promise.all([
      this.previewForLogoId(row.logoId),
      this.previewForLogoId(row.darkLogoId ?? null),
    ]);

    return {
      id: row.id,
      theme: (row.platformTheme ?? 'system') as PlatformTheme,
      language: row.language ?? 'en',
      timezone: row.timeZone ?? 'UTC',
      dateFormat: row.dateFormat ?? 'DD/MM/YYYY',
      timeFormat: row.timeFormat ?? 'HH:mm',
      websiteTitle: row.websiteTitle?.trim() || null,
      logoId: row.logoId,
      logoPreviewUrl,
      darkLogoId: row.darkLogoId ?? null,
      darkLogoPreviewUrl,
      primaryColor: resolveBrandColor(row.primaryColor, DEFAULT_PRIMARY_COLOR),
      secondaryColor: resolveBrandColor(
        row.secondaryColor,
        DEFAULT_SECONDARY_COLOR,
      ),
    };
  }

  private async previewForLogoId(
    logoId: string | null,
  ): Promise<string | null> {
    if (!logoId) return null;
    const att = await this.db.fileAttachments.findFirst({
      where: { id: logoId, isActive: true },
      select: { fileKey: true },
    });
    return (await tryPresignedDownloadUrl(att?.fileKey)) ?? null;
  }

  private mapCron(row: {
    id: string;
    jobName: string | null;
    description: string | null;
    scheduleFrequency: string | null;
    scheduleUnit: number | null;
    isActive: boolean;
  }): CronJobDto {
    const jobName = row.jobName ?? '';
    return {
      id: row.id,
      jobName,
      description: row.description,
      scheduleFrequency: row.scheduleFrequency as ScheduleFrequency | null,
      scheduleUnit: row.scheduleUnit,
      isActive: row.isActive,
      editable: jobName === FUSION_JOB_NAME,
    };
  }

  private mapPrefix(row: {
    id: string;
    module: string | null;
    systemPrefix: string | null;
    organizationPrefix: string | null;
    codePart: string | null;
    sequenceCode: string | null;
    timestampFormat: string | null;
    lastGeneratedCode: number | null;
    sequenceStart: number | null;
    skipWorkflowApprovals: boolean | null;
  }): ModulePrefixDto {
    return {
      id: row.id,
      moduleId: row.module ?? '',
      systemPrefix: row.systemPrefix ?? '',
      orgPrefix: row.organizationPrefix ?? '',
      numberMode: (row.codePart ?? 'sequence') as CodePart,
      timestampFormat: row.timestampFormat ?? 'YYYYMMDDHHmmss',
      sequenceSteps: normalizeSequenceCode(row.sequenceCode),
      sequenceStart: row.sequenceStart ?? 1,
      currentId:
        row.lastGeneratedCode != null ? String(row.lastGeneratedCode) : null,
      skipWorkflowApprovals: row.skipWorkflowApprovals === true,
    };
  }

  private mapTrigger(row: {
    id: string;
    triggerType: string;
    entityType: string;
    offsetDays: number;
    offsetDirection: string;
    anchorField: string;
    action: string;
    payload: unknown;
    isActive: boolean;
  }): ScheduledTriggerDto {
    return {
      id: row.id,
      triggerType: row.triggerType,
      entityType: row.entityType,
      offsetDays: row.offsetDays,
      offsetDirection: row.offsetDirection as TriggerOffsetDirection,
      anchorField: row.anchorField,
      action: row.action,
      payload: row.payload ?? null,
      isActive: row.isActive,
    };
  }
}
