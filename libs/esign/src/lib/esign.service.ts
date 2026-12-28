import { Prisma, type PrismaClient } from '@clm/client-database';
import { createEsignAdapter } from './adapters/create-esign-adapter.js';
import { esignEnvelopeNeedsPdfLoad } from './adapters/docuseal/docuseal-pdf-load.js';
import type {
  EsignConnector,
  EsignConnectorResolver,
  EsignPdfSourcePort,
  EsignWebhookKind,
  ResolvedEsignConnector,
} from './esign.connector.js';
import { postDocusealCallback } from './esign.callback.js';
import type { DocumentStore } from './document-store.js';
import { PostgresDocumentStore } from './document-store.postgres.js';
import {
  canTransition,
  deriveOverallStatus,
  preferSignedForNextEnvelope,
} from './esign.status.js';
import {
  generateSigningToken,
  ttlMsForRole,
  verifySigningToken,
  type LinkTtlConfig,
  type SigningTokenClaims,
} from './esign.tokens.js';
import {
  cancelRunAfterDecline,
  collectSubmissionIds,
} from './esign.decline.js';
import {
  syncContractAfterBlockSigned,
  syncContractOnDecline,
  syncContractOnEsignInitiate,
  syncCounterpartySignRetriggered,
  syncWitnessSignInitiated,
} from './contract-signature.sync.js';
import { clientUserIdForSigner } from './esign.roles.js';
import {
  BlockStatus,
  DocusealCallbackEventKind,
  EsignError,
  OverallStatus,
  SignerStatus,
  type ApprovalLevelState,
  type ContractSignatureRow,
  type DocusealCallbackEvent,
  type EsignNotificationPort,
  type EsignSignedPdfArchivePort,
  type ExternalState,
  type FinalCountersignatureState,
  type InitiateFinalCountersignatureInput,
  type InitiateLevelSigningInput,
  type EsignInviteParams,
  type ResolveSigningSessionResult,
  type ResolvedSigner,
  type SignatureBlock,
  type SignerState,
  type SigningRole,
} from './esign.types.js';

const RESTART_MESSAGE =
  'This contract has been restarted — request a new signing link';

export interface EsignServiceConfig {
  tokenSecret: string;
  /** Public web origin for magic links, e.g. http://localhost:4200 */
  appBaseUrl: string;
  /** Public API origin for email signing links, e.g. http://localhost:3000 */
  esignLinkBaseUrl: string;
  linkTtl?: LinkTtlConfig;
}

type PrismaLike = PrismaClient;

type SignerLocation = {
  block: SignatureBlock;
  levelKey: string | null;
  role: SigningRole;
  signer: SignerState;
};

type BlockLocation = {
  block: SignatureBlock;
  levelKey: string | null;
};

function emptyExternal(): ExternalState {
  return {
    submissionId: null,
    status: null,
    createdAt: null,
    completedAt: null,
  };
}

/** Secondary is required only when both name and email are present (mirror witness). */
function hasSecondarySigner(
  secondary: ResolvedSigner | null | undefined,
): boolean {
  return !!(secondary?.name?.trim() && secondary?.email?.trim());
}

function emptySigner(name: string, email: string): SignerState {
  return {
    name,
    email,
    status: SignerStatus.Pending,
    token: null,
    tokenExpiresAt: null,
    signingUrl: null,
    documents: { signed: null, auditLog: null },
    sentAt: null,
    openedAt: null,
    signedAt: null,
    declinedAt: null,
    declineReason: null,
    error: null,
    lastWebhookEventId: null,
    lastWebhookAt: null,
  };
}

function emptyDocuments() {
  return { signed: null, auditLog: null };
}

const IN_FLIGHT_BLOCK = new Set<string>([
  BlockStatus.Sent,
  BlockStatus.Signing,
  BlockStatus.WaitingForWitness,
]);

function isInFlightBlock(status: string): boolean {
  return IN_FLIGHT_BLOCK.has(status);
}

function signerStillOpen(status: string): boolean {
  return (
    status !== SignerStatus.Completed &&
    status !== SignerStatus.Declined &&
    status !== SignerStatus.Cancelled &&
    status !== SignerStatus.Expired
  );
}

function remainingSignersForBlock(
  block: SignatureBlock,
  target: ApprovalLevelState | FinalCountersignatureState,
): Array<{ role: SigningRole; email: string; name: string }> {
  const out: Array<{ role: SigningRole; email: string; name: string }> = [];
  if (block === 'level') {
    const level = target as ApprovalLevelState;
    if (signerStillOpen(level.signers.approver.status)) {
      out.push({
        role: 'approver',
        email: level.signers.approver.email,
        name: level.signers.approver.name,
      });
    }
    if (
      level.requiresWitness &&
      level.signers.witness &&
      signerStillOpen(level.signers.witness.status)
    ) {
      out.push({
        role: 'witness',
        email: level.signers.witness.email,
        name: level.signers.witness.name,
      });
    }
    return out;
  }
  const final = target as FinalCountersignatureState;
  if (signerStillOpen(final.signers.primary.status)) {
    out.push({
      role: 'primary',
      email: final.signers.primary.email,
      name: final.signers.primary.name,
    });
  }
  if (
    final.requiresSecondary &&
    final.signers.secondary &&
    signerStillOpen(final.signers.secondary.status)
  ) {
    out.push({
      role: 'secondary',
      email: final.signers.secondary.email,
      name: final.signers.secondary.name,
    });
  }
  return out;
}

function webhookKindToLegacyEvent(kind: EsignWebhookKind): string {
  if (kind === 'opened') return 'form.viewed';
  if (kind === 'completed' || kind === 'envelope-completed') return 'form.completed';
  if (kind === 'declined') return 'form.declined';
  if (kind === 'expired') return 'submission.expired';
  return 'form.viewed';
}

function parseApprovalLevels(raw: unknown): Record<string, ApprovalLevelState> {
  if (!raw || typeof raw !== 'object') return {};
  return raw as Record<string, ApprovalLevelState>;
}

function parseFinal(raw: unknown): FinalCountersignatureState | null {
  if (!raw || typeof raw !== 'object') return null;
  return raw as FinalCountersignatureState;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function asUuidOrUndefined(value: string | null | undefined): string | undefined {
  if (value == null) return undefined;
  const trimmed = value.trim();
  return UUID_RE.test(trimmed) ? trimmed : undefined;
}

function mapRow(row: {
  id: string;
  workflowRunId: string;
  attemptNumber: number;
  isCurrent: boolean;
  contractSubmissionId: string | null;
  workflowApprovalLevelId?: string | null;
  envelopeId?: string | null;
  provider?: string | null;
  connectorId?: string | null;
  contractTitle: string | null;
  callbackUrl?: string | null;
  callbackSecret?: string | null;
  overallStatus: string;
  approvalLevels: unknown;
  finalCountersignature: unknown;
  createdBy: string | null;
  requestorEmail?: string | null;
  createdAt: Date;
  updatedAt: Date;
}): ContractSignatureRow {
  return {
    id: row.id,
    workflowRunId: row.workflowRunId,
    attemptNumber: row.attemptNumber,
    isCurrent: row.isCurrent,
    contractSubmissionId: row.contractSubmissionId,
    workflowApprovalLevelId: row.workflowApprovalLevelId ?? null,
    envelopeId: row.envelopeId ?? null,
    provider: row.provider ?? null,
    connectorId: row.connectorId ?? null,
    contractTitle: row.contractTitle,
    callbackUrl: row.callbackUrl ?? null,
    callbackSecret: row.callbackSecret ?? null,
    overallStatus: row.overallStatus,
    approvalLevels: parseApprovalLevels(row.approvalLevels),
    finalCountersignature: parseFinal(row.finalCountersignature),
    createdBy: row.createdBy,
    requestorEmail: row.requestorEmail ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function isSigningStatusAllowed(status: string): boolean {
  return (
    status === SignerStatus.Sent ||
    status === SignerStatus.Opened ||
    status === SignerStatus.Pending
  );
}

const RESENDABLE_STATUSES = new Set<string>([
  SignerStatus.Sent,
  SignerStatus.Opened,
]);

/**
 * Connector-backed e-sign orchestration (workflow-agnostic).
 * Status writes only in {@link EsignService.handleWebhook} (TX1 + TX2).
 */
export type EsignWorkflowEventHandler = (
  event: DocusealCallbackEvent,
) => Promise<void>;

export class EsignService {
  private readonly linkTtl: LinkTtlConfig;
  /** In-process workflow handler (preferred over HTTP self-callback). */
  private workflowEventHandler: EsignWorkflowEventHandler | null = null;

  constructor(
    private readonly prisma: PrismaLike,
    private readonly config: EsignServiceConfig,
    private readonly documentStore: DocumentStore,
    private readonly connectors: EsignConnectorResolver,
    private readonly pdfSource: EsignPdfSourcePort,
    private readonly notifications?: EsignNotificationPort,
    private readonly signedPdfArchive?: EsignSignedPdfArchivePort,
  ) {
    this.linkTtl = config.linkTtl ?? {
      approverDays: 30,
      witnessDays: 30,
      primaryDays: 30,
      secondaryDays: 30,
    };
  }

  /** Client-api registers this so LEVEL_COMPLETED / RUN_COMPLETED don't depend on HTTP loopback. */
  setWorkflowEventHandler(handler: EsignWorkflowEventHandler | null): void {
    this.workflowEventHandler = handler;
  }

  private adapterFor(connector: ResolvedEsignConnector): EsignConnector {
    return createEsignAdapter(connector);
  }

  /** Invite email after magic link is minted — do not block signUrl / HTTP. */
  private emitInviteAsync(params: EsignInviteParams, label: string): void {
    if (!this.notifications) return;
    void this.notifications.emitEsignInvite(params).catch((err) => {
      console.error(`[esign] emitEsignInvite failed (${label}):`, err);
    });
  }

  private async defaultConnector(): Promise<ResolvedEsignConnector> {
    return this.connectors.getDefault();
  }

  private async pinnedConnector(
    connectorId: string | null | undefined,
  ): Promise<ResolvedEsignConnector> {
    if (!connectorId) {
      throw new EsignError(
        'Signing block is not pinned to a connector',
        'VALIDATION',
      );
    }
    const row = await this.connectors.getById(connectorId);
    if (!row) {
      throw new EsignError('E-sign connector not found', 'NOT_FOUND');
    }
    return row;
  }

  private pinFields(connector: ResolvedEsignConnector) {
    return {
      provider: connector.provider,
      connectorId: connector.id,
    };
  }

  private magicLink(token: string): string {
    const base = this.config.esignLinkBaseUrl.replace(/\/$/, '');
    return `${base}/api/esign/${encodeURIComponent(token)}/open`;
  }

  private returnUrl(): string {
    const base = this.config.esignLinkBaseUrl.replace(/\/$/, '');
    return `${base}/api/esign/done`;
  }

  private mintToken(input: {
    contractSignatureId: string;
    role: SigningRole;
    block: SignatureBlock;
    levelKey?: string | null;
  }): { token: string; expiresAt: Date } {
    return generateSigningToken({
      ...input,
      secret: this.config.tokenSecret,
      ttlMs: ttlMsForRole(input.role, this.linkTtl),
    });
  }

  private readonly ignoredWebhookEnvelopeIds = new Set<string>();
  private readonly migratingSignatureIds = new Set<string>();

  private async createEnvelopeForBlock(input: {
    workflowRunId: string;
    contractSubmissionId: string;
    block: SignatureBlock;
    levelKey: string | null;
    documentTitle: string;
    preferSigned: boolean;
    signers: Array<{ role: SigningRole; email: string; name: string }>;
    connector?: ResolvedEsignConnector;
  }): Promise<{ envelopeId: string; connector: ResolvedEsignConnector }> {
    const connector = input.connector ?? (await this.defaultConnector());
    const adapter = this.adapterFor(connector);
    const pdf = esignEnvelopeNeedsPdfLoad({
      preferSigned: input.preferSigned,
      provider: connector.provider,
    })
      ? await this.pdfSource.loadPdf({
          contractSubmissionId: input.contractSubmissionId,
          preferSigned: input.preferSigned,
        })
      : { buffer: Buffer.alloc(0), fileName: 'contract.pdf' };
    const created = await adapter.createEnvelope({
      pdf: pdf.buffer,
      fileName: pdf.fileName,
      subject: input.documentTitle,
      preferSigned: input.preferSigned,
      webhookUrl: `${this.config.esignLinkBaseUrl.replace(/\/$/, '')}/api/esign/webhooks/${connector.provider}/${connector.id}`,
      signers: input.signers.map((s, i) => ({
        role: s.role,
        name: s.name,
        email: s.email,
        routingOrder: i + 1,
        clientUserId: clientUserIdForSigner({
          workflowRunId: input.workflowRunId,
          block: input.block,
          levelKey: input.levelKey,
          role: s.role,
        }),
      })),
    });
    return { envelopeId: created.envelopeId, connector };
  }

  async getByWorkflowRunId(
    workflowRunId: string,
  ): Promise<ContractSignatureRow | null> {
    const row = await this.prisma.contractSignatures.findFirst({
      where: { workflowRunId, isCurrent: true },
    });
    return row ? mapRow(row) : null;
  }

  async getByWorkflowRunIdOrThrow(
    workflowRunId: string,
  ): Promise<ContractSignatureRow> {
    const row = await this.getByWorkflowRunId(workflowRunId);
    if (!row) throw new EsignError('Signature run not found', 'NOT_FOUND');
    return row;
  }

  /**
   * Group quorum + e-sign: copy the quorum-completing voter's subset block to the
   * canonical workflowLevelId key and re-archive the cumulative signed PDF.
   */
  async rollupGroupSubsetLevelAtQuorum(input: {
    workflowRunId: string;
    subsetId: string;
    workflowLevelId: string;
  }): Promise<void> {
    const row = await this.getByWorkflowRunIdOrThrow(input.workflowRunId);
    const subsetBlock = row.approvalLevels[input.subsetId];
    if (!subsetBlock) return;

    const canonical: ApprovalLevelState = {
      ...subsetBlock,
      status: BlockStatus.Completed,
    };
    const approvalLevels = {
      ...row.approvalLevels,
      [input.workflowLevelId]: canonical,
    };

    await this.prisma.contractSignatures.updateMany({
      where: { workflowRunId: input.workflowRunId, isCurrent: true },
      data: {
        approvalLevels: approvalLevels as unknown as Prisma.InputJsonValue,
        updatedAt: new Date(),
      },
    });

    const stored = await this.documentStore.retrieve({
      workflowRunId: input.workflowRunId,
      block: 'level',
      levelKey: input.subsetId,
      kind: 'signed',
    });
    if (!stored?.content?.byteLength) return;

    await this.documentStore.save({
      workflowRunId: input.workflowRunId,
      block: 'level',
      levelKey: input.workflowLevelId,
      kind: 'signed',
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      content: stored.content,
    });

    if (this.signedPdfArchive) {
      await this.signedPdfArchive
        .archive({
          contractSubmissionId: input.workflowRunId,
          pdf: stored.content,
          fileName: stored.fileName || 'contract-signed.pdf',
        })
        .catch((err) => {
          console.error(
            `[docuseal] rollup signed PDF archive failed run=${input.workflowRunId}:`,
            err,
          );
        });
    }
  }

  async getAttemptHistory(
    workflowRunId: string,
  ): Promise<ContractSignatureRow[]> {
    const rows = await this.prisma.contractSignatures.findMany({
      where: { workflowRunId },
      orderBy: { attemptNumber: 'asc' },
    });
    return rows.map(mapRow);
  }

  async restartRun(workflowRunId: string): Promise<ContractSignatureRow> {
    const current = await this.prisma.contractSignatures.findFirstOrThrow({
      where: { workflowRunId, isCurrent: true },
    });
    await this.voidOpenEnvelopesOnRow(mapRow(current), 'Restarted');
    return this.prisma.$transaction(async (tx) => {
      const stale = await tx.contractSignatures.findFirstOrThrow({
        where: { id: current.id },
      });
      await tx.contractSignatures.update({
        where: { id: stale.id },
        data: { isCurrent: false },
      });
      const created = await tx.contractSignatures.create({
        data: {
          workflowRunId,
          attemptNumber: stale.attemptNumber + 1,
          isCurrent: true,
          contractSubmissionId: stale.contractSubmissionId,
          contractTitle: stale.contractTitle,
          approvalLevels: {},
          finalCountersignature: Prisma.DbNull,
          overallStatus: BlockStatus.Pending,
        },
      });
      return mapRow(created);
    });
  }

  async resetReferbackLevelEsign(input: {
    workflowRunId: string;
    workflowLevelId: string;
    referBackUserId: string;
    isGroupLevel: boolean;
  }): Promise<void> {
    const row = await this.prisma.contractSignatures.findFirst({
      where: { workflowRunId: input.workflowRunId, isCurrent: true },
    });
    if (!row) return;

    let levelKey = input.workflowLevelId;
    if (input.isGroupLevel && input.referBackUserId) {
      const subset = await this.prisma.submissionApprovalsSubset.findFirst({
        where: {
          submissionId: input.workflowRunId,
          workflowLevelId: input.workflowLevelId,
          userId: input.referBackUserId,
          isActive: true,
        },
        select: { id: true },
      });
      if (!subset) return;
      levelKey = subset.id;
    }

    const levels = parseApprovalLevels(row.approvalLevels);
    const block = levels[levelKey];
    if (!block || block.status === BlockStatus.Completed) return;

    const envelopeId = block.external?.submissionId;
    if (envelopeId) {
      await this.voidPinnedEnvelope(
        block.connectorId,
        envelopeId,
        'Refer-back resume',
      );
    }

    delete levels[levelKey];
    const overall = deriveOverallStatus(
      levels,
      parseFinal(row.finalCountersignature),
    );

    await this.prisma.contractSignatures.update({
      where: { id: row.id },
      data: {
        approvalLevels: levels as unknown as Prisma.InputJsonValue,
        overallStatus: overall,
        updatedAt: new Date(),
      },
    });
  }

  private async preferSignedFor(
    contractSubmissionId: string | null,
    approvalLevels: Record<string, ApprovalLevelState>,
  ): Promise<boolean> {
    if (!contractSubmissionId) {
      return preferSignedForNextEnvelope(approvalLevels, null);
    }
    const submission = await this.prisma.formSubmission.findUnique({
      where: { id: contractSubmissionId },
      select: { signedAttachmentId: true },
    });
    return preferSignedForNextEnvelope(
      approvalLevels,
      submission?.signedAttachmentId,
    );
  }

  async resendSignerInvite(input: {
    workflowRunId: string;
    block: SignatureBlock;
    levelKey: string | null;
    role: SigningRole;
  }): Promise<void> {
    const row = await this.getByWorkflowRunIdOrThrow(input.workflowRunId);
    const loc = this.locateSigner(row, input.block, input.levelKey, input.role);
    if (!loc) {
      throw new EsignError('Signer not found', 'NOT_FOUND');
    }
    const { signer } = loc;
    if (
      signer.status === SignerStatus.Completed ||
      signer.status === SignerStatus.Declined ||
      signer.status === SignerStatus.Cancelled ||
      signer.status === SignerStatus.Expired
    ) {
      throw new EsignError(
        'Cannot resend invite for a signer in a terminal status',
        'VALIDATION',
      );
    }
    if (!RESENDABLE_STATUSES.has(signer.status)) {
      throw new EsignError(
        'Signer has not been invited yet — nothing to resend',
        'VALIDATION',
      );
    }

    const { token, expiresAt } = this.mintToken({
      contractSignatureId: row.id,
      role: input.role,
      block: input.block,
      levelKey: input.levelKey,
    });

    await this.patchSignerToken({
      workflowRunId: input.workflowRunId,
      block: input.block,
      levelKey: input.levelKey,
      role: input.role,
      token,
      tokenExpiresAt: expiresAt.toISOString(),
    });

    const level =
      input.block === 'level' && input.levelKey
        ? row.approvalLevels[input.levelKey]
        : undefined;

    await this.notifications?.emitEsignInvite({
      role: input.role,
      block: input.block,
      email: signer.email,
      name: signer.name,
      magicLink: this.magicLink(token),
      levelStepName: level?.stepName,
      contractSignatureId: row.id,
      levelKey: input.levelKey,
      resend: true,
    });
  }

  /**
   * Re-email the next signer in sequence with a freshly minted CLM magic link.
   * Does not call DocuSeal and does not gate on token expiry or signer status flags.
   */
  async resendCurrentSignerMagicLink(workflowRunId: string): Promise<{
    ok: true;
    role: SigningRole;
    block: SignatureBlock;
    levelKey: string | null;
    email: string;
  }> {
    const row = await this.getByWorkflowRunIdOrThrow(workflowRunId);
    const target = this.resolveCurrentSignerTarget(row);
    if (!target) {
      throw new EsignError(
        'There is no signer awaiting signature for this run.',
        'VALIDATION',
      );
    }

    const { token, expiresAt } = this.mintToken({
      contractSignatureId: row.id,
      role: target.role,
      block: target.block,
      levelKey: target.levelKey,
    });

    await this.patchSignerToken({
      workflowRunId,
      block: target.block,
      levelKey: target.levelKey,
      role: target.role,
      token,
      tokenExpiresAt: expiresAt.toISOString(),
    });

    const level =
      target.block === 'level' && target.levelKey
        ? row.approvalLevels[target.levelKey]
        : undefined;

    await this.notifications?.emitEsignInvite({
      role: target.role,
      block: target.block,
      email: target.signer.email,
      name: target.signer.name,
      magicLink: this.magicLink(token),
      levelStepName: level?.stepName,
      contractSignatureId: row.id,
      levelKey: target.levelKey,
      resend: true,
    });

    return {
      ok: true,
      role: target.role,
      block: target.block,
      levelKey: target.levelKey,
      email: target.signer.email,
    };
  }

  private resolveCurrentSignerTarget(
    row: ContractSignatureRow,
  ): (SignerLocation & { signer: SignerState }) | null {
    const levels = Object.entries(row.approvalLevels).sort(
      ([, a], [, b]) => a.stepOrder - b.stepOrder,
    );

    for (const [levelKey, level] of levels) {
      const approver = level.signers.approver;
      if (approver.status !== SignerStatus.Completed) {
        return {
          block: 'level',
          levelKey,
          role: 'approver',
          signer: approver,
        };
      }
      if (level.requiresWitness && level.signers.witness) {
        const witness = level.signers.witness;
        if (witness.status !== SignerStatus.Completed) {
          return {
            block: 'level',
            levelKey,
            role: 'witness',
            signer: witness,
          };
        }
      }
    }

    const final = row.finalCountersignature;
    if (final?.requested && final.mode === 'automatic') {
      const primary = final.signers.primary;
      if (primary.status !== SignerStatus.Completed) {
        return {
          block: 'final',
          levelKey: null,
          role: 'primary',
          signer: primary,
        };
      }
      const secondary = final.signers.secondary;
      const needsSecondary =
        final.requiresSecondary ?? !!secondary;
      if (
        needsSecondary &&
        secondary &&
        secondary.status !== SignerStatus.Completed
      ) {
        return {
          block: 'final',
          levelKey: null,
          role: 'secondary',
          signer: secondary,
        };
      }
    }

    return null;
  }

  async resendAllOutstanding(
    workflowRunId: string,
  ): Promise<{ resent: string[] }> {
    const row = await this.getByWorkflowRunIdOrThrow(workflowRunId);
    const resent: string[] = [];

    for (const [levelKey, level] of Object.entries(row.approvalLevels)) {
      for (const role of ['approver', 'witness'] as const) {
        const signer =
          role === 'approver' ? level.signers.approver : level.signers.witness;
        if (!signer || !RESENDABLE_STATUSES.has(signer.status)) continue;
        await this.resendSignerInvite({
          workflowRunId,
          block: 'level',
          levelKey,
          role,
        });
        resent.push(`level:${levelKey}:${role}`);
      }
    }

    const final = row.finalCountersignature;
    if (final?.requested && final.mode === 'automatic') {
      for (const role of ['primary', 'secondary'] as const) {
        const signer = final.signers[role];
        if (!signer || !RESENDABLE_STATUSES.has(signer.status)) continue;
        await this.resendSignerInvite({
          workflowRunId,
          block: 'final',
          levelKey: null,
          role,
        });
        resent.push(`final:${role}`);
      }
    }

    return { resent };
  }

  async getDocument(input: {
    workflowRunId: string;
    block: SignatureBlock;
    levelKey?: string | null;
    kind: 'signed' | 'auditLog';
  }) {
    return this.documentStore.retrieve({
      workflowRunId: input.workflowRunId,
      block: input.block,
      levelKey: input.levelKey ?? null,
      kind: input.kind,
    });
  }

  private requireCallbacks(input: {
    callbackUrl?: string;
    callbackSecret?: string;
  }): { callbackUrl: string | null; callbackSecret: string | null } {
    const callbackUrl = (input.callbackUrl ?? '').trim() || null;
    const callbackSecret = (input.callbackSecret ?? '').trim() || null;
    return { callbackUrl, callbackSecret };
  }

  private async resolveInitiateContext(input: {
    contractSubmissionId: string;
    workflowRunId?: string;
    workflowApprovalLevelId?: string | null;
  }): Promise<{
    contractSubmissionId: string;
    workflowRunId: string;
    workflowApprovalLevelId: string | null;
  }> {
    const contractSubmissionId = (input.contractSubmissionId ?? '').trim();
    if (!contractSubmissionId || !UUID_RE.test(contractSubmissionId)) {
      throw new EsignError(
        'contractSubmissionId is required and must be a UUID',
        'VALIDATION',
      );
    }

    const submission = await this.prisma.formSubmission.findUnique({
      where: { id: contractSubmissionId },
      select: { id: true },
    });
    if (!submission) {
      throw new EsignError('Contract submission not found', 'NOT_FOUND');
    }

    if (input.workflowRunId) {
      const runId = input.workflowRunId.trim();
      if (runId !== contractSubmissionId) {
        throw new EsignError(
          'workflowRunId must equal contractSubmissionId',
          'VALIDATION',
        );
      }
    }

    let workflowApprovalLevelId: string | null = null;
    if (input.workflowApprovalLevelId) {
      const levelId = input.workflowApprovalLevelId.trim();
      if (!UUID_RE.test(levelId)) {
        throw new EsignError(
          'workflowApprovalLevelId must be a UUID',
          'VALIDATION',
        );
      }
      const approval = await this.prisma.submissionApprovals.findFirst({
        where: { id: levelId, submissionId: contractSubmissionId },
        select: { id: true },
      });
      if (!approval) {
        throw new EsignError(
          'workflowApprovalLevelId not found for this contract',
          'NOT_FOUND',
        );
      }
      workflowApprovalLevelId = levelId;
    }

    return {
      contractSubmissionId,
      workflowRunId: contractSubmissionId,
      workflowApprovalLevelId,
    };
  }

  private async findOrCreateCurrentRow(input: {
    workflowRunId: string;
    callbackUrl: string | null;
    callbackSecret: string | null;
    contractSubmissionId?: string | null;
    workflowApprovalLevelId?: string | null;
    contractTitle?: string | null;
    createdBy?: string | null;
    requestorEmail?: string | null;
  }) {
    const createdBy = asUuidOrUndefined(input.createdBy ?? undefined);
    let existing = await this.prisma.contractSignatures.findFirst({
      where: { workflowRunId: input.workflowRunId, isCurrent: true },
    });
    if (!existing) {
      existing = await this.prisma.contractSignatures.create({
        data: {
          workflowRunId: input.workflowRunId,
          attemptNumber: 1,
          isCurrent: true,
          overallStatus: BlockStatus.Pending,
          approvalLevels: {},
          callbackUrl: input.callbackUrl,
          callbackSecret: input.callbackSecret,
          ...(input.contractSubmissionId != null
            ? { contractSubmissionId: input.contractSubmissionId }
            : {}),
          ...(input.workflowApprovalLevelId != null
            ? { workflowApprovalLevelId: input.workflowApprovalLevelId }
            : {}),
          ...(input.contractTitle != null
            ? { contractTitle: input.contractTitle }
            : {}),
          ...(createdBy != null ? { createdBy } : {}),
          ...(input.requestorEmail != null
            ? { requestorEmail: input.requestorEmail }
            : {}),
        } as Prisma.contractSignaturesUncheckedCreateInput,
      });
    } else {
      existing = await this.prisma.contractSignatures.update({
        where: { id: existing.id },
        data: {
          callbackUrl: input.callbackUrl,
          callbackSecret: input.callbackSecret,
          workflowRunId: input.workflowRunId,
          ...(input.contractSubmissionId != null
            ? { contractSubmissionId: input.contractSubmissionId }
            : {}),
          ...(input.workflowApprovalLevelId != null
            ? { workflowApprovalLevelId: input.workflowApprovalLevelId }
            : {}),
          ...(input.contractTitle != null
            ? { contractTitle: input.contractTitle }
            : {}),
          ...(input.requestorEmail != null
            ? { requestorEmail: input.requestorEmail }
            : {}),
          updatedAt: new Date(),
        },
      });
    }
    return existing;
  }

  async initiateLevelSigning(
    input: InitiateLevelSigningInput,
  ): Promise<ContractSignatureRow> {
    const existingRun = await this.prisma.contractSignatures.findFirst({
      where: {
        isCurrent: true,
        contractSubmissionId: input.contractSubmissionId,
      },
      select: { id: true },
    });
    this.assertNotMigrating(existingRun?.id);
    const { callbackUrl, callbackSecret } = this.requireCallbacks(input);
    if (input.requiresWitness && !input.witness) {
      throw new EsignError(
        'witness required when requiresWitness=true',
        'VALIDATION',
      );
    }

    const ctx = await this.resolveInitiateContext(input);

    const base = await this.findOrCreateCurrentRow({
      ...input,
      workflowRunId: ctx.workflowRunId,
      contractSubmissionId: ctx.contractSubmissionId,
      workflowApprovalLevelId: ctx.workflowApprovalLevelId,
      callbackUrl,
      callbackSecret,
    });

    const signers: Array<{ role: SigningRole; email: string; name: string }> = [
      {
        role: 'approver',
        email: input.approver.email,
        name: input.approver.name,
      },
    ];
    if (input.requiresWitness && input.witness) {
      signers.push({
        role: 'witness',
        email: input.witness.email,
        name: input.witness.name,
      });
    }

    const existingLevels = parseApprovalLevels(base.approvalLevels);
    const preferSigned = await this.preferSignedFor(
      ctx.contractSubmissionId,
      existingLevels,
    );
    const created = await this.createEnvelopeForBlock({
      workflowRunId: ctx.workflowRunId,
      contractSubmissionId: ctx.contractSubmissionId,
      block: 'level',
      levelKey: input.levelKey,
      documentTitle:
        (input.contractTitle ?? base.contractTitle ?? input.stepName).trim() ||
        'Contract',
      preferSigned,
      signers,
    });

    const now = new Date().toISOString();

    const { token, expiresAt } = this.mintToken({
      contractSignatureId: base.id,
      role: 'approver',
      block: 'level',
      levelKey: input.levelKey,
    });

    const pin = this.pinFields(created.connector);
    const level: ApprovalLevelState = {
      stepName: input.stepName,
      stepOrder: input.stepOrder,
      requiresWitness: input.requiresWitness,
      status: BlockStatus.Sent,
      ...pin,
      external: {
        submissionId: created.envelopeId,
        status: 'pending',
        createdAt: now,
        completedAt: null,
      },
      documents: emptyDocuments(),
      signers: {
        approver: {
          ...emptySigner(input.approver.name, input.approver.email),
          status: SignerStatus.Sent,
          token,
          tokenExpiresAt: expiresAt.toISOString(),
          signingUrl: null,
          sentAt: now,
        },
        ...(input.requiresWitness && input.witness
          ? {
              witness: {
                ...emptySigner(input.witness.name, input.witness.email),
              },
            }
          : {}),
      },
    };

    const levels = parseApprovalLevels(base.approvalLevels);
    levels[input.levelKey] = level;
    const overall = deriveOverallStatus(
      levels,
      parseFinal(base.finalCountersignature),
    );

    const updated = await this.prisma.contractSignatures.update({
      where: { id: base.id },
      data: {
        approvalLevels: levels as unknown as Prisma.InputJsonValue,
        overallStatus: overall,
        contractTitle: input.contractTitle ?? base.contractTitle,
        contractSubmissionId: ctx.contractSubmissionId,
        workflowRunId: ctx.workflowRunId,
        workflowApprovalLevelId: ctx.workflowApprovalLevelId,
        envelopeId: created.envelopeId,
        provider: pin.provider,
        connectorId: pin.connectorId,
        updatedAt: new Date(),
      },
    });

    await syncContractOnEsignInitiate(this.prisma, {
      block: 'level',
      contractSubmissionId: ctx.contractSubmissionId,
      workflowApprovalLevelId: ctx.workflowApprovalLevelId,
      levelKey: input.levelKey,
      envelopeId: created.envelopeId,
      initiatedAt: new Date(),
    });

    this.emitInviteAsync(
      {
        role: 'approver',
        block: 'level',
        email: input.approver.email,
        name: input.approver.name,
        magicLink: this.magicLink(token),
        levelStepName: input.stepName,
        contractSignatureId: base.id,
        levelKey: input.levelKey,
      },
      `level:${input.levelKey}`,
    );

    return mapRow(updated);
  }

  async initiateFinalCountersignature(
    input: InitiateFinalCountersignatureInput,
  ): Promise<ContractSignatureRow> {
    const existingRun = await this.prisma.contractSignatures.findFirst({
      where: {
        isCurrent: true,
        contractSubmissionId: input.contractSubmissionId,
      },
      select: { id: true },
    });
    this.assertNotMigrating(existingRun?.id);
    const { callbackUrl, callbackSecret } = this.requireCallbacks(input);
    const mode = input.mode ?? 'automatic';
    const ctx = await this.resolveInitiateContext(input);

    const existing = await this.findOrCreateCurrentRow({
      ...input,
      workflowRunId: ctx.workflowRunId,
      contractSubmissionId: ctx.contractSubmissionId,
      callbackUrl,
      callbackSecret,
    });

    if (mode === 'manual') {
      const requiresSecondary = hasSecondarySigner(input.secondary);
      const finalBlock: FinalCountersignatureState = {
        requested: true,
        mode: 'manual',
        requiresSecondary,
        status: BlockStatus.Pending,
        external: emptyExternal(),
        documents: emptyDocuments(),
        signers: {
          primary: emptySigner(input.primary.name, input.primary.email),
          ...(requiresSecondary && input.secondary
            ? {
                secondary: emptySigner(
                  input.secondary.name,
                  input.secondary.email,
                ),
              }
            : {}),
        },
      };
      const levels = parseApprovalLevels(existing.approvalLevels);
      const overall = deriveOverallStatus(levels, finalBlock);
      const updated = await this.prisma.contractSignatures.update({
        where: { id: existing.id },
        data: {
          finalCountersignature: finalBlock as unknown as Prisma.InputJsonValue,
          overallStatus: overall,
          contractSubmissionId: ctx.contractSubmissionId,
          workflowRunId: ctx.workflowRunId,
          updatedAt: new Date(),
        },
      });
      return mapRow(updated);
    }

    const requiresSecondary = hasSecondarySigner(input.secondary);
    const signers: Array<{ role: SigningRole; email: string; name: string }> = [
      {
        role: 'primary',
        email: input.primary.email,
        name: input.primary.name,
      },
    ];
    if (requiresSecondary && input.secondary) {
      signers.push({
        role: 'secondary',
        email: input.secondary.email,
        name: input.secondary.name,
      });
    }

    const levels = parseApprovalLevels(existing.approvalLevels);
    const preferSigned = await this.preferSignedFor(
      ctx.contractSubmissionId,
      levels,
    );
    const created = await this.createEnvelopeForBlock({
      workflowRunId: ctx.workflowRunId,
      contractSubmissionId: ctx.contractSubmissionId,
      block: 'final',
      levelKey: null,
      documentTitle:
        (input.contractTitle ?? existing.contractTitle ?? 'Contract').trim() ||
        'Contract',
      preferSigned,
      signers,
    });

    const now = new Date().toISOString();

    const { token, expiresAt } = this.mintToken({
      contractSignatureId: existing.id,
      role: 'primary',
      block: 'final',
    });

    const pin = this.pinFields(created.connector);
    const finalBlock: FinalCountersignatureState = {
      requested: true,
      mode: 'automatic',
      requiresSecondary,
      status: BlockStatus.Sent,
      ...pin,
      external: {
        submissionId: created.envelopeId,
        status: 'pending',
        createdAt: now,
        completedAt: null,
      },
      documents: emptyDocuments(),
      signers: {
        primary: {
          ...emptySigner(input.primary.name, input.primary.email),
          status: SignerStatus.Sent,
          token,
          tokenExpiresAt: expiresAt.toISOString(),
          signingUrl: null,
          sentAt: now,
        },
        ...(requiresSecondary && input.secondary
          ? {
              secondary: {
                ...emptySigner(input.secondary.name, input.secondary.email),
              },
            }
          : {}),
      },
    };

    const overall = deriveOverallStatus(levels, finalBlock);
    const updated = await this.prisma.contractSignatures.update({
      where: { id: existing.id },
      data: {
        finalCountersignature: finalBlock as unknown as Prisma.InputJsonValue,
        overallStatus: overall,
        contractTitle: input.contractTitle ?? existing.contractTitle,
        contractSubmissionId: ctx.contractSubmissionId,
        workflowRunId: ctx.workflowRunId,
        envelopeId: created.envelopeId,
        provider: pin.provider,
        connectorId: pin.connectorId,
        updatedAt: new Date(),
      },
    });

    await syncContractOnEsignInitiate(this.prisma, {
      block: 'final',
      contractSubmissionId: ctx.contractSubmissionId,
      workflowApprovalLevelId: null,
      envelopeId: created.envelopeId,
      initiatedAt: new Date(),
    });

    this.emitInviteAsync(
      {
        role: 'primary',
        block: 'final',
        email: input.primary.email,
        name: input.primary.name,
        magicLink: this.magicLink(token),
        contractSignatureId: existing.id,
      },
      'final:primary',
    );

    return mapRow(updated);
  }

  /**
   * Re-initiate online counterparty (final) from primary, or re-invite secondary only
   * when primary already completed. Does not change formSubmission.status.
   */
  async retriggerFinalCountersignature(input: {
    workflowRunId: string;
    callbackUrl?: string;
    callbackSecret?: string;
  }): Promise<ContractSignatureRow> {
    const workflowRunId = input.workflowRunId.trim();
    const existing = await this.prisma.contractSignatures.findFirst({
      where: { workflowRunId, isCurrent: true },
    });
    if (!existing) {
      throw new EsignError('Signature run not found', 'NOT_FOUND');
    }
    this.assertNotMigrating(existing.id);
    if (!existing.contractSubmissionId) {
      throw new EsignError(
        'contractSubmissionId missing on signature run',
        'VALIDATION',
      );
    }

    const levels = parseApprovalLevels(existing.approvalLevels);
    const final = parseFinal(existing.finalCountersignature);
    if (!final?.requested || final.mode !== 'automatic') {
      throw new EsignError(
        'No automatic final countersignature to retrigger',
        'VALIDATION',
      );
    }

    const primary = final.signers.primary;
    const secondary = final.signers.secondary;
    const needsSecondary = final.requiresSecondary ?? !!secondary;
    const primaryDone = primary.status === SignerStatus.Completed;
    const secondaryDone =
      !needsSecondary ||
      !secondary ||
      secondary.status === SignerStatus.Completed;

    if (primaryDone && secondaryDone) {
      throw new EsignError(
        'Final countersignature is already complete',
        'VALIDATION',
      );
    }

    // Primary done → re-invite secondary only (new token; invalidates old secondary link).
    if (primaryDone && needsSecondary && secondary) {
      const { token, expiresAt } = this.mintToken({
        contractSignatureId: existing.id,
        role: 'secondary',
        block: 'final',
      });
      const now = new Date().toISOString();
      const nextFinal: FinalCountersignatureState = {
        ...final,
        status:
          final.status === BlockStatus.Completed
            ? BlockStatus.Completed
            : BlockStatus.Signing,
        signers: {
          ...final.signers,
          secondary: {
            ...secondary,
            status: SignerStatus.Sent,
            token,
            tokenExpiresAt: expiresAt.toISOString(),
            sentAt: now,
            declinedAt: null,
            declineReason: null,
            lastWebhookEventId: null,
            lastWebhookAt: null,
          },
        },
      };
      const overall = deriveOverallStatus(levels, nextFinal);
      const updated = await this.prisma.contractSignatures.update({
        where: { id: existing.id },
        data: {
          finalCountersignature: nextFinal as unknown as Prisma.InputJsonValue,
          overallStatus: overall,
          updatedAt: new Date(),
        },
      });

      await syncCounterpartySignRetriggered(this.prisma, {
        contractSubmissionId: existing.contractSubmissionId,
        envelopeId: final.external.submissionId,
        initiatedAt: new Date(),
      });

      await this.notifications?.emitEsignInvite({
        role: 'secondary',
        block: 'final',
        email: secondary.email,
        name: secondary.name,
        magicLink: this.magicLink(token),
        contractSignatureId: existing.id,
        resend: true,
      });

      return mapRow(updated);
    }

    // Re-initiate from primary (new envelope + current default connector + signed PDF).
    const oldSubmissionId = final.external.submissionId;
    if (oldSubmissionId) {
      await this.voidPinnedEnvelope(final.connectorId, oldSubmissionId, 'Retriggered');
    }

    const requiresSecondary = needsSecondary && !!secondary;
    const signers: Array<{ role: SigningRole; email: string; name: string }> = [
      {
        role: 'primary',
        email: primary.email,
        name: primary.name,
      },
    ];
    if (requiresSecondary && secondary) {
      signers.push({
        role: 'secondary',
        email: secondary.email,
        name: secondary.name,
      });
    }

    const created = await this.createEnvelopeForBlock({
      workflowRunId,
      contractSubmissionId: existing.contractSubmissionId,
      block: 'final',
      levelKey: null,
      documentTitle: (existing.contractTitle ?? 'Contract').trim() || 'Contract',
      preferSigned: await this.preferSignedFor(
        existing.contractSubmissionId,
        levels,
      ),
      signers,
    });

    const now = new Date().toISOString();

    const { token, expiresAt } = this.mintToken({
      contractSignatureId: existing.id,
      role: 'primary',
      block: 'final',
    });

    const pin = this.pinFields(created.connector);
    const finalBlock: FinalCountersignatureState = {
      requested: true,
      mode: 'automatic',
      requiresSecondary,
      status: BlockStatus.Sent,
      ...pin,
      external: {
        submissionId: created.envelopeId,
        status: 'pending',
        createdAt: now,
        completedAt: null,
      },
      documents: emptyDocuments(),
      signers: {
        primary: {
          ...emptySigner(primary.name, primary.email),
          status: SignerStatus.Sent,
          token,
          tokenExpiresAt: expiresAt.toISOString(),
          signingUrl: null,
          sentAt: now,
        },
        ...(requiresSecondary && secondary
          ? {
              secondary: {
                ...emptySigner(secondary.name, secondary.email),
              },
            }
          : {}),
      },
    };

    const overall = deriveOverallStatus(levels, finalBlock);
    const { callbackUrl, callbackSecret } = this.requireCallbacks({
      callbackUrl: input.callbackUrl ?? existing.callbackUrl ?? undefined,
      callbackSecret: input.callbackSecret ?? existing.callbackSecret ?? undefined,
    });

    const updated = await this.prisma.contractSignatures.update({
      where: { id: existing.id },
      data: {
        finalCountersignature: finalBlock as unknown as Prisma.InputJsonValue,
        overallStatus: overall,
        envelopeId: created.envelopeId,
        provider: pin.provider,
        connectorId: pin.connectorId,
        callbackUrl,
        callbackSecret,
        updatedAt: new Date(),
      },
    });

    await syncCounterpartySignRetriggered(this.prisma, {
      contractSubmissionId: existing.contractSubmissionId,
      envelopeId: created.envelopeId,
      initiatedAt: new Date(),
    });

    await this.notifications?.emitEsignInvite({
      role: 'primary',
      block: 'final',
      email: primary.email,
      name: primary.name,
      magicLink: this.magicLink(token),
      contractSignatureId: existing.id,
    });

    return mapRow(updated);
  }

  signUrlForLevel(row: ContractSignatureRow, levelKey: string): string | null {
    const token = row.approvalLevels[levelKey]?.signers.approver.token;
    return token ? this.magicLink(token) : null;
  }

  private assertNotMigrating(signatureId: string | undefined): void {
    if (signatureId && this.migratingSignatureIds.has(signatureId)) {
      throw new EsignError(
        'E-sign provider switch is in progress for this contract',
        'VALIDATION',
      );
    }
  }

  listInFlightBlocksForConnector(connectorId: string): Promise<
    Array<{
      itemId: string;
      contractSignatureId: string;
      workflowRunId: string;
      contractSubmissionId: string;
      block: SignatureBlock;
      levelKey: string | null;
      oldEnvelopeId: string;
      fromConnectorId: string;
    }>
  > {
    return this.collectInFlightBlocks(connectorId);
  }

  async migrateInFlightBlock(input: {
    contractSignatureId: string;
    block: SignatureBlock;
    levelKey: string | null;
    oldEnvelopeId: string;
    fromConnectorId: string;
    toConnectorId: string;
    /** Pre-save connector used to void when the same row flips hosted/BYO. */
    voidConnector?: ResolvedEsignConnector;
  }): Promise<void> {
    const row = await this.prisma.contractSignatures.findUnique({
      where: { id: input.contractSignatureId },
    });
    if (!row || !row.isCurrent) return;
    if (!row.contractSubmissionId) {
      throw new EsignError('contractSubmissionId missing', 'VALIDATION');
    }

    const mapped = mapRow(row);
    const levels = mapped.approvalLevels;
    const final = mapped.finalCountersignature;
    const target =
      input.block === 'level' && input.levelKey
        ? levels[input.levelKey]
        : final;
    if (!target) return;
    if (
      target.status === BlockStatus.Completed ||
      target.status === BlockStatus.Declined ||
      target.status === BlockStatus.Cancelled
    ) {
      return;
    }

    const currentEnvelope = target.external?.submissionId;
    if (currentEnvelope && currentEnvelope !== input.oldEnvelopeId) {
      return;
    }

    const remaining = remainingSignersForBlock(input.block, target);
    if (remaining.length === 0) return;

    this.migratingSignatureIds.add(row.id);
    if (input.oldEnvelopeId) {
      this.ignoredWebhookEnvelopeIds.add(input.oldEnvelopeId);
    }
    try {
      if (input.voidConnector) {
        try {
          await this.adapterFor(input.voidConnector).voidEnvelope(
            input.oldEnvelopeId,
            'E-sign provider switched',
          );
        } catch {
          // ponytail: void is best-effort
        }
      } else {
        await this.voidPinnedEnvelope(
          input.fromConnectorId,
          input.oldEnvelopeId,
          'E-sign provider switched',
        );
      }

      const preferSigned =
        remaining[0]?.role === 'witness' ||
        remaining[0]?.role === 'secondary' ||
        (await this.preferSignedFor(row.contractSubmissionId, levels));

      const toConnector = await this.pinnedConnector(input.toConnectorId);
      const created = await this.createEnvelopeForBlock({
        workflowRunId: mapped.workflowRunId,
        contractSubmissionId: row.contractSubmissionId,
        block: input.block,
        levelKey: input.levelKey,
        documentTitle: (mapped.contractTitle ?? 'Contract').trim() || 'Contract',
        preferSigned,
        signers: remaining,
        connector: toConnector,
      });

      const now = new Date().toISOString();
      const pin = this.pinFields(created.connector);
      const first = remaining[0];
      if (!first) return;
      const { token, expiresAt } = this.mintToken({
        contractSignatureId: row.id,
        role: first.role,
        block: input.block,
        levelKey: input.levelKey,
      });

      if (input.block === 'level' && input.levelKey) {
        const level = levels[input.levelKey];
        if (!level) return;
        level.status =
          first.role === 'witness'
            ? BlockStatus.WaitingForWitness
            : BlockStatus.Sent;
        Object.assign(level, pin);
        level.external = {
          submissionId: created.envelopeId,
          status: 'pending',
          createdAt: now,
          completedAt: null,
        };
        if (first.role === 'approver') {
          level.signers.approver = {
            ...level.signers.approver,
            status: SignerStatus.Sent,
            token,
            tokenExpiresAt: expiresAt.toISOString(),
            sentAt: now,
            lastWebhookEventId: null,
            lastWebhookAt: null,
          };
        } else if (level.signers.witness) {
          level.signers.witness = {
            ...level.signers.witness,
            status: SignerStatus.Sent,
            token,
            tokenExpiresAt: expiresAt.toISOString(),
            sentAt: now,
            lastWebhookEventId: null,
            lastWebhookAt: null,
          };
        }
        const overall = deriveOverallStatus(levels, final);
        await this.prisma.contractSignatures.update({
          where: { id: row.id },
          data: {
            approvalLevels: levels as unknown as Prisma.InputJsonValue,
            overallStatus: overall,
            envelopeId: created.envelopeId,
            provider: pin.provider,
            connectorId: pin.connectorId,
            updatedAt: new Date(),
          },
        });
        await this.notifications?.emitEsignInvite({
          role: first.role,
          block: 'level',
          email: first.email,
          name: first.name,
          magicLink: this.magicLink(token),
          levelStepName: level.stepName,
          contractSignatureId: row.id,
          levelKey: input.levelKey,
          resend: true,
        });
      } else if (final) {
        final.status =
          first.role === 'secondary' ? BlockStatus.Signing : BlockStatus.Sent;
        Object.assign(final, pin);
        final.external = {
          submissionId: created.envelopeId,
          status: 'pending',
          createdAt: now,
          completedAt: null,
        };
        if (first.role === 'primary') {
          final.signers.primary = {
            ...final.signers.primary,
            status: SignerStatus.Sent,
            token,
            tokenExpiresAt: expiresAt.toISOString(),
            sentAt: now,
            lastWebhookEventId: null,
            lastWebhookAt: null,
          };
        } else if (final.signers.secondary) {
          final.signers.secondary = {
            ...final.signers.secondary,
            status: SignerStatus.Sent,
            token,
            tokenExpiresAt: expiresAt.toISOString(),
            sentAt: now,
            lastWebhookEventId: null,
            lastWebhookAt: null,
          };
        }
        const overall = deriveOverallStatus(levels, final);
        await this.prisma.contractSignatures.update({
          where: { id: row.id },
          data: {
            finalCountersignature: final as unknown as Prisma.InputJsonValue,
            overallStatus: overall,
            envelopeId: created.envelopeId,
            provider: pin.provider,
            connectorId: pin.connectorId,
            updatedAt: new Date(),
          },
        });
        await this.notifications?.emitEsignInvite({
          role: first.role,
          block: 'final',
          email: first.email,
          name: first.name,
          magicLink: this.magicLink(token),
          contractSignatureId: row.id,
          resend: true,
        });
      }
    } finally {
      this.migratingSignatureIds.delete(row.id);
    }
  }

  private async collectInFlightBlocks(connectorId: string) {
    const rows = await this.prisma.contractSignatures.findMany({
      where: {
        isCurrent: true,
        overallStatus: { in: [OverallStatus.Pending, OverallStatus.InProgress] },
      },
    });
    const items: Array<{
      itemId: string;
      contractSignatureId: string;
      workflowRunId: string;
      contractSubmissionId: string;
      block: SignatureBlock;
      levelKey: string | null;
      oldEnvelopeId: string;
      fromConnectorId: string;
    }> = [];
    for (const row of rows) {
      if (!row.contractSubmissionId) continue;
      const mapped = mapRow(row);
      for (const [levelKey, level] of Object.entries(mapped.approvalLevels)) {
        if (!isInFlightBlock(level.status)) continue;
        if ((level.connectorId ?? mapped.connectorId) !== connectorId) continue;
        const envelopeId = level.external?.submissionId;
        if (!envelopeId) continue;
        items.push({
          itemId: `${row.id}:level:${levelKey}`,
          contractSignatureId: row.id,
          workflowRunId: mapped.workflowRunId,
          contractSubmissionId: row.contractSubmissionId,
          block: 'level',
          levelKey,
          oldEnvelopeId: envelopeId,
          fromConnectorId: connectorId,
        });
      }
      const final = mapped.finalCountersignature;
      if (
        final &&
        isInFlightBlock(final.status) &&
        (final.connectorId ?? mapped.connectorId) === connectorId &&
        final.external?.submissionId
      ) {
        items.push({
          itemId: `${row.id}:final`,
          contractSignatureId: row.id,
          workflowRunId: mapped.workflowRunId,
          contractSubmissionId: row.contractSubmissionId,
          block: 'final',
          levelKey: null,
          oldEnvelopeId: final.external.submissionId,
          fromConnectorId: connectorId,
        });
      }
    }
    return items;
  }

  async hasOpenEnvelopesForConnector(connectorId: string): Promise<boolean> {
    const rows = await this.prisma.contractSignatures.findMany({
      where: {
        isCurrent: true,
        overallStatus: { in: [OverallStatus.Pending, OverallStatus.InProgress] },
      },
      select: {
        connectorId: true,
        approvalLevels: true,
        finalCountersignature: true,
      },
    });
    for (const row of rows) {
      if (row.connectorId === connectorId) return true;
      const levels = parseApprovalLevels(row.approvalLevels);
      for (const level of Object.values(levels)) {
        if (
          level.connectorId === connectorId &&
          (level.status === BlockStatus.Sent ||
            level.status === BlockStatus.Signing ||
            level.status === BlockStatus.WaitingForWitness)
        ) {
          return true;
        }
      }
      const final = parseFinal(row.finalCountersignature);
      if (
        final?.connectorId === connectorId &&
        (final.status === BlockStatus.Sent ||
          final.status === BlockStatus.Signing ||
          final.status === BlockStatus.WaitingForWitness)
      ) {
        return true;
      }
    }
    return false;
  }

  private async voidPinnedEnvelope(
    connectorId: string | null | undefined,
    envelopeId: string,
    reason: string,
  ): Promise<void> {
    if (!envelopeId) return;
    try {
      const connector = await this.pinnedConnector(
        connectorId ?? undefined,
      ).catch(() => null);
      if (!connector) return;
      await this.adapterFor(connector).voidEnvelope(envelopeId, reason);
    } catch {
      // ponytail: void is best-effort; CLM JSONB is source of truth after restart/decline
    }
  }

  private async voidOpenEnvelopesOnRow(
    row: ContractSignatureRow,
    reason: string,
  ): Promise<void> {
    for (const level of Object.values(row.approvalLevels)) {
      const id = level.external?.submissionId;
      if (
        id &&
        level.status !== BlockStatus.Completed &&
        level.status !== BlockStatus.Cancelled
      ) {
        await this.voidPinnedEnvelope(level.connectorId, id, reason);
      }
    }
    const final = row.finalCountersignature;
    const finalId = final?.external?.submissionId;
    if (
      finalId &&
      final &&
      final.status !== BlockStatus.Completed &&
      final.status !== BlockStatus.Cancelled
    ) {
      await this.voidPinnedEnvelope(final.connectorId, finalId, reason);
    }
  }

  private firstIncompleteRole(
    levels: Record<string, ApprovalLevelState>,
    final: FinalCountersignatureState | null,
    loc: BlockLocation,
  ): SigningRole | null {
    if (loc.block === 'level' && loc.levelKey) {
      const level = levels[loc.levelKey];
      if (!level) return null;
      if (isSigningStatusAllowed(level.signers.approver.status)) return 'approver';
      if (
        level.signers.witness &&
        isSigningStatusAllowed(level.signers.witness.status)
      ) {
        return 'witness';
      }
      return null;
    }
    if (!final) return null;
    if (isSigningStatusAllowed(final.signers.primary.status)) return 'primary';
    if (
      final.signers.secondary &&
      isSigningStatusAllowed(final.signers.secondary.status)
    ) {
      return 'secondary';
    }
    return null;
  }

  private locateSigner(
    mapped: ContractSignatureRow,
    block: SignatureBlock,
    levelKey: string | null,
    role: SigningRole,
  ): SignerLocation | null {
    if (block === 'level') {
      if (!levelKey) return null;
      const level = mapped.approvalLevels[levelKey];
      if (!level) return null;
      if (role === 'approver') {
        return {
          block,
          levelKey,
          role,
          signer: level.signers.approver,
        };
      }
      if (role === 'witness' && level.signers.witness) {
        return {
          block,
          levelKey,
          role,
          signer: level.signers.witness,
        };
      }
      return null;
    }
    const final = mapped.finalCountersignature;
    if (!final) return null;
    if (role === 'primary') {
      return { block, levelKey: null, role, signer: final.signers.primary };
    }
    if (role === 'secondary') {
      const secondary = final.signers.secondary;
      if (!secondary) return null;
      return { block, levelKey: null, role, signer: secondary };
    }
    return null;
  }

  private findBlockBySubmissionId(
    levels: Record<string, ApprovalLevelState>,
    final: FinalCountersignatureState | null,
    submissionId: string,
  ): BlockLocation | null {
    for (const [levelKey, level] of Object.entries(levels)) {
      if (level.external?.submissionId === submissionId) {
        return { block: 'level', levelKey };
      }
    }
    if (final?.external?.submissionId === submissionId) {
      return { block: 'final', levelKey: null };
    }
    return null;
  }

  private async loadRowForToken(token: string) {
    const claims = verifySigningToken(token, this.config.tokenSecret);
    if (!claims) {
      throw new EsignError('Invalid or expired signing token', 'INVALID_TOKEN');
    }
    const row = await this.prisma.contractSignatures.findUnique({
      where: { id: claims.contractSignatureId },
    });
    if (!row) throw new EsignError('Signature run not found', 'NOT_FOUND');
    return { row, claims };
  }

  private assertCurrentAttempt(isCurrent: boolean): void {
    if (!isCurrent) {
      throw new EsignError(RESTART_MESSAGE, 'ATTEMPT_STALE');
    }
  }

  private async validateTokenForSigning(
    token: string,
  ): Promise<SigningTokenClaims> {
    const { row, claims } = await this.loadRowForToken(token);
    this.assertCurrentAttempt(row.isCurrent);

    const mapped = mapRow(row);
    if (
      mapped.overallStatus === OverallStatus.Declined ||
      mapped.overallStatus === OverallStatus.Cancelled
    ) {
      throw new EsignError(
        'This signing run is no longer active',
        'LINK_NOT_VALID',
      );
    }

    const loc = this.locateSigner(
      mapped,
      claims.block,
      claims.levelKey ?? null,
      claims.role,
    );
    if (!loc || loc.signer.token !== token) {
      throw new EsignError('Token does not match signer', 'LINK_NOT_VALID');
    }
    if (loc.signer.status === SignerStatus.Cancelled) {
      throw new EsignError(
        'Signing was cancelled because another party declined',
        'LINK_NOT_VALID',
      );
    }
    if (!isSigningStatusAllowed(loc.signer.status)) {
      throw new EsignError(
        'Signer is not allowed to sign in current status',
        'LINK_NOT_VALID',
      );
    }
    if (
      loc.signer.tokenExpiresAt &&
      new Date(loc.signer.tokenExpiresAt).getTime() < Date.now()
    ) {
      throw new EsignError('Signing link expired', 'TOKEN_EXPIRED');
    }
    return claims;
  }

  async resolveSigningSession(
    token: string,
  ): Promise<ResolveSigningSessionResult> {
    const claims = await this.validateTokenForSigning(token);
    const row = await this.prisma.contractSignatures.findUnique({
      where: { id: claims.contractSignatureId },
    });
    if (!row) throw new EsignError('Signature run not found', 'NOT_FOUND');
    const mapped = mapRow(row);
    const loc = this.locateSigner(
      mapped,
      claims.block,
      claims.levelKey ?? null,
      claims.role,
    );
    if (!loc) {
      throw new EsignError('Signer not found for token', 'NOT_FOUND');
    }

    const envelopeId =
      claims.block === 'level' && claims.levelKey
        ? mapped.approvalLevels[claims.levelKey]?.external.submissionId
        : mapped.finalCountersignature?.external.submissionId;
    const connectorId =
      claims.block === 'level' && claims.levelKey
        ? mapped.approvalLevels[claims.levelKey]?.connectorId
        : mapped.finalCountersignature?.connectorId;
    if (!envelopeId) {
      throw new EsignError('Missing envelope for signer', 'LINK_NOT_VALID');
    }
    const connector = await this.pinnedConnector(
      connectorId ?? mapped.connectorId,
    );
    const session = await this.adapterFor(connector).createSigningSession({
      envelopeId,
      role: claims.role,
      name: loc.signer.name,
      email: loc.signer.email,
      clientUserId: clientUserIdForSigner({
        workflowRunId: mapped.workflowRunId,
        block: claims.block,
        levelKey: claims.levelKey ?? null,
        role: claims.role,
      }),
      returnUrl: this.returnUrl(),
    });

    return {
      mode: 'sign',
      role: claims.role,
      block: claims.block,
      documentTitle: mapped.contractTitle,
      embedSrc: session.redirectUrl,
      levelKey: claims.levelKey ?? null,
    };
  }

  async handleWebhook(input: {
    provider: string;
    connectorId: string;
    rawBody: Buffer;
    headers: Record<string, string | string[] | undefined>;
  }): Promise<{ ok: true; skipped?: boolean }> {
    const connector = await this.pinnedConnector(input.connectorId);
    if (connector.provider !== input.provider) {
      throw new EsignError('Webhook provider does not match connector', 'VALIDATION');
    }
    const adapter = this.adapterFor(connector);
    if (
      !adapter.verifyWebhook({
        raw: input.rawBody,
        headers: input.headers,
        config: connector.config,
      })
    ) {
      throw new EsignError('Invalid webhook signature', 'WEBHOOK_UNAUTHORIZED');
    }

    const parsed = adapter.parseWebhook(input.rawBody);
    const eventType = webhookKindToLegacyEvent(parsed.kind);
    const eventId = parsed.eventId;
    const externalSubmissionId = parsed.envelopeId;
    if (!externalSubmissionId) {
      return { ok: true, skipped: true };
    }
    if (this.ignoredWebhookEnvelopeIds.has(externalSubmissionId)) {
      return { ok: true, skipped: true };
    }
    const parsedRole = parsed.role;
    let data: Record<string, unknown> = {};
    try {
      const rawJson = JSON.parse(input.rawBody.toString('utf8')) as {
        data?: Record<string, unknown>;
      };
      data = rawJson.data ?? (rawJson as Record<string, unknown>);
    } catch {
      data = {};
    }

    type TxResult =
      | { kind: 'noop' }
      | {
          kind: 'applied';
          workflowRunId: string;
          contractSignatureId: string;
          attemptNumber: number;
          callbackUrl: string | null;
          callbackSecret: string | null;
          block: SignatureBlock;
          levelKey: string | null;
          role: SigningRole;
          fetchBlockSnapshot: boolean;
          /** True when a submitter finished signing (form.completed). */
          signerCompleted: boolean;
          externalSubmissionId: string;
          contractSubmissionId: string | null;
          workflowApprovalLevelId: string | null;
          syncDecline: boolean;
          invites: Array<{
            role: SigningRole;
            block: SignatureBlock;
            email: string;
            name: string;
            token: string;
            levelStepName?: string;
            levelKey?: string;
            contractSignatureId: string;
          }>;
          notifications: Array<{
            type: 'ESIGN_DECLINED' | 'ESIGN_EXPIRED';
            email?: string;
            context: Record<string, unknown>;
            idempotencyKey: string;
          }>;
          callbacks: DocusealCallbackEvent[];
          archiveSubmissionIds: string[];
          connectorId: string;
        };

    const txResult = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          id: string;
          workflowRunId: string;
          attemptNumber: number;
          callbackUrl: string | null;
          callbackSecret: string | null;
          approvalLevels: unknown;
          finalCountersignature: unknown;
          overallStatus: string;
          contractTitle: string | null;
          requestorEmail: string | null;
          contractSubmissionId: string | null;
          workflowApprovalLevelId: string | null;
        }>
      >`
        SELECT id, "workflowRunId", "attemptNumber", "callbackUrl", "callbackSecret",
               "approvalLevels", "finalCountersignature", "overallStatus", "contractTitle",
               "requestorEmail", "contractSubmissionId", "workflowApprovalLevelId"
        FROM signature."contractSignatures"
        WHERE
          "isCurrent" = true
          AND (
            EXISTS (
              SELECT 1
              FROM jsonb_each(COALESCE("approvalLevels", '{}'::jsonb)) AS lvl(key, val)
              WHERE (val -> 'external' ->> 'submissionId') = ${externalSubmissionId}::text
            )
            OR ("finalCountersignature" -> 'external' ->> 'submissionId') = ${externalSubmissionId}::text
          )
        FOR UPDATE
        LIMIT 1
      `;

      const row = locked[0];
      if (!row) {
        return { kind: 'noop' } satisfies TxResult;
      }

      const levels = parseApprovalLevels(row.approvalLevels);
      const final = parseFinal(row.finalCountersignature);

      const blockLoc = this.findBlockBySubmissionId(
        levels,
        final,
        externalSubmissionId,
      );
      if (!blockLoc) {
        return { kind: 'noop' } satisfies TxResult;
      }

      const role =
        parsedRole ??
        this.firstIncompleteRole(levels, final, blockLoc);
      if (!role) {
        return { kind: 'noop' } satisfies TxResult;
      }

      const signer = this.getSignerAt(levels, final, {
        ...blockLoc,
        role,
      });
      if (!signer) {
        return { kind: 'noop' } satisfies TxResult;
      }

      if (signer.lastWebhookEventId === eventId) {
        return { kind: 'noop' } satisfies TxResult;
      }

      const notifications: Array<{
        type: 'ESIGN_DECLINED' | 'ESIGN_EXPIRED';
        email?: string;
        context: Record<string, unknown>;
        idempotencyKey: string;
      }> = [];

      const callbacks: DocusealCallbackEvent[] = [];
      const inviteList: Array<{
        role: SigningRole;
        block: SignatureBlock;
        email: string;
        name: string;
        token: string;
        levelStepName?: string;
        levelKey?: string;
        contractSignatureId: string;
      }> = [];

      let fetchBlockSnapshot = false;
      let signerCompleted = false;
      let syncDecline = false;
      const now = new Date().toISOString();
      let mutated = false;

      const markSignerWebhook = (s: SignerState) => {
        s.lastWebhookEventId = eventId;
        s.lastWebhookAt = now;
      };

      if (eventType === 'form.viewed' || eventType === 'form.started') {
        if (isSigningStatusAllowed(signer.status)) {
          if (signer.status === SignerStatus.Sent) {
            signer.status = SignerStatus.Opened;
            signer.openedAt = now;
          }
          markSignerWebhook(signer);
          mutated = true;

          if (blockLoc.block === 'level') {
            const levelKey = blockLoc.levelKey;
            if (!levelKey) return { kind: 'noop' } satisfies TxResult;
            const level = levels[levelKey];
            if (
              level &&
              level.status === BlockStatus.Sent &&
              canTransition(level.status, BlockStatus.Signing)
            ) {
              level.status = BlockStatus.Signing;
            }
          } else if (
            final &&
            final.status === BlockStatus.Sent &&
            canTransition(final.status, BlockStatus.Signing)
          ) {
            final.status = BlockStatus.Signing;
          }
        } else {
          return { kind: 'noop' } satisfies TxResult;
        }
      } else if (eventType === 'form.completed') {
        signer.status = SignerStatus.Completed;
        signer.signedAt = now;
        markSignerWebhook(signer);
        mutated = true;
        signerCompleted = true;

        if (blockLoc.block === 'level') {
          const levelKey = blockLoc.levelKey;
          if (!levelKey) return { kind: 'noop' } satisfies TxResult;
          const level = levels[levelKey];
          if (!level) return { kind: 'noop' } satisfies TxResult;

          if (role === 'approver' && level.requiresWitness) {
            if (canTransition(level.status, BlockStatus.WaitingForWitness)) {
              level.status = BlockStatus.WaitingForWitness;
            }
            const witness = level.signers.witness;
            if (witness && witness.status === SignerStatus.Pending) {
              const { token, expiresAt } = this.mintToken({
                contractSignatureId: row.id,
                role: 'witness',
                block: 'level',
                levelKey,
              });
              witness.status = SignerStatus.Sent;
              witness.token = token;
              witness.tokenExpiresAt = expiresAt.toISOString();
              witness.sentAt = now;
              inviteList.push({
                role: 'witness',
                block: 'level',
                email: witness.email,
                name: witness.name,
                token,
                levelStepName: level.stepName,
                levelKey,
                contractSignatureId: row.id,
              });
            }
          } else if (
            role === 'witness' ||
            (role === 'approver' && !level.requiresWitness)
          ) {
            if (canTransition(level.status, BlockStatus.Completed)) {
              level.status = BlockStatus.Completed;
              level.external.completedAt = now;
              fetchBlockSnapshot = true;
              callbacks.push({
                event: DocusealCallbackEventKind.LEVEL_COMPLETED,
                workflowRunId: row.workflowRunId,
                contractSignatureId: row.id,
                attemptNumber: row.attemptNumber,
                overallStatus: row.overallStatus,
                block: 'level',
                levelKey,
                role,
                timestamp: now,
              });
            }
          }
        } else if (final) {
          if (role === 'primary') {
            const needsSecondary =
              final.requiresSecondary ?? !!final.signers.secondary;
            if (needsSecondary) {
              const secondary = final.signers.secondary;
              if (secondary && secondary.status === SignerStatus.Pending) {
                const { token, expiresAt } = this.mintToken({
                  contractSignatureId: row.id,
                  role: 'secondary',
                  block: 'final',
                });
                secondary.status = SignerStatus.Sent;
                secondary.token = token;
                secondary.tokenExpiresAt = expiresAt.toISOString();
                secondary.sentAt = now;
                inviteList.push({
                  role: 'secondary',
                  block: 'final',
                  email: secondary.email,
                  name: secondary.name,
                  token,
                  contractSignatureId: row.id,
                });
              }
              if (
                final.status === BlockStatus.Sent &&
                canTransition(final.status, BlockStatus.Signing)
              ) {
                final.status = BlockStatus.Signing;
              }
            } else if (canTransition(final.status, BlockStatus.Completed)) {
              final.status = BlockStatus.Completed;
              final.external.completedAt = now;
              fetchBlockSnapshot = true;
            }
          } else if (role === 'secondary') {
            if (canTransition(final.status, BlockStatus.Completed)) {
              final.status = BlockStatus.Completed;
              final.external.completedAt = now;
              fetchBlockSnapshot = true;
            }
          }
        }
      } else if (eventType === 'form.declined') {
        const reason =
          typeof data.decline_reason === 'string'
            ? data.decline_reason
            : typeof (data as { declineReason?: string }).declineReason ===
                'string'
              ? (data as { declineReason: string }).declineReason
              : null;
        signer.status = SignerStatus.Declined;
        signer.declinedAt = now;
        signer.declineReason = reason;
        markSignerWebhook(signer);
        mutated = true;
        syncDecline = true;

        if (blockLoc.block === 'level') {
          const levelKey = blockLoc.levelKey;
          if (!levelKey) return { kind: 'noop' } satisfies TxResult;
          const level = levels[levelKey];
          if (level && canTransition(level.status, BlockStatus.Declined)) {
            level.status = BlockStatus.Declined;
          }
        } else if (final && canTransition(final.status, BlockStatus.Declined)) {
          final.status = BlockStatus.Declined;
        }

        cancelRunAfterDecline(
          levels,
          final,
          blockLoc.block,
          blockLoc.levelKey,
          role,
        );

        const declinedLevel =
          blockLoc.block === 'level' && blockLoc.levelKey
            ? levels[blockLoc.levelKey]
            : null;
        const stepName =
          declinedLevel?.stepName ??
          (blockLoc.block === 'final' ? 'Final countersignature' : 'Approval');
        const contractTitle =
          row.contractTitle?.trim() || 'Contract document';
        const submissionLink = `${this.config.appBaseUrl.replace(/\/$/, '')}/contracts/${row.workflowRunId}`;
        const notifyEmail =
          (row.requestorEmail ?? '').trim() || signer.email;

        notifications.push({
          type: 'ESIGN_DECLINED',
          email: notifyEmail,
          context: {
            contractTitle,
            declinerName: signer.name,
            declineReason: reason ?? 'No reason provided',
            stepName,
            role,
            submissionLink,
            workflowRunId: row.workflowRunId,
          },
          idempotencyKey: `esign:declined:${row.id}:${eventId}`,
        });
        callbacks.push({
          event: DocusealCallbackEventKind.DECLINED,
          workflowRunId: row.workflowRunId,
          contractSignatureId: row.id,
          attemptNumber: row.attemptNumber,
          overallStatus: row.overallStatus,
          block: blockLoc.block,
          levelKey: blockLoc.levelKey,
          role,
          timestamp: now,
        });
      } else if (eventType === 'submission.expired') {
        if (blockLoc.block === 'level') {
          const levelKey = blockLoc.levelKey;
          if (!levelKey) return { kind: 'noop' } satisfies TxResult;
          const level = levels[levelKey];
          if (level && canTransition(level.status, BlockStatus.Expired)) {
            level.status = BlockStatus.Expired;
            mutated = true;
          }
        } else if (final && canTransition(final.status, BlockStatus.Expired)) {
          final.status = BlockStatus.Expired;
          mutated = true;
        }
        if (mutated) {
          notifications.push({
            type: 'ESIGN_EXPIRED',
            context: { workflowRunId: row.workflowRunId },
            idempotencyKey: `esign:expired:${row.id}:${externalSubmissionId}`,
          });
          callbacks.push({
            event: DocusealCallbackEventKind.EXPIRED,
            workflowRunId: row.workflowRunId,
            contractSignatureId: row.id,
            attemptNumber: row.attemptNumber,
            overallStatus: row.overallStatus,
            block: blockLoc.block,
            levelKey: blockLoc.levelKey,
            timestamp: now,
          });
        }
      } else if (eventType === 'submission.completed') {
        return { kind: 'noop' } satisfies TxResult;
      } else {
        return { kind: 'noop' } satisfies TxResult;
      }

      if (!mutated) {
        return { kind: 'noop' } satisfies TxResult;
      }

      const overall = deriveOverallStatus(levels, final);
      if (overall === 'Completed') {
        callbacks.push({
          event: DocusealCallbackEventKind.RUN_COMPLETED,
          workflowRunId: row.workflowRunId,
          contractSignatureId: row.id,
          attemptNumber: row.attemptNumber,
          overallStatus: overall,
          timestamp: now,
        });
      }

      for (const cb of callbacks) {
        cb.overallStatus = overall;
      }

      await tx.contractSignatures.update({
        where: { id: row.id },
        data: {
          approvalLevels: levels as unknown as Prisma.InputJsonValue,
          finalCountersignature:
            final === null
              ? Prisma.DbNull
              : (final as unknown as Prisma.InputJsonValue),
          overallStatus: overall,
          ...(fetchBlockSnapshot
            ? { envelopeId: externalSubmissionId }
            : {}),
          updatedAt: new Date(),
        },
      });

      return {
        kind: 'applied',
        workflowRunId: row.workflowRunId,
        contractSignatureId: row.id,
        attemptNumber: row.attemptNumber,
        callbackUrl: row.callbackUrl,
        callbackSecret: row.callbackSecret,
        block: blockLoc.block,
        levelKey: blockLoc.levelKey,
        role,
        fetchBlockSnapshot,
        signerCompleted,
        externalSubmissionId,
        contractSubmissionId: row.contractSubmissionId,
        workflowApprovalLevelId: row.workflowApprovalLevelId,
        syncDecline,
        invites: inviteList,
        notifications,
        callbacks,
        archiveSubmissionIds: collectSubmissionIds(levels, final),
        connectorId: connector.id,
      } satisfies TxResult;
    });

    if (txResult.kind === 'noop') {
      return { ok: true, skipped: true };
    }

    if (txResult.notifications.some((n) => n.type === 'ESIGN_DECLINED')) {
      for (const submissionId of txResult.archiveSubmissionIds) {
        await this.voidPinnedEnvelope(
          txResult.connectorId,
          submissionId,
          'Declined',
        );
      }
    }

    // Sync approval/form BEFORE workflow callbacks. Never let sync abort invites/callbacks.
    // On every form.completed: fetch PDF, archive to S3 (app port), and when the block
    // completes also store JSONB snapshot + sync CLM timestamps.
    if (
      txResult.signerCompleted &&
      txResult.contractSubmissionId &&
      (txResult.fetchBlockSnapshot || this.signedPdfArchive)
    ) {
      let signedDocumentUrl: string | null = null;
      let signedBuf: Buffer | null = null;
      let envelopeStatus: string | null = null;
      let envelopsummary: Prisma.InputJsonValue | null = null;
      try {
        const docs = await this.attachBlockDocumentsUnlocked({
          workflowRunId: txResult.workflowRunId,
          block: txResult.block,
          levelKey: txResult.levelKey,
          role: txResult.role,
          externalSubmissionId: txResult.externalSubmissionId,
          connectorId: txResult.connectorId,
          persistJsonb: txResult.fetchBlockSnapshot,
        });
        signedDocumentUrl = docs.signedDocumentUrl;
        signedBuf = docs.signedBuf;
        envelopeStatus = docs.envelopeStatus;
        envelopsummary = docs.envelopsummary;
      } catch {
        // Still mark the level/final complete in CLM even if DocuSeal PDF fetch fails.
      }

      if (signedBuf && this.signedPdfArchive) {
        await this.signedPdfArchive
          .archive({
            contractSubmissionId: txResult.contractSubmissionId,
            pdf: signedBuf,
            fileName: 'contract-signed.pdf',
          })
          .catch((err) => {
            console.error(
              `[docuseal] signed PDF S3 archive failed run=${txResult.workflowRunId}:`,
              err,
            );
          });
      }

      if (txResult.fetchBlockSnapshot) {
        try {
          await syncContractAfterBlockSigned(this.prisma, {
            contractSubmissionId: txResult.contractSubmissionId,
            workflowApprovalLevelId: txResult.workflowApprovalLevelId,
            levelKey: txResult.levelKey,
            block: txResult.block,
            role: txResult.role,
            envelopeId: txResult.externalSubmissionId,
            signedDocumentUrl,
            completedAt: new Date(),
            blockCompleted: true,
            envelopeStatus,
            envelopsummary,
          });
        } catch (err) {
          // ponytail: sync must not block LEVEL_COMPLETED / initiate-final
          console.error(
            `[docuseal] syncContractAfterBlockSigned failed run=${txResult.workflowRunId}:`,
            err,
          );
        }
      }
    }

    for (const invite of txResult.invites) {
      try {
        await this.notifications?.emitEsignInvite({
          role: invite.role,
          block: invite.block,
          email: invite.email,
          name: invite.name,
          magicLink: this.magicLink(invite.token),
          levelStepName: invite.levelStepName,
          contractSignatureId: invite.contractSignatureId,
          levelKey: invite.levelKey,
        });
      } catch (err) {
        console.error(`[docuseal] esign invite failed:`, err);
      }
    }

    // Approver finished but witness pending — stamp esignCompletedAt (block not complete yet).
    if (
      txResult.signerCompleted &&
      txResult.contractSubmissionId &&
      txResult.block === 'level' &&
      txResult.role === 'approver' &&
      !txResult.fetchBlockSnapshot
    ) {
      await syncContractAfterBlockSigned(this.prisma, {
        contractSubmissionId: txResult.contractSubmissionId,
        workflowApprovalLevelId: txResult.workflowApprovalLevelId,
        levelKey: txResult.levelKey,
        block: txResult.block,
        role: 'approver',
        envelopeId: txResult.externalSubmissionId,
        signedDocumentUrl: null,
        completedAt: new Date(),
        blockCompleted: false,
        envelopeStatus: 'waiting_for_witness',
      }).catch((err) => {
        console.error(
          `[docuseal] syncContractAfterBlockSigned (approver pre-witness) failed:`,
          err,
        );
      });
    }

    const witnessInvite = txResult.invites.find(
      (i) => i.role === 'witness' && i.block === 'level',
    );
    if (witnessInvite && txResult.contractSubmissionId) {
      await syncWitnessSignInitiated(this.prisma, {
        contractSubmissionId: txResult.contractSubmissionId,
        workflowApprovalLevelId: txResult.workflowApprovalLevelId,
        levelKey: witnessInvite.levelKey ?? txResult.levelKey,
        envelopeId: txResult.externalSubmissionId,
        initiatedAt: new Date(),
        envelopeStatus: 'waiting_for_witness',
      }).catch((err) => {
        console.error(`[docuseal] syncWitnessSignInitiated failed:`, err);
      });
    }

    for (const n of txResult.notifications) {
      try {
        await this.notifications?.emitEsignEvent?.(n);
      } catch (err) {
        console.error(`[docuseal] esign event notify failed:`, err);
      }
    }

    for (const payload of txResult.callbacks) {
      try {
        if (this.workflowEventHandler) {
          await this.workflowEventHandler(payload);
        } else if (txResult.callbackUrl && txResult.callbackSecret) {
          await postDocusealCallback({
            callbackUrl: txResult.callbackUrl,
            callbackSecret: txResult.callbackSecret,
            payload,
          });
        }
      } catch (err) {
        console.error(
          `[docuseal] workflow callback ${payload.event} failed run=${payload.workflowRunId}:`,
          err,
        );
      }
    }

    // Level decline only — counterparty (final) must not reset form/approvals.
    if (
      txResult.kind === 'applied' &&
      txResult.syncDecline &&
      txResult.contractSubmissionId &&
      txResult.block === 'level'
    ) {
      try {
        await syncContractOnDecline(this.prisma, {
          contractSubmissionId: txResult.contractSubmissionId,
          workflowApprovalLevelId: txResult.workflowApprovalLevelId,
          levelKey: txResult.levelKey,
          declinedAt: new Date(),
        });
      } catch (err) {
        console.error(`[docuseal] syncContractOnDecline failed:`, err);
      }
    }

    return { ok: true };
  }

  private getSignerAt(
    levels: Record<string, ApprovalLevelState>,
    final: FinalCountersignatureState | null,
    target: BlockLocation & { role: SigningRole },
  ): SignerState | undefined {
    if (target.block === 'level' && target.levelKey) {
      const level = levels[target.levelKey];
      if (!level) return undefined;
      if (target.role === 'approver') return level.signers.approver;
      return level.signers.witness;
    }
    if (!final) return undefined;
    if (target.role === 'primary') return final.signers.primary;
    return final.signers.secondary;
  }

  private async patchSignerToken(input: {
    workflowRunId: string;
    block: SignatureBlock;
    levelKey: string | null;
    role: SigningRole;
    token: string;
    tokenExpiresAt: string;
  }): Promise<void> {
    if (input.block === 'level' && input.levelKey) {
      await this.prisma.$executeRaw`
        UPDATE signature."contractSignatures"
        SET
          "approvalLevels" = jsonb_set(
            jsonb_set(
              COALESCE("approvalLevels", '{}'::jsonb),
              ARRAY[${input.levelKey}::text, 'signers', ${input.role}::text, 'token'],
              to_jsonb(${input.token}::text),
              true
            ),
            ARRAY[${input.levelKey}::text, 'signers', ${input.role}::text, 'tokenExpiresAt'],
            to_jsonb(${input.tokenExpiresAt}::text),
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
          jsonb_set(
            COALESCE("finalCountersignature", '{}'::jsonb),
            ARRAY['signers', ${input.role}::text, 'token'],
            to_jsonb(${input.token}::text),
            true
          ),
          ARRAY['signers', ${input.role}::text, 'tokenExpiresAt'],
          to_jsonb(${input.tokenExpiresAt}::text),
          true
        ),
        "updatedAt" = now()
      WHERE "workflowRunId" = ${input.workflowRunId}::uuid AND "isCurrent" = true
    `;
  }

  private async attachBlockDocumentsUnlocked(input: {
    workflowRunId: string;
    block: SignatureBlock;
    levelKey: string | null;
    role: SigningRole;
    externalSubmissionId: string;
    connectorId: string;
    persistJsonb?: boolean;
  }): Promise<{
    signedDocumentUrl: string | null;
    signedBuf: Buffer | null;
    envelopeStatus: string | null;
    envelopsummary: Prisma.InputJsonValue | null;
  }> {
    const persistJsonb = input.persistJsonb !== false;
    const connector = await this.pinnedConnector(input.connectorId);
    const signedBuf = await this.adapterFor(connector).downloadSignedPdf(
      input.externalSubmissionId,
    );
    const envelopeStatus = 'completed';
    const envelopsummary: Prisma.InputJsonValue = {
      id: input.externalSubmissionId,
      status: envelopeStatus,
      provider: connector.provider,
    };
    const signedDocumentUrl = null;
    const signedMeta = { name: 'contract-signed.pdf' };

    if (!persistJsonb || !signedBuf) {
      return { signedDocumentUrl, signedBuf, envelopeStatus, envelopsummary };
    }

    await this.prisma.$transaction(async (tx) => {
      const store = new PostgresDocumentStore(tx);
      if (signedBuf) {
        await store.saveSignerDocument({
          workflowRunId: input.workflowRunId,
          block: input.block,
          levelKey: input.levelKey,
          role: input.role,
          kind: 'signed',
          fileName: signedMeta?.name ?? 'contract-signed.pdf',
          mimeType: 'application/pdf',
          content: signedBuf,
        });
        await store.save({
          workflowRunId: input.workflowRunId,
          block: input.block,
          levelKey: input.levelKey,
          kind: 'signed',
          fileName: signedMeta?.name ?? 'contract-signed.pdf',
          mimeType: 'application/pdf',
          content: signedBuf,
        });
      }
    });

    return { signedDocumentUrl, signedBuf, envelopeStatus, envelopsummary };
  }
}
