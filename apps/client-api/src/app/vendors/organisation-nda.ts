import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@clm/client-database';
import {
  ATTACHMENT_KIND,
  ATTACHMENT_SOURCE_ORGANISATION_NDA,
} from '../form-submissions/file-attachments.helper.js';
import {
  assertOwnedFileKey,
  tryPresignedDownloadUrl,
} from '../common/s3-presign.helper.js';
import { ApiError } from '../user-management/common/api-error.js';

type Db = PrismaClient | Prisma.TransactionClient;

export type OrganisationNdaUploadInput = {
  fileKey: string;
  originalFileName?: string | null;
  fileType?: string | null;
  sizeInBytes?: number | null;
};

export type OrganisationNdaDto = {
  id: string;
  fileAttachmentId: string;
  originalFileName: string | null;
  fileType: string | null;
  downloadUrl: string | null;
  previewUrl: string | null;
  createdAt: string;
};

/** Pick the newest NDA row for UI (history stays in DB). */
export function pickLatestOrganisationNda<T extends { createdAt: Date }>(
  rows: T[],
): T | null {
  if (!rows.length) return null;
  return rows.reduce((latest, row) =>
    row.createdAt > latest.createdAt ? row : latest,
  );
}

export async function getLatestOrganisationNda(
  db: Db,
): Promise<OrganisationNdaDto | null> {
  const include = {
    fileAttachments: {
      select: {
        id: true,
        originalFileName: true,
        fileType: true,
        fileKey: true,
      },
    },
  } as const;

  const active = await db.organisationNda.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'desc' },
    include,
  });
  if (active) return toDto(active);

  const row = await db.organisationNda.findFirst({
    orderBy: { createdAt: 'desc' },
    include,
  });
  if (!row) return null;
  return toDto(row);
}

export async function appendOrganisationNda(
  db: Prisma.TransactionClient,
  actorId: string,
  input: OrganisationNdaUploadInput,
): Promise<OrganisationNdaDto> {
  const fileKey = assertOwnedFileKey(input.fileKey);
  const ndaId = randomUUID();
  const sizeInBytes =
    typeof input.sizeInBytes === 'number' && Number.isFinite(input.sizeInBytes)
      ? BigInt(Math.max(0, Math.trunc(input.sizeInBytes)))
      : null;

  // Mark prior rows inactive for "current" queries; keep every row + attachment.
  await db.organisationNda.updateMany({
    where: { isActive: true },
    data: {
      isActive: false,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
  });

  const attachment = await db.fileAttachments.create({
    data: {
      sourceType: ATTACHMENT_SOURCE_ORGANISATION_NDA,
      sourceId: ndaId,
      kind: ATTACHMENT_KIND.ndaDocument,
      fileKey,
      originalFileName: input.originalFileName?.trim() || null,
      fileType: input.fileType?.trim() || null,
      sizeInBytes,
      createdBy: actorId,
      updatedBy: actorId,
    },
    select: {
      id: true,
      originalFileName: true,
      fileType: true,
      fileKey: true,
    },
  });

  const row = await db.organisationNda.create({
    data: {
      id: ndaId,
      fileAttachmentId: attachment.id,
      isActive: true,
      createdBy: actorId,
      updatedBy: actorId,
    },
    include: {
      fileAttachments: {
        select: {
          id: true,
          originalFileName: true,
          fileType: true,
          fileKey: true,
        },
      },
    },
  });

  return toDto(row);
}

export function parseOrganisationNdaUpload(
  body: OrganisationNdaUploadInput,
): OrganisationNdaUploadInput {
  const fileKey = body.fileKey?.trim() ?? '';
  if (!fileKey) {
    throw new ApiError('VALIDATION_ERROR', 'fileKey is required.');
  }
  return {
    fileKey,
    originalFileName: body.originalFileName ?? null,
    fileType: body.fileType ?? null,
    sizeInBytes:
      typeof body.sizeInBytes === 'number' && Number.isFinite(body.sizeInBytes)
        ? body.sizeInBytes
        : null,
  };
}

async function toDto(row: {
  id: string;
  fileAttachmentId: string;
  createdAt: Date;
  fileAttachments: {
    id: string;
    originalFileName: string | null;
    fileType: string | null;
    fileKey: string;
  };
}): Promise<OrganisationNdaDto> {
  const url = await tryPresignedDownloadUrl(row.fileAttachments.fileKey);
  return {
    id: row.id,
    fileAttachmentId: row.fileAttachmentId,
    originalFileName: row.fileAttachments.originalFileName,
    fileType: row.fileAttachments.fileType,
    downloadUrl: url,
    previewUrl: url,
    createdAt: row.createdAt.toISOString(),
  };
}
