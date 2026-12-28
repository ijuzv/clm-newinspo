import type { Prisma, PrismaClient } from '@clm/client-database';
import {
  ATTACHMENT_KIND,
  ATTACHMENT_SOURCE_VENDOR_NDA,
} from '../form-submissions/file-attachments.helper.js';
import {
  assertOwnedFileKey,
  tryPresignedDownloadUrl,
} from '../common/s3-presign.helper.js';
import { ApiError } from '../user-management/common/api-error.js';
import {
  approveNdaPatch,
  asNdaVerification,
  rejectNdaPatch,
  vendorNdaUploadPatch,
  type NdaVerification,
} from './nda-verification.js';
import {
  parseOrganisationNdaUpload,
  type OrganisationNdaUploadInput,
} from './organisation-nda.js';

type Db = PrismaClient | Prisma.TransactionClient;

export type VendorNdaDto = {
  organisationId: string;
  fileAttachmentId: string;
  originalFileName: string | null;
  fileType: string | null;
  downloadUrl: string | null;
  previewUrl: string | null;
  verified: NdaVerification;
};

/** Store vendor signed NDA. Review status returns to empty. */
export async function uploadVendorNda(
  db: Prisma.TransactionClient,
  organisationId: string,
  actorId: string,
  raw: OrganisationNdaUploadInput,
): Promise<VendorNdaDto> {
  const input = parseOrganisationNdaUpload(raw);
  const fileKey = assertOwnedFileKey(input.fileKey);
  const sizeInBytes =
    typeof input.sizeInBytes === 'number' && Number.isFinite(input.sizeInBytes)
      ? BigInt(Math.max(0, Math.trunc(input.sizeInBytes)))
      : null;

  const org = await db.organisations.findFirst({
    where: { id: organisationId, isActive: true },
    select: { id: true },
  });
  if (!org) {
    throw new ApiError('ENTITY_NOT_FOUND', 'Vendor organisation not found.');
  }

  const attachment = await db.fileAttachments.create({
    data: {
      sourceType: ATTACHMENT_SOURCE_VENDOR_NDA,
      sourceId: organisationId,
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

  const updated = await db.organisations.update({
    where: { id: organisationId },
    data: {
      fileAttachmentId: attachment.id,
      ...vendorNdaUploadPatch(),
      updatedBy: actorId,
      updatedAt: new Date(),
    },
    select: { id: true, verified: true },
  });

  const url = await tryPresignedDownloadUrl(attachment.fileKey);
  return {
    organisationId: updated.id,
    fileAttachmentId: attachment.id,
    originalFileName: attachment.originalFileName,
    fileType: attachment.fileType,
    downloadUrl: url,
    previewUrl: url,
    verified: asNdaVerification(updated.verified),
  };
}

/** Admin: load signed NDA for a vendor org via organisations.fileAttachmentId. */
export async function getVendorNdaByOrganisationId(
  db: Db,
  organisationId: string,
): Promise<VendorNdaDto | null> {
  const org = await db.organisations.findFirst({
    where: { id: organisationId },
    select: {
      id: true,
      fileAttachmentId: true,
      verified: true,
      ndaFileAttachment: {
        select: {
          id: true,
          originalFileName: true,
          fileType: true,
          fileKey: true,
          isActive: true,
        },
      },
    },
  });
  if (!org?.fileAttachmentId || !org.ndaFileAttachment?.isActive) {
    return null;
  }
  const url = await tryPresignedDownloadUrl(org.ndaFileAttachment.fileKey);
  return {
    organisationId: org.id,
    fileAttachmentId: org.fileAttachmentId,
    originalFileName: org.ndaFileAttachment.originalFileName,
    fileType: org.ndaFileAttachment.fileType,
    downloadUrl: url,
    previewUrl: url,
    verified: asNdaVerification(org.verified),
  };
}

async function loadNdaOrg(db: Db, organisationId: string) {
  const org = await db.organisations.findFirst({
    where: { id: organisationId },
    select: { id: true, fileAttachmentId: true, verified: true },
  });
  if (!org) {
    throw new ApiError('ENTITY_NOT_FOUND', 'Vendor organisation not found.');
  }
  return org;
}

function ndaPatchError(kind: 'missing-file' | 'comment-required' | 'comment-too-long'): never {
  if (kind === 'missing-file') {
    throw new ApiError('VALIDATION_ERROR', 'Vendor has not uploaded an NDA yet.');
  }
  if (kind === 'comment-required') {
    throw new ApiError('VALIDATION_ERROR', 'Rejection reason is required.');
  }
  throw new ApiError('VALIDATION_ERROR', 'Rejection reason is too long.');
}

/** Admin: mark vendor organisation NDA as Approved. */
export async function verifyVendorNda(
  db: Db,
  organisationId: string,
  actorId: string,
): Promise<{ id: string; verified: NdaVerification }> {
  const org = await loadNdaOrg(db, organisationId);
  const patch = approveNdaPatch(org);
  if (patch.kind === 'missing-file') ndaPatchError(patch.kind);
  if (patch.kind === 'already') {
    return { id: org.id, verified: asNdaVerification(org.verified) };
  }
  const updated = await db.organisations.update({
    where: { id: organisationId },
    data: {
      verified: patch.verified,
      rejectComments: patch.rejectComments,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
    select: { id: true, verified: true },
  });
  return { id: updated.id, verified: asNdaVerification(updated.verified) };
}

/** Admin: mark vendor organisation NDA as Rejected and clear the file. */
export async function rejectVendorNda(
  db: Db,
  organisationId: string,
  actorId: string,
  comment: string,
): Promise<{ id: string; verified: NdaVerification }> {
  const org = await loadNdaOrg(db, organisationId);
  const patch = rejectNdaPatch(org, comment);
  if (patch.kind !== 'ok') ndaPatchError(patch.kind);
  const updated = await db.organisations.update({
    where: { id: organisationId },
    data: {
      verified: patch.verified,
      fileAttachmentId: patch.fileAttachmentId,
      rejectComments: patch.rejectComments,
      updatedBy: actorId,
      updatedAt: new Date(),
    },
    select: { id: true, verified: true },
  });
  return { id: updated.id, verified: asNdaVerification(updated.verified) };
}
