/** Block / level / signer status enums and generic e-sign types (workflow-agnostic). */

export const BlockStatus = {
  Pending: 'Pending',
  Sent: 'Sent',
  Signing: 'Signing',
  WaitingForWitness: 'WaitingForWitness',
  Completed: 'Completed',
  Declined: 'Declined',
  Cancelled: 'Cancelled',
  Failed: 'Failed',
  Expired: 'Expired',
} as const;

export type BlockStatus = (typeof BlockStatus)[keyof typeof BlockStatus];

export const OverallStatus = {
  Pending: 'Pending',
  InProgress: 'InProgress',
  Completed: 'Completed',
  Declined: 'Declined',
  Cancelled: 'Cancelled',
  Failed: 'Failed',
} as const;

export type OverallStatus = (typeof OverallStatus)[keyof typeof OverallStatus];

export const SignerStatus = {
  Pending: 'Pending',
  Sent: 'Sent',
  Opened: 'Opened',
  Completed: 'Completed',
  Declined: 'Declined',
  Cancelled: 'Cancelled',
  Expired: 'Expired',
} as const;

export type SignerStatus = (typeof SignerStatus)[keyof typeof SignerStatus];

export type SigningRole = 'approver' | 'witness' | 'primary' | 'secondary';

export type SignatureBlock = 'level' | 'final';

export interface ResolvedSigner {
  name: string;
  email: string;
}

export interface StoredDocument {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  contentBase64: string;
}

export interface DocumentsState {
  signed: StoredDocument | null;
  auditLog: StoredDocument | null;
}

export interface ExternalState {
  submissionId: string | null;
  status: string | null;
  createdAt: string | null;
  completedAt: string | null;
}

export interface SignerState {
  name: string;
  email: string;
  status: SignerStatus;
  token?: string | null;
  tokenExpiresAt?: string | null;
  signingUrl?: string | null;
  documents: DocumentsState;
  sentAt?: string | null;
  openedAt?: string | null;
  signedAt?: string | null;
  declinedAt?: string | null;
  declineReason?: string | null;
  error?: string | null;
  lastWebhookEventId?: string | null;
  lastWebhookAt?: string | null;
}

export interface ApprovalLevelState {
  stepName: string;
  stepOrder: number;
  requiresWitness: boolean;
  status: BlockStatus;
  provider?: string | null;
  connectorId?: string | null;
  external: ExternalState;
  documents: DocumentsState;
  signers: {
    approver: SignerState;
    witness?: SignerState;
  };
}

export interface FinalCountersignatureState {
  requested: boolean;
  mode: 'automatic' | 'manual';
  /** True when secondary name+email were provided at initiate (mirror requiresWitness). */
  requiresSecondary: boolean;
  status: BlockStatus;
  provider?: string | null;
  connectorId?: string | null;
  external: ExternalState;
  documents: DocumentsState;
  signers: {
    primary: SignerState;
    secondary?: SignerState;
  };
}

export interface ContractSignatureRow {
  id: string;
  workflowRunId: string;
  attemptNumber: number;
  isCurrent: boolean;
  contractSubmissionId: string | null;
  workflowApprovalLevelId: string | null;
  envelopeId: string | null;
  provider: string | null;
  connectorId: string | null;
  contractTitle: string | null;
  callbackUrl: string | null;
  callbackSecret: string | null;
  overallStatus: string;
  approvalLevels: Record<string, ApprovalLevelState>;
  finalCountersignature: FinalCountersignatureState | null;
  createdBy: string | null;
  requestorEmail: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocusealApiSubmitter {
  id: number;
  email: string;
  role: string;
  slug: string;
  embed_src?: string;
  status?: string;
  submission_id?: number;
  external_id?: string;
}

export interface DocusealApiSubmission {
  id: number;
  status?: string;
  audit_log_url?: string;
  submitters: DocusealApiSubmitter[];
  documents?: Array<{ url?: string; name?: string }>;
}

export interface InitiateLevelSigningInput {
  contractSubmissionId: string;
  /** Optional; when set must equal `contractSubmissionId`. Defaults to contract id. */
  workflowRunId?: string;
  workflowApprovalLevelId?: string | null;
  levelKey: string;
  stepName: string;
  stepOrder: number;
  requiresWitness: boolean;
  approver: ResolvedSigner;
  witness?: ResolvedSigner;
  callbackUrl?: string;
  callbackSecret?: string;
  contractTitle?: string | null;
  createdBy?: string | null;
  requestorEmail?: string | null;
}

export interface InitiateFinalCountersignatureInput {
  contractSubmissionId: string;
  workflowRunId?: string;
  primary: ResolvedSigner;
  /** Optional — omit or leave blank for primary-only countersign. */
  secondary?: ResolvedSigner;
  callbackUrl?: string;
  callbackSecret?: string;
  mode?: 'automatic' | 'manual';
  contractTitle?: string | null;
  createdBy?: string | null;
  requestorEmail?: string | null;
}

export interface ResolveSigningSessionResult {
  mode: 'sign';
  role: SigningRole;
  block: SignatureBlock;
  documentTitle: string | null;
  embedSrc: string;
  levelKey?: string | null;
}

export const EsignCallbackEventKind = {
  LEVEL_COMPLETED: 'level.completed',
  RUN_COMPLETED: 'run.completed',
  DECLINED: 'declined',
  EXPIRED: 'expired',
} as const;

export type EsignCallbackEventKind =
  (typeof EsignCallbackEventKind)[keyof typeof EsignCallbackEventKind];

/** @deprecated Use EsignCallbackEventKind */
export const DocusealCallbackEventKind = EsignCallbackEventKind;
export type DocusealCallbackEventKind = EsignCallbackEventKind;

export interface EsignCallbackEvent {
  event: EsignCallbackEventKind;
  workflowRunId: string;
  contractSignatureId: string;
  attemptNumber: number;
  overallStatus: string;
  block?: SignatureBlock;
  levelKey?: string | null;
  role?: SigningRole;
  timestamp: string;
}

export type DocusealCallbackEvent = EsignCallbackEvent;

export interface EsignInviteParams {
  role: SigningRole;
  block: SignatureBlock;
  email: string;
  name?: string | null;
  magicLink: string;
  levelStepName?: string | null;
  contractSignatureId: string;
  levelKey?: string | null;
  /** When true, use esign_trigger template (resend link). */
  resend?: boolean;
}

export interface EsignNotificationPort {
  emitEsignInvite(params: EsignInviteParams): Promise<void>;
  emitEsignEvent?(params: {
    type: 'ESIGN_DECLINED' | 'ESIGN_EXPIRED';
    email?: string;
    context: Record<string, unknown>;
    idempotencyKey: string;
  }): Promise<void>;
}

/** App-owned S3 archive of the latest signed PDF (formSubmissions.signedAttachmentId). */
export interface EsignSignedPdfArchivePort {
  archive(input: {
    contractSubmissionId: string;
    pdf: Buffer;
    fileName: string;
  }): Promise<void>;
}

export class EsignError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'INVALID_TOKEN'
      | 'TOKEN_EXPIRED'
      | 'LINK_NOT_VALID'
      | 'NOT_FOUND'
      | 'WEBHOOK_UNAUTHORIZED'
      | 'VENDOR_API'
      | 'VALIDATION'
      | 'ATTEMPT_STALE',
  ) {
    super(message);
    this.name = 'EsignError';
  }
}

/** @deprecated Use EsignError */
export type DocusealInviteParams = EsignInviteParams;
export type DocusealNotificationPort = EsignNotificationPort;
export type DocusealSignedPdfArchivePort = EsignSignedPdfArchivePort;
