import { BadRequestException } from '@nestjs/common';
import type { Prisma, PrismaClient } from '@clm/client-database';

type file_attachment_kind = Prisma.fileAttachmentsCreateInput['kind'];
import { WORKFLOW_SETUP_RUNTIME } from '@clm/workflow';
import {
  assertOwnedFileKey,
  buildSubmissionFileKey,
  putObjectBytes,
  presignDownloadUrlsByFileKey,
} from '../common/s3-presign.helper.js';
import type { SaveFormSubmissionRequestDto } from './dto/request/save-form-submission.request.dto.js';
import { buildMsaPdfBytes } from './msa-pdf/build-msa-pdf.js';
import {
  formatMsaFieldValue,
  MSA_EMPTY_VALUE,
  type MsaPdfFieldMeta,
} from './msa-pdf/format-msa-field-value.js';
import {
  emptyParty,
  formatAddress,
} from './msa-pdf/msa-parties.js';

type Tx = Prisma.TransactionClient;
type PrismaLike = PrismaClient | Prisma.TransactionClient;

export const ATTACHMENT_SOURCE_FORM_SUBMISSION = 'form_submission';
export const ATTACHMENT_SOURCE_USER_PROFILE = 'user_profile';
export const ATTACHMENT_SOURCE_PLATFORM_SETTINGS = 'platform_settings';
export const ATTACHMENT_SOURCE_ORGANISATION = 'logo';
export const ATTACHMENT_SOURCE_RFP_CLARIFICATION = 'rfp_clarification';
export const ATTACHMENT_SOURCE_ORGANISATION_NDA = 'organisation_nda';
export const ATTACHMENT_SOURCE_VENDOR_NDA = 'vendor_nda';

export const ATTACHMENT_KIND = {
  field: 'field',
  msa: 'msa',
  msaGenerated: 'msa_generated',
  signed: 'signed',
  avatar: 'avatar',
  logo: 'logo',
  clarificationDocument: 'clarification_document',
  document: 'document',
  ndaDocument: 'nda_document',
} as const;

export type AttachmentWrite = {
  kind: string;
  fieldKey?: string | null;
  fileKey: string;
  originalFileName?: string | null;
  fileType?: string | null;
  sizeInBytes?: number | bigint | null;
};

export type CreatedAttachment = {
  id: string;
  kind: string;
  fieldKey: string | null;
  fileKey: string;
  originalFileName: string | null;
  fileType: string | null;
  sizeInBytes: number | null;
};

export type ExistingAttachmentRef = {
  id: string;
  kind: string;
  fieldKey: string | null;
  fileKey: string;
};

export type AttachmentReuseStep =
  | { action: 'reuse'; id: string; row: AttachmentWrite }
  | { action: 'create'; row: AttachmentWrite };

/** Match key: same kind + field + S3 fileKey → same attachment row. */
export function attachmentMatchKey(
  kind: string,
  fieldKey: string | null | undefined,
  fileKey: string,
): string {
  return `${kind}:${(fieldKey ?? '').trim()}:${fileKey.trim()}`;
}

/**
 * Reuse existing attachment ids when fileKey is unchanged; only plan creates
 * for new uploads. Leftover existing ids are deactivated.
 */
export function planAttachmentReuse(
  existing: ExistingAttachmentRef[],
  incoming: AttachmentWrite[],
): {
  ordered: AttachmentReuseStep[];
  deactivateIds: string[];
} {
  const pools = new Map<string, string[]>();
  for (const e of existing) {
    const key = attachmentMatchKey(e.kind, e.fieldKey, e.fileKey);
    const list = pools.get(key) ?? [];
    list.push(e.id);
    pools.set(key, list);
  }

  const used = new Set<string>();
  const ordered: AttachmentReuseStep[] = [];
  for (const row of incoming) {
    const key = attachmentMatchKey(row.kind, row.fieldKey, row.fileKey);
    const id = pools.get(key)?.shift();
    if (id) {
      used.add(id);
      ordered.push({ action: 'reuse', id, row });
    } else {
      ordered.push({ action: 'create', row });
    }
  }

  return {
    ordered,
    deactivateIds: existing.map((e) => e.id).filter((id) => !used.has(id)),
  };
}

/** Collect attachment rows from explicit DTO list + MSA uploads when needed=no. */
export function collectAttachmentWrites(
  dto: SaveFormSubmissionRequestDto,
): AttachmentWrite[] {
  const out: AttachmentWrite[] = [];
  const seen = new Set<string>();

  const push = (row: AttachmentWrite) => {
    const key = `${row.kind}:${row.fieldKey ?? ''}:${row.fileKey}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(row);
  };

  for (const a of dto.attachments ?? []) {
    const fileKey = a.fileKey?.trim();
    if (!fileKey) continue;
    push({
      kind: a.kind?.trim() || ATTACHMENT_KIND.field,
      fieldKey: a.fieldKey?.trim() || null,
      fileKey,
      originalFileName: a.originalFileName ?? null,
      fileType: a.contentType ?? null,
      sizeInBytes: a.sizeBytes ?? null,
    });
  }

  // Cap field attachments per fieldKey (multi max 10); MSA kept to first only below.
  const fieldCounts = new Map<string, number>();
  const capped: AttachmentWrite[] = [];
  for (const row of out) {
    if (row.kind !== ATTACHMENT_KIND.field) {
      capped.push(row);
      continue;
    }
    const fk = row.fieldKey ?? '';
    const n = fieldCounts.get(fk) ?? 0;
    if (n >= 10) continue;
    fieldCounts.set(fk, n + 1);
    capped.push(row);
  }
  out.length = 0;
  out.push(...capped);

  if (dto.msaDocumentsNeeded === 'no') {
    const msa = (dto.msaDocument ?? []).find((m) => m.path?.trim());
    if (msa?.path?.trim()) {
      push({
        kind: ATTACHMENT_KIND.msa,
        fieldKey: null,
        fileKey: msa.path.trim(),
        originalFileName: msa.name ?? null,
        fileType: msa.type ?? 'application/pdf',
        sizeInBytes: msa.size ?? null,
      });
    }
  }

  return out;
}

/**
 * Soft-deactivate removed attachments, reuse rows whose fileKey is unchanged,
 * insert only for new uploads, and update owner FKs on formSubmissions for
 * MSA / signed.
 */
export async function replaceFormSubmissionAttachments(
  tx: Tx,
  submissionId: string,
  rows: AttachmentWrite[],
  actorId: string,
): Promise<{
  created: CreatedAttachment[];
  msaAttachmentId: string | null;
  signedAttachmentId: string | null;
  /** fieldKey → attachment ids in write order */
  fieldAttachmentIdsByKey: Map<string, string[]>;
}> {
  const created: CreatedAttachment[] = [];
  const fieldAttachmentIdsByKey = new Map<string, string[]>();
  let msaAttachmentId: string | null = null;
  let signedAttachmentId: string | null = null;

  if (!rows.length) {
    return {
      created,
      msaAttachmentId,
      signedAttachmentId,
      fieldAttachmentIdsByKey,
    };
  }

  const kinds = [...new Set(rows.map((r) => r.kind))];
  const fieldKeys = [
    ...new Set(
      rows
        .filter((r) => r.kind === ATTACHMENT_KIND.field)
        .map((r) => r.fieldKey?.trim() || '')
        .filter(Boolean),
    ),
  ];

  const scopeOr: Prisma.fileAttachmentsWhereInput[] = [];
  if (fieldKeys.length) {
    scopeOr.push({
      kind: ATTACHMENT_KIND.field,
      fieldKey: { in: fieldKeys },
    });
  }
  for (const kind of kinds) {
    if (kind === ATTACHMENT_KIND.field) continue;
    scopeOr.push({ kind: kind as file_attachment_kind });
  }

  const existing =
    scopeOr.length === 0
      ? []
      : await tx.fileAttachments.findMany({
          where: {
            sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
            sourceId: submissionId,
            isActive: true,
            OR: scopeOr,
          },
          select: {
            id: true,
            kind: true,
            fieldKey: true,
            fileKey: true,
            originalFileName: true,
            fileType: true,
            sizeInBytes: true,
          },
        });

  const { ordered, deactivateIds } = planAttachmentReuse(existing, rows);

  if (deactivateIds.length) {
    await tx.fileAttachments.updateMany({
      where: { id: { in: deactivateIds } },
      data: {
        isActive: false,
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
  }

  const existingById = new Map(existing.map((e) => [e.id, e]));

  for (const step of ordered) {
    let resolved: CreatedAttachment;

    if (step.action === 'reuse') {
      const prev = existingById.get(step.id);
      if (!prev) {
        throw new Error(`attachment reuse miss: ${step.id}`);
      }
      resolved = {
        id: prev.id,
        kind: prev.kind,
        fieldKey: prev.fieldKey,
        fileKey: prev.fileKey,
        originalFileName: prev.originalFileName,
        fileType: prev.fileType,
        sizeInBytes:
          prev.sizeInBytes == null ? null : Number(prev.sizeInBytes),
      };
    } else {
      assertOwnedFileKey(step.row.fileKey);
      const inserted = await tx.fileAttachments.create({
        data: {
          sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
          sourceId: submissionId,
          kind: step.row.kind as file_attachment_kind,
          fieldKey: step.row.fieldKey ?? null,
          fileKey: step.row.fileKey,
          originalFileName: step.row.originalFileName ?? null,
          fileType: step.row.fileType ?? null,
          sizeInBytes:
            step.row.sizeInBytes == null
              ? null
              : BigInt(step.row.sizeInBytes),
          createdBy: actorId,
          updatedBy: actorId,
        },
        select: {
          id: true,
          kind: true,
          fieldKey: true,
          fileKey: true,
          originalFileName: true,
          fileType: true,
          sizeInBytes: true,
        },
      });
      resolved = {
        id: inserted.id,
        kind: inserted.kind,
        fieldKey: inserted.fieldKey,
        fileKey: inserted.fileKey,
        originalFileName: inserted.originalFileName,
        fileType: inserted.fileType,
        sizeInBytes:
          inserted.sizeInBytes == null ? null : Number(inserted.sizeInBytes),
      };
      created.push(resolved);
    }

    if (resolved.kind === ATTACHMENT_KIND.msa) {
      msaAttachmentId = resolved.id;
    } else if (resolved.kind === ATTACHMENT_KIND.signed) {
      signedAttachmentId = resolved.id;
    } else if (
      resolved.kind === ATTACHMENT_KIND.field &&
      resolved.fieldKey?.trim()
    ) {
      const key = resolved.fieldKey.trim();
      const list = fieldAttachmentIdsByKey.get(key) ?? [];
      list.push(resolved.id);
      fieldAttachmentIdsByKey.set(key, list);
    }
  }

  const submissionPatch: Prisma.FormSubmissionUncheckedUpdateInput = {
    updatedBy: actorId,
    updatedAt: new Date(),
  };
  if (msaAttachmentId) {
    submissionPatch.msaAttachmentId = msaAttachmentId;
  }
  if (signedAttachmentId) {
    submissionPatch.signedAttachmentId = signedAttachmentId;
  }
  if (msaAttachmentId || signedAttachmentId) {
    await tx.formSubmission.update({
      where: { id: submissionId },
      data: submissionPatch,
    });
  }

  return {
    created,
    msaAttachmentId,
    signedAttachmentId,
    fieldAttachmentIdsByKey,
  };
}

/**
 * Option A: set response.valueAttachmentId (+ valueText id list) for file fields.
 */
export async function linkFieldResponseAttachments(
  tx: Tx,
  submissionId: string,
  fields: Array<{ id: string; type: string | null; fieldKey: string | null }>,
  fieldAttachmentIdsByKey: Map<string, string[]>,
  actorId: string,
): Promise<void> {
  if (fieldAttachmentIdsByKey.size === 0) return;

  for (const field of fields) {
    if (field.type !== 'file') continue;
    const key = field.fieldKey?.trim() || field.id;
    const ids = fieldAttachmentIdsByKey.get(key);
    if (!ids?.length) continue;

    await tx.formSubmissionResponse.updateMany({
      where: { submissionId, fieldId: field.id },
      data: {
        valueAttachmentId: ids[0],
        valueText: JSON.stringify(ids),
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
  }
}

/** Soft-deactivate prior avatars, insert new row, set userProfiles.avatarAttachmentId. */
export async function replaceUserProfileAvatar(
  tx: Tx,
  profileId: string,
  avatar: {
    fileKey: string;
    originalFileName?: string | null;
    contentType?: string | null;
    sizeBytes?: number | null;
  },
  actorId: string,
): Promise<string> {
  const fileKey = assertOwnedFileKey(avatar.fileKey);

  const avatarWhere = {
    sourceType: ATTACHMENT_SOURCE_USER_PROFILE,
    sourceId: profileId,
    kind: ATTACHMENT_KIND.avatar,
    isActive: true,
  } as const;
  await tx.fileAttachments.updateMany({
    where: avatarWhere,
    data: {
      isActive: false,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });

  const inserted = await tx.fileAttachments.create({
    data: {
      sourceType: ATTACHMENT_SOURCE_USER_PROFILE,
      sourceId: profileId,
      kind: ATTACHMENT_KIND.avatar,
      fieldKey: null,
      fileKey,
      originalFileName: avatar.originalFileName?.trim() || null,
      fileType: avatar.contentType?.trim() || null,
      sizeInBytes: avatar.sizeBytes == null ? null : BigInt(avatar.sizeBytes),
      createdBy: actorId,
      updatedBy: actorId,
    },
    select: { id: true },
  });

  // Scalar SET: Prisma `connect` is a no-op when avatarAttachmentId is already set.
  await tx.userProfile.update({
    where: { id: profileId },
    data: {
      avatarAttachmentId: inserted.id,
      updatedBy: actorId,
      updatedAt: new Date(),
    } as Prisma.UserProfileUncheckedUpdateInput,
  });

  return inserted.id;
}

/** Soft-deactivate avatars and clear userProfiles.avatarAttachmentId. */
export async function clearUserProfileAvatar(
  tx: Tx,
  profileId: string,
  actorId: string,
): Promise<void> {
  const where = {
    sourceType: ATTACHMENT_SOURCE_USER_PROFILE,
    sourceId: profileId,
    kind: ATTACHMENT_KIND.avatar,
    isActive: true,
  } as const;
  await tx.fileAttachments.updateMany({
    where,
    data: {
      isActive: false,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });

  await tx.userProfile.update({
    where: { id: profileId },
    data: {
      avatarAttachmentId: null,
      updatedBy: actorId,
      updatedAt: new Date(),
    } as Prisma.UserProfileUncheckedUpdateInput,
  });
}

export type PlatformLogoVariant = 'light' | 'dark';

/** Soft-deactivate prior logos for a variant, insert new row, set logo FK. */
export async function replacePlatformLogo(
  tx: Tx,
  platformSettingsId: string,
  logo: {
    fileKey: string;
    originalFileName?: string | null;
    contentType?: string | null;
    sizeBytes?: number | null;
  },
  actorId: string,
  variant: PlatformLogoVariant = 'light',
): Promise<string> {
  const fileKey = assertOwnedFileKey(logo.fileKey);
  const fieldKey = variant;

  // Legacy light logos used fieldKey null — clear those when replacing light.
  await tx.fileAttachments.updateMany({
    where: {
      sourceType: ATTACHMENT_SOURCE_PLATFORM_SETTINGS,
      sourceId: platformSettingsId,
      kind: ATTACHMENT_KIND.logo,
      isActive: true,
      OR:
        variant === 'light'
          ? [{ fieldKey }, { fieldKey: null }]
          : [{ fieldKey }],
    },
    data: {
      isActive: false,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });

  const inserted = await tx.fileAttachments.create({
    data: {
      sourceType: ATTACHMENT_SOURCE_PLATFORM_SETTINGS,
      sourceId: platformSettingsId,
      kind: ATTACHMENT_KIND.logo,
      fieldKey,
      fileKey,
      originalFileName: logo.originalFileName?.trim() || null,
      fileType: logo.contentType?.trim() || null,
      sizeInBytes: logo.sizeBytes == null ? null : BigInt(logo.sizeBytes),
      createdBy: actorId,
      updatedBy: actorId,
    },
    select: { id: true },
  });

  await tx.platformSettings.update({
    where: { id: platformSettingsId },
    data: {
      ...(variant === 'dark'
        ? { darkLogoId: inserted.id }
        : { logoId: inserted.id }),
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });

  return inserted.id;
}

/** Soft-deactivate prior logos, insert new row, set organisations.logoId. */
export async function replaceOrganisationLogo(
  tx: Tx,
  organisationId: string,
  logo: {
    fileKey: string;
    originalFileName?: string | null;
    contentType?: string | null;
    sizeBytes?: number | null;
  },
  actorId: string,
): Promise<string> {
  const fileKey = assertOwnedFileKey(logo.fileKey);

  const logoWhere = {
    sourceType: ATTACHMENT_SOURCE_ORGANISATION,
    sourceId: organisationId,
    kind: ATTACHMENT_KIND.logo,
    isActive: true,
  } as const;
  await tx.fileAttachments.updateMany({
    where: logoWhere,
    data: {
      isActive: false,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });

  const inserted = await tx.fileAttachments.create({
    data: {
      sourceType: ATTACHMENT_SOURCE_ORGANISATION,
      sourceId: organisationId,
      kind: ATTACHMENT_KIND.logo,
      fieldKey: null,
      fileKey,
      originalFileName: logo.originalFileName?.trim() || null,
      fileType: logo.contentType?.trim() || null,
      sizeInBytes: logo.sizeBytes == null ? null : BigInt(logo.sizeBytes),
      createdBy: actorId,
      updatedBy: actorId,
    },
    select: { id: true },
  });

  await tx.organisations.update({
    where: { id: organisationId },
    data: {
      logoId: inserted.id,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });

  return inserted.id;
}

/** Soft-deactivate logos and clear organisations.logoId. */
export async function clearOrganisationLogo(
  tx: Tx,
  organisationId: string,
  actorId: string,
): Promise<void> {
  const where = {
    sourceType: ATTACHMENT_SOURCE_ORGANISATION,
    sourceId: organisationId,
    kind: ATTACHMENT_KIND.logo,
    isActive: true,
  } as const;
  await tx.fileAttachments.updateMany({
    where,
    data: {
      isActive: false,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });

  await tx.organisations.update({
    where: { id: organisationId },
    data: {
      logoId: null,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });
}

/** Soft-deactivate logos for a variant and clear the matching FK. */
export async function clearPlatformLogo(
  tx: Tx,
  platformSettingsId: string,
  actorId: string,
  variant: PlatformLogoVariant = 'light',
): Promise<void> {
  const fieldKey = variant;
  await tx.fileAttachments.updateMany({
    where: {
      sourceType: ATTACHMENT_SOURCE_PLATFORM_SETTINGS,
      sourceId: platformSettingsId,
      kind: ATTACHMENT_KIND.logo,
      isActive: true,
      OR:
        variant === 'light'
          ? [{ fieldKey }, { fieldKey: null }]
          : [{ fieldKey }],
    },
    data: {
      isActive: false,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });

  await tx.platformSettings.update({
    where: { id: platformSettingsId },
    data: {
      ...(variant === 'dark' ? { darkLogoId: null } : { logoId: null }),
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });
}

/** Optional logoId lookups must use a non-tx client — a miss/abort must not poison submit. */
async function resolveAttachmentFileKey(
  db: PrismaLike,
  logoId: string | null | undefined,
): Promise<string | null> {
  if (!logoId?.trim()) return null;
  const att = await db.fileAttachments.findFirst({
    where: { id: logoId, isActive: true },
    select: { fileKey: true },
  });
  return att?.fileKey?.trim() || null;
}

async function resolvePlatformLogoFileKey(db: PrismaLike): Promise<string | null> {
  try {
    const settings = await db.platformSettings.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
      select: { logoId: true },
    });
    return resolveAttachmentFileKey(db, settings?.logoId);
  } catch {
    // ponytail: logoId column missing until V74 applies — skip platform logo
    return null;
  }
}

async function resolveVendorLogoFileKey(
  db: PrismaLike,
  vendorCode: string,
): Promise<string | null> {
  try {
    const org = await db.organisations.findFirst({
      where: { organisationCode: vendorCode, isActive: true },
      select: { logoId: true },
    });
    return resolveAttachmentFileKey(db, org?.logoId);
  } catch {
    // ponytail: logoId column missing until V74 applies — skip vendor logo
    return null;
  }
}

async function applyTenantBrandingToServiceProvider(
  db: PrismaLike,
  serviceProvider: ReturnType<typeof emptyParty>,
): Promise<void> {
  try {
    const branding = await db.tenantBranding.findFirst({
      select: { companyName: true, replyToEmail: true },
      orderBy: { updatedAt: 'desc' },
    });
    if (branding?.companyName?.trim()) {
      serviceProvider.legalName = branding.companyName.trim();
    }
    if (branding?.replyToEmail?.trim()) {
      serviceProvider.email = branding.replyToEmail.trim();
    }
  } catch {
    // ponytail: branding optional
  }
}

async function resolveWorkflowSignersFromSetup(
  tx: Tx,
  formTemplateId: string,
): Promise<
  Array<{
    partyLabel: string;
    name: string;
    title?: string | null;
    email?: string | null;
  }>
> {
  // Same key as workflow instantiation: published setup is per form type, not template.
  const template = await tx.formTemplate.findFirst({
    where: { id: formTemplateId },
    select: { formTypeId: true },
  });
  if (!template?.formTypeId) return [];

  const setup = await tx.workflowSetups.findFirst({
    where: {
      status: WORKFLOW_SETUP_RUNTIME.status,
      isActive: WORKFLOW_SETUP_RUNTIME.isActive,
      OR: [
        { formTypeId: template.formTypeId },
        // Legacy backfill safety: old rows may have null setup.formTypeId.
        { formTemplates: { formTypeId: template.formTypeId } },
      ],
    },
    orderBy: { versionNumber: 'desc' },
    select: {
      workflowLevels: {
        where: { isActive: true },
        orderBy: { levelOrder: 'asc' },
        select: {
          levelOrder: true,
          approverType: true,
          roles: { select: { name: true, code: true } },
          workflowLevelOptions: { select: { esignEnabled: true } },
        },
      },
    },
  });

  const levels = setup?.workflowLevels ?? [];
  const esignLevels = levels.filter(
    (l) => l.workflowLevelOptions?.esignEnabled === true,
  );
  // Prefer e-sign levels; if none flagged, still show all active workflow levels.
  const chosen = esignLevels.length > 0 ? esignLevels : levels;

  return chosen.map((level) => {
    const roleName =
      level.roles?.name?.trim() ||
      level.roles?.code?.trim() ||
      (level.approverType === 'reporting_manager'
        ? 'Reporting Manager'
        : null) ||
      'Approver';
    return {
      partyLabel: `Level ${level.levelOrder} — ${roleName}`,
      name: '',
      title: roleName,
      email: null,
    };
  });
}

export async function generateAndStoreMsaPdf(input: {
  tx: Tx;
  /** Non-transaction client for optional logo reads (must not abort submit tx). */
  db: PrismaLike;
  submissionId: string;
  actorId: string;
  dto: SaveFormSubmissionRequestDto;
  fields: MsaPdfFieldMeta[];
}): Promise<{ fileKey: string; attachmentId: string }> {
  const budgetFallback = {
    amount:
      input.dto.contractValue?.amount != null
        ? String(input.dto.contractValue.amount)
        : null,
    currency: input.dto.contractValue?.currency?.trim() || null,
  };

  const skipTypes = new Set(['file', 'image', 'attachment', 'signature']);
  const fieldLines = input.fields
    .filter((field) => !field.type || !skipTypes.has(field.type))
    .map((field) => {
      const raw = input.dto.payload?.[field.key];
      return {
        label: field.label || field.key,
        value: formatMsaFieldValue(field, raw, budgetFallback),
      };
    })
    .filter((l) => l.value?.trim() && l.value.trim() !== MSA_EMPTY_VALUE);

  const submission = await input.tx.formSubmission.findFirst({
    where: { id: input.submissionId },
    select: {
      formSubmissionsCode: true,
      formTemplateId: true,
      requestorName: true,
      requestorEmail: true,
      contractStartDate: true,
      contractEndDate: true,
      formTemplate: { select: { title: true } },
    },
  });

  const budget =
    budgetFallback.amount != null
      ? formatMsaFieldValue(
          { key: 'budget', label: 'Budget', type: 'currency' },
          {
            amount: budgetFallback.amount,
            currency: budgetFallback.currency,
          },
          budgetFallback,
        )
      : null;

  const serviceProvider = emptyParty({ incorporationLaw: 'India' });
  const platformLogoUrl = await resolvePlatformLogoFileKey(input.db);
  await applyTenantBrandingToServiceProvider(input.db, serviceProvider);

  const vendorCode = input.dto.vendorCode?.trim() || null;
  let customer = emptyParty();
  let vendorLogoUrl: string | null = null;

  if (vendorCode) {
    const org = await input.tx.organisations.findFirst({
      where: { organisationCode: vendorCode, isActive: true },
      select: {
        organisationName: true,
        legalName: true,
        organisationType: true,
        industry: true,
        email: true,
        phone: true,
        fax: true,
        contactPersonName: true,
        addressLine1: true,
        addressLine2: true,
        landmark: true,
        zipCode: true,
        cities: { select: { name: true } },
        states: { select: { name: true } },
        countries: { select: { name: true } },
      },
    });
    if (org) {
      customer = emptyParty({
        legalName:
          org.legalName?.trim() ||
          org.organisationName?.trim() ||
          vendorCode,
        incorporationLaw: org.countries?.name?.trim() || '__________',
        address:
          formatAddress([
            org.addressLine1,
            org.addressLine2,
            org.landmark,
            org.cities?.name,
            org.states?.name,
            org.zipCode,
            org.countries?.name,
          ]) || '_____________',
        email: org.email,
        phone: org.phone,
        fax: org.fax,
        attention: org.contactPersonName,
        description:
          [org.organisationType, org.industry]
            .map((s) => s?.trim())
            .filter(Boolean)
            .join(' — ') || null,
      });
    } else {
      customer = emptyParty({ legalName: vendorCode });
    }
    vendorLogoUrl = await resolveVendorLogoFileKey(input.db, vendorCode);
  }

  let departmentName: string | null = input.dto.departmentCode?.trim() || null;
  if (departmentName) {
    const dept = await input.tx.department.findFirst({
      where: {
        OR: [{ code: departmentName }, { name: departmentName }],
        isActive: true,
      },
      select: { name: true },
    });
    if (dept?.name) departmentName = dept.name;
  }

  const requestorName =
    input.dto.requestorName?.trim() ||
    submission?.requestorName?.trim() ||
    null;
  const requestorEmail =
    input.dto.requestorEmail?.trim() ||
    submission?.requestorEmail?.trim() ||
    null;
  if (requestorName && !serviceProvider.attention) {
    serviceProvider.attention = requestorName;
  }
  if (requestorEmail && !serviceProvider.email) {
    serviceProvider.email = requestorEmail;
  }

  const primaryName = input.dto.primaryName?.trim();
  const primaryEmail = input.dto.primaryEmail?.trim();
  const signers = submission?.formTemplateId
    ? await resolveWorkflowSignersFromSetup(
        input.tx,
        submission.formTemplateId,
      )
    : [];

  const agreementDate =
    input.dto.contractStartDate?.trim() ||
    (submission?.contractStartDate
      ? submission.contractStartDate.toISOString().slice(0, 10)
      : null) ||
    new Date().toISOString().slice(0, 10);

  const endDate =
    input.dto.contractEndDate?.trim() ||
    (submission?.contractEndDate
      ? submission.contractEndDate.toISOString().slice(0, 10)
      : null);

  const bytes = await buildMsaPdfBytes({
    platformLogoUrl,
    vendorLogoUrl,
    contractCode: submission?.formSubmissionsCode ?? null,
    agreementDate,
    serviceProvider,
    customer,
    onsiteLocation: departmentName || customer.address || null,
    fieldLines,
    engagement: {
      purpose: submission?.formTemplate?.title?.trim() || null,
      fees: budget,
      startDate: agreementDate,
      endDate,
      department: departmentName,
      supplierContact:
        [requestorName, requestorEmail].filter(Boolean).join(' · ') || null,
      customerContact:
        [primaryName, primaryEmail].filter(Boolean).join(' · ') ||
        customer.attention ||
        null,
    },
    signers,
  });

  const fileKey = buildSubmissionFileKey('MSAGenerated', 'msa-generated.pdf');
  try {
    await putObjectBytes({
      fileKey,
      body: bytes,
      contentType: 'application/pdf',
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new BadRequestException(
      `Failed to store generated MSA PDF: ${detail.slice(0, 300)}`,
    );
  }

  const msaWhere = {
    sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
    sourceId: input.submissionId,
    kind: ATTACHMENT_KIND.msaGenerated,
    isActive: true,
  } as const;
  await input.tx.fileAttachments.updateMany({
    where: msaWhere,
    data: {
      isActive: false,
      updatedBy: input.actorId,
      updatedAt: new Date(),
    },
  });

  const inserted = await input.tx.fileAttachments.create({
    data: {
      sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
      sourceId: input.submissionId,
      kind: ATTACHMENT_KIND.msaGenerated,
      fieldKey: null,
      fileKey,
      originalFileName: 'msa-generated.pdf',
      fileType: 'application/pdf',
      sizeInBytes: BigInt(bytes.byteLength),
      createdBy: input.actorId,
      updatedBy: input.actorId,
    },
    select: { id: true },
  });

  await input.tx.formSubmission.update({
    where: { id: input.submissionId },
    data: {
      msaDocumentGenerated: true,
      msaGeneratedAttachmentId: inserted.id,
      updatedBy: input.actorId,
      updatedAt: new Date(),
    } satisfies Prisma.FormSubmissionUncheckedUpdateInput,
  });

  return { fileKey, attachmentId: inserted.id };
}

const MSA_PDF_DECORATIVE_FIELD_TYPES = new Set([
  'heading',
  'paragraph',
  'divider',
  'button',
  'banner',
  'spacer',
]);

export type FieldForAttachmentPersist = {
  id: string;
  type: string | null;
  fieldKey: string | null;
  label?: string | null;
  currencyCode?: string | null;
  inputOptions?: Array<{ id: string; optionValue: string }>;
};

/** Shared submit/import path: persist uploads, link field responses, optionally generate MSA. */
export async function persistFormSubmissionAttachmentsAndMaybeGenerateMsa(input: {
  tx: Tx;
  db: PrismaLike;
  submissionId: string;
  dto: SaveFormSubmissionRequestDto;
  fields: FieldForAttachmentPersist[];
  actorId: string;
  isSubmit: boolean;
}): Promise<void> {
  assertMsaUploadPresentWhenRequired(input.dto, input.isSubmit);
  const rows = collectAttachmentWrites(input.dto);
  const { fieldAttachmentIdsByKey } = await replaceFormSubmissionAttachments(
    input.tx,
    input.submissionId,
    rows,
    input.actorId,
  );
  await linkFieldResponseAttachments(
    input.tx,
    input.submissionId,
    input.fields,
    fieldAttachmentIdsByKey,
    input.actorId,
  );

  if (!input.isSubmit || input.dto.msaDocumentsNeeded !== 'yes') return;

  await generateAndStoreMsaPdf({
    tx: input.tx,
    db: input.db,
    submissionId: input.submissionId,
    actorId: input.actorId,
    dto: input.dto,
    fields: input.fields
      .filter((f) => f.type && !MSA_PDF_DECORATIVE_FIELD_TYPES.has(f.type))
      .map((f) => ({
        key: f.fieldKey?.trim() || f.id,
        label: f.label?.trim() || f.fieldKey?.trim() || f.id,
        type: f.type,
        currencyCode: f.currencyCode,
        options: (f.inputOptions ?? []).map((o) => ({
          id: o.id,
          optionValue: o.optionValue,
        })),
      })),
  });
}

/**
 * Upload a DocuSeal signed PDF to S3 and point formSubmissions.signedAttachmentId at it.
 * Soft-deactivates any prior active `signed` attachment for the submission.
 */
export async function storeSignedPdfOnSubmission(input: {
  prisma: PrismaLike;
  submissionId: string;
  pdf: Buffer;
  fileName?: string;
  actorId: string | null;
}): Promise<{ fileKey: string; attachmentId: string }> {
  const fileName = input.fileName?.trim() || 'contract-signed.pdf';
  const fileKey = buildSubmissionFileKey('Signed', fileName);
  await putObjectBytes({
    fileKey,
    body: input.pdf,
    contentType: 'application/pdf',
  });

  const now = new Date();
  const actorId = input.actorId;
  const signedWhere = {
    sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
    sourceId: input.submissionId,
    kind: ATTACHMENT_KIND.signed,
    isActive: true,
  } as const;
  await input.prisma.fileAttachments.updateMany({
    where: signedWhere,
    data: {
      isActive: false,
      ...(actorId ? { updatedBy: actorId } : {}),
      updatedAt: now,
    },
  });

  const inserted = await input.prisma.fileAttachments.create({
    data: {
      sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
      sourceId: input.submissionId,
      kind: ATTACHMENT_KIND.signed,
      fieldKey: null,
      fileKey,
      originalFileName: fileName,
      fileType: 'application/pdf',
      sizeInBytes: BigInt(input.pdf.byteLength),
      ...(actorId ? { createdBy: actorId, updatedBy: actorId } : {}),
    },
    select: { id: true },
  });

  await input.prisma.formSubmission.update({
    where: { id: input.submissionId },
    data: {
      signedAttachmentId: inserted.id,
      ...(actorId ? { updatedBy: actorId } : {}),
      updatedAt: now,
    } satisfies Prisma.FormSubmissionUncheckedUpdateInput,
  });

  return { fileKey, attachmentId: inserted.id };
}

/**
 * Register an already-uploaded S3 object as the submission signed PDF.
 * Soft-deactivates prior active `signed` rows; does not change form status.
 */
export async function registerSignedUploadFromFileKey(input: {
  prisma: PrismaLike;
  submissionId: string;
  fileKey: string;
  originalFileName?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
  actorId: string;
}): Promise<{ attachmentId: string }> {
  const fileKey = assertOwnedFileKey(input.fileKey);
  const fileName = input.originalFileName?.trim() || 'contract-signed.pdf';
  const fileType = input.contentType?.trim() || 'application/pdf';
  const now = new Date();

  const signedWhere = {
    sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
    sourceId: input.submissionId,
    kind: ATTACHMENT_KIND.signed,
    isActive: true,
  } as const;
  await input.prisma.fileAttachments.updateMany({
    where: signedWhere,
    data: {
      isActive: false,
      updatedBy: input.actorId,
      updatedAt: now,
    },
  });

  const inserted = await input.prisma.fileAttachments.create({
    data: {
      sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
      sourceId: input.submissionId,
      kind: ATTACHMENT_KIND.signed,
      fieldKey: null,
      fileKey,
      originalFileName: fileName,
      fileType,
      sizeInBytes:
        input.sizeBytes != null ? BigInt(input.sizeBytes) : null,
      createdBy: input.actorId,
      updatedBy: input.actorId,
    },
    select: { id: true },
  });

  await input.prisma.formSubmission.update({
    where: { id: input.submissionId },
    data: {
      signedAttachmentId: inserted.id,
      updatedBy: input.actorId,
      updatedAt: now,
    } satisfies Prisma.FormSubmissionUncheckedUpdateInput,
  });

  return { attachmentId: inserted.id };
}

export function assertMsaUploadPresentWhenRequired(
  dto: SaveFormSubmissionRequestDto,
  requireSubmit: boolean,
): void {
  if (!requireSubmit) return;
  if (dto.msaDocumentsNeeded !== 'no') return;
  const hasUpload =
    (dto.msaDocument?.some((m) => m.path?.trim()) ?? false) ||
    (dto.attachments?.some(
      (a) => a.kind === ATTACHMENT_KIND.msa && a.fileKey?.trim(),
    ) ??
      false);
  if (!hasUpload) {
    throw new BadRequestException(
      'MSA document upload is required when MSA documents needed is no',
    );
  }
}

export async function mapAttachmentsWithDownloadUrls(
  rows: Array<{
    id: string;
    kind: string;
    fieldKey: string | null;
    fileKey: string;
    originalFileName: string | null;
    fileType: string | null;
    sizeInBytes: bigint | null;
  }>,
): Promise<
  Array<{
    id: string;
    kind: string;
    fieldKey: string | null;
    fileKey: string;
    originalFileName: string | null;
    fileType: string | null;
    sizeInBytes: number | null;
    downloadUrl: string | null;
  }>
> {
  const urlByKey = await presignDownloadUrlsByFileKey(rows.map((r) => r.fileKey));
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    fieldKey: row.fieldKey,
    fileKey: row.fileKey,
    originalFileName: row.originalFileName,
    fileType: row.fileType,
    sizeInBytes: row.sizeInBytes == null ? null : Number(row.sizeInBytes),
    downloadUrl: urlByKey.get(row.fileKey.trim()) ?? null,
  }));
}

