import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@clm/client-database';
import {
  ATTACHMENT_KIND,
  ATTACHMENT_SOURCE_RFP_CLARIFICATION,
} from '../form-submissions/file-attachments.helper.js';
import { assertOwnedFileKey } from '../common/s3-presign.helper.js';

export type ClarificationDocumentInput = {
  fileKey: string;
  originalFileName?: string | null;
  fileType?: string | null;
  sizeInBytes?: number | null;
  categoryId: string;
  description?: string | null;
};

export function requireClarificationCategoryId(
  raw: string | null | undefined,
): string {
  const categoryId = raw?.trim() ?? '';
  if (!categoryId) {
    throw new BadRequestException('categoryId is required');
  }
  return categoryId;
}

/** Reply/ask files inherit the question category — never the client’s per-file pick. */
export function stampDocumentCategory(
  documents: ClarificationDocumentInput[],
  categoryId: string,
): ClarificationDocumentInput[] {
  return documents.map((d) => ({ ...d, categoryId }));
}

export type ClarificationDocumentDirection =
  | 'vendor_to_requestor'
  | 'requestor_to_vendor'
  | 'evaluator_to_vendor'
  | 'vendor_to_evaluator';

export function parseClarificationDocuments(
  raw: unknown,
  legacy?: {
    fileKey?: string | null;
    originalFileName?: string | null;
    fileType?: string | null;
    sizeInBytes?: number | null;
    categoryId?: string | null;
    description?: string | null;
  },
): ClarificationDocumentInput[] {
  if (Array.isArray(raw)) {
    return raw.map((row, index) => parseOneDocument(row, index));
  }
  if (legacy?.fileKey?.trim()) {
    return [
      {
        fileKey: legacy.fileKey.trim(),
        originalFileName: legacy.originalFileName ?? null,
        fileType: legacy.fileType ?? null,
        sizeInBytes: legacy.sizeInBytes ?? null,
        categoryId: legacy.categoryId?.trim() ?? '',
        description: legacy.description ?? null,
      },
    ];
  }
  return [];
}

function parseOneDocument(row: unknown, index: number): ClarificationDocumentInput {
  const item = (row ?? {}) as Record<string, unknown>;
  const fileKey =
    typeof item.fileKey === 'string' ? item.fileKey.trim() : '';
  if (!fileKey) {
    throw new BadRequestException(`documents[${index}].fileKey is required`);
  }
  const categoryId =
    typeof item.categoryId === 'string' ? item.categoryId.trim() : '';
  return {
    fileKey,
    originalFileName:
      typeof item.originalFileName === 'string'
        ? item.originalFileName.trim()
        : null,
    fileType:
      typeof item.fileType === 'string' ? item.fileType.trim() : null,
    sizeInBytes:
      typeof item.sizeInBytes === 'number' && Number.isFinite(item.sizeInBytes)
        ? item.sizeInBytes
        : null,
    categoryId,
    description:
      typeof item.description === 'string'
        ? item.description.trim() || null
        : null,
  };
}

export async function assertActiveCategoryIds(
  db: Prisma.TransactionClient,
  categoryIds: string[],
): Promise<void> {
  const unique = [...new Set(categoryIds)];
  if (!unique.length) return;
  const rows = await db.documentCategories.findMany({
    where: { id: { in: unique }, isActive: true },
    select: { id: true },
  });
  if (rows.length !== unique.length) {
    throw new BadRequestException('One or more categoryId values are invalid');
  }
}

export async function createRfpVendorQuestionDocuments(
  tx: Prisma.TransactionClient,
  input: {
    questionId: string;
    rfpId: string;
    actorId: string;
    direction: ClarificationDocumentDirection;
    documents: ClarificationDocumentInput[];
  },
): Promise<string[]> {
  if (!input.documents.length) return [];
  await assertActiveCategoryIds(tx, input.documents.map((d) => d.categoryId));
  const ids: string[] = [];
  for (const doc of input.documents) {
    const fileKey = assertOwnedFileKey(doc.fileKey);
    const fileNameFromKey = fileKey.split('/').pop() || null;
    const sizeInBytes =
      typeof doc.sizeInBytes === 'number' && Number.isFinite(doc.sizeInBytes)
        ? BigInt(Math.max(0, Math.trunc(doc.sizeInBytes)))
        : null;
    const attachment = await tx.fileAttachments.create({
      data: {
        sourceType: ATTACHMENT_SOURCE_RFP_CLARIFICATION,
        sourceId: input.questionId,
        kind: ATTACHMENT_KIND.clarificationDocument,
        fileKey,
        originalFileName: doc.originalFileName?.trim() || fileNameFromKey,
        fileType: doc.fileType?.trim() || null,
        sizeInBytes,
        createdBy: input.actorId,
        updatedBy: input.actorId,
      },
    });
    await tx.rfpVendorQuestionDocuments.create({
      data: {
        rfpVendorQuestionId: input.questionId,
        fileId: attachment.id,
        categoryId: doc.categoryId,
        description: doc.description ?? null,
        direction: input.direction,
        uploadedBy: input.actorId,
        createdBy: input.actorId,
        updatedBy: input.actorId,
      },
    });
    ids.push(attachment.id);
  }
  return ids;
}

export async function createProposalClarificationDocuments(
  tx: Prisma.TransactionClient,
  input: {
    clarificationId: string;
    actorId: string;
    direction: ClarificationDocumentDirection;
    documents: ClarificationDocumentInput[];
  },
): Promise<string[]> {
  if (!input.documents.length) return [];
  await assertActiveCategoryIds(tx, input.documents.map((d) => d.categoryId));
  const ids: string[] = [];
  for (const doc of input.documents) {
    const fileKey = assertOwnedFileKey(doc.fileKey);
    const fileNameFromKey = fileKey.split('/').pop() || null;
    const sizeInBytes =
      typeof doc.sizeInBytes === 'number' && Number.isFinite(doc.sizeInBytes)
        ? BigInt(Math.max(0, Math.trunc(doc.sizeInBytes)))
        : null;
    const attachment = await tx.fileAttachments.create({
      data: {
        sourceType: ATTACHMENT_SOURCE_RFP_CLARIFICATION,
        sourceId: input.clarificationId,
        kind: ATTACHMENT_KIND.clarificationDocument,
        fileKey,
        originalFileName: doc.originalFileName?.trim() || fileNameFromKey,
        fileType: doc.fileType?.trim() || null,
        sizeInBytes,
        createdBy: input.actorId,
        updatedBy: input.actorId,
      },
    });
    await tx.proposalClarificationDocuments.create({
      data: {
        proposalClarificationId: input.clarificationId,
        fileId: attachment.id,
        categoryId: doc.categoryId,
        description: doc.description ?? null,
        direction: input.direction,
        uploadedBy: input.actorId,
        createdBy: input.actorId,
        updatedBy: input.actorId,
      },
    });
    ids.push(attachment.id);
  }
  return ids;
}

export const CLARIFICATION_DOC_INCLUDE = {
  fileAttachments: {
    select: {
      id: true,
      originalFileName: true,
      fileType: true,
      fileKey: true,
    },
  },
  documentCategories: {
    select: { id: true, code: true, name: true },
  },
} as const;

export type ClarificationDocRow = {
  fileAttachments: {
    id: string;
    originalFileName: string | null;
    fileType: string | null;
    fileKey: string;
  } | null;
  documentCategories: { id: string; code: string; name: string } | null;
  description: string | null;
  direction: ClarificationDocumentDirection | null;
};
