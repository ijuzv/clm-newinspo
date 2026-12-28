import type { SigningRole } from './esign.types.js';

export interface DocumentStoreSaveInput {
  workflowRunId: string;
  block: 'level' | 'final';
  levelKey: string | null;
  kind: 'signed' | 'auditLog';
  fileName: string;
  mimeType: string;
  content: Buffer;
}

export interface DocumentStoreRetrieveInput {
  workflowRunId: string;
  block: 'level' | 'final';
  levelKey: string | null;
  kind: 'signed' | 'auditLog';
}

export interface DocumentStoreSignerSaveInput {
  workflowRunId: string;
  block: 'level' | 'final';
  levelKey: string | null;
  role: SigningRole;
  kind: 'signed' | 'auditLog';
  fileName: string;
  mimeType: string;
  content: Buffer;
}

export interface RetrievedDocument {
  content: Buffer;
  mimeType: string;
  fileName: string;
}

/**
 * Storage abstraction for signed PDFs / audit logs (block + signer snapshots in JSONB).
 */
export interface DocumentStore {
  save(input: DocumentStoreSaveInput): Promise<void>;
  retrieve(
    input: DocumentStoreRetrieveInput,
  ): Promise<RetrievedDocument | null>;
  saveSignerDocument(input: DocumentStoreSignerSaveInput): Promise<void>;
}
