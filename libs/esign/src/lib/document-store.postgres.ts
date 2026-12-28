import { Prisma, type PrismaClient } from '@clm/client-database';
import type {
  DocumentStore,
  DocumentStoreRetrieveInput,
  DocumentStoreSaveInput,
  DocumentStoreSignerSaveInput,
  RetrievedDocument,
} from './document-store.js';
import type { StoredDocument } from './esign.types.js';

type PrismaLike = PrismaClient | Prisma.TransactionClient;

/**
 * Stores document bytes as base64 inside contractSignatures JSONB.
 * Call only from TX2 (never while TX1 holds FOR UPDATE across DocuSeal HTTP).
 */
export class PostgresDocumentStore implements DocumentStore {
  constructor(private readonly prisma: PrismaLike) {}

  withClient(client: PrismaLike): PostgresDocumentStore {
    return new PostgresDocumentStore(client);
  }

  async save(input: DocumentStoreSaveInput): Promise<void> {
    const doc: StoredDocument = {
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.content.byteLength,
      contentBase64: input.content.toString('base64'),
    };
    const docJson = JSON.stringify(doc);

    if (input.block === 'level') {
      if (!input.levelKey) {
        throw new Error('levelKey required for level document save');
      }
      await this.prisma.$executeRaw`
        UPDATE signature."contractSignatures"
        SET
          "approvalLevels" = jsonb_set(
            COALESCE("approvalLevels", '{}'::jsonb),
            ARRAY[${input.levelKey}::text, 'documents', ${input.kind}::text],
            ${docJson}::jsonb,
            true
          ),
          "updatedAt" = now()
        WHERE "workflowRunId" = ${input.workflowRunId}::uuid AND "isCurrent" = true
      `;
      return;
    }

    await this.prisma.$executeRaw`
      UPDATE signature."contractSignatures"
      SET
        "finalCountersignature" = jsonb_set(
          COALESCE("finalCountersignature", '{}'::jsonb),
          ARRAY['documents', ${input.kind}::text],
          ${docJson}::jsonb,
          true
        ),
        "updatedAt" = now()
      WHERE "workflowRunId" = ${input.workflowRunId}::uuid AND "isCurrent" = true
    `;
  }

  async saveSignerDocument(input: DocumentStoreSignerSaveInput): Promise<void> {
    const doc: StoredDocument = {
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.content.byteLength,
      contentBase64: input.content.toString('base64'),
    };
    const docJson = JSON.stringify(doc);

    if (input.block === 'level') {
      if (!input.levelKey) {
        throw new Error('levelKey required for signer document save');
      }
      await this.prisma.$executeRaw`
        UPDATE signature."contractSignatures"
        SET
          "approvalLevels" = jsonb_set(
            COALESCE("approvalLevels", '{}'::jsonb),
            ARRAY[
              ${input.levelKey}::text,
              'signers',
              ${input.role}::text,
              'documents',
              ${input.kind}::text
            ],
            ${docJson}::jsonb,
            true
          ),
          "updatedAt" = now()
        WHERE "workflowRunId" = ${input.workflowRunId}::uuid AND "isCurrent" = true
      `;
      return;
    }

    await this.prisma.$executeRaw`
      UPDATE signature."contractSignatures"
      SET
        "finalCountersignature" = jsonb_set(
          COALESCE("finalCountersignature", '{}'::jsonb),
          ARRAY['signers', ${input.role}::text, 'documents', ${input.kind}::text],
          ${docJson}::jsonb,
          true
        ),
        "updatedAt" = now()
      WHERE "workflowRunId" = ${input.workflowRunId}::uuid AND "isCurrent" = true
    `;
  }

  async retrieve(
    input: DocumentStoreRetrieveInput,
  ): Promise<RetrievedDocument | null> {
    const rows = await this.prisma.$queryRaw<
      Array<{ doc: StoredDocument | null }>
    >`
      SELECT CASE
        WHEN ${input.block} = 'level' THEN
          "approvalLevels" -> ${input.levelKey} -> 'documents' -> ${input.kind}
        ELSE
          "finalCountersignature" -> 'documents' -> ${input.kind}
      END AS doc
      FROM signature."contractSignatures"
      WHERE "workflowRunId" = ${input.workflowRunId}::uuid AND "isCurrent" = true
      LIMIT 1
    `;

    return storedToRetrieved(rows[0]?.doc);
  }
}

function storedToRetrieved(
  raw: StoredDocument | null | undefined,
): RetrievedDocument | null {
  if (!raw || typeof raw !== 'object' || !('contentBase64' in raw)) {
    return null;
  }
  if (!raw.contentBase64) return null;
  return {
    content: Buffer.from(raw.contentBase64, 'base64'),
    mimeType: raw.mimeType || 'application/pdf',
    fileName: raw.fileName || 'contract.pdf',
  };
}
