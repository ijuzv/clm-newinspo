import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { ConnectorRepository } from '@clm/notification-tenant';
import {
  EsignService,
  type EsignWorkflowEventHandler,
} from './esign.service.js';
import { linkTtlFromEnv } from './esign.tokens.js';
import { PostgresDocumentStore } from './document-store.postgres.js';
import {
  EsignError,
  type ContractSignatureRow,
  type EsignNotificationPort,
  type EsignSignedPdfArchivePort,
  InitiateFinalCountersignatureInput,
  InitiateLevelSigningInput,
  ResolveSigningSessionResult,
  SignatureBlock,
  SigningRole,
} from './esign.types.js';
import type {
  EsignConnectorResolver,
  EsignPdfSourcePort,
  ResolvedEsignConnector,
} from './esign.connector.js';
import { asEsignProvider } from './adapters/create-esign-adapter.js';
import { overlayHostedEsignConfig } from './esign.hosted-config.js';
import { RecipientType } from '@clm/notification-core';
import {
  TenantNotificationService,
  TenantNotificationType,
} from '@clm/notification-tenant';
import { ESIGN_NOTIFICATION_PORT } from './esign.notification-port.token.js';
import { ESIGN_SIGNED_PDF_ARCHIVE_PORT } from './esign.signed-pdf-archive-port.token.js';
import { ESIGN_PDF_SOURCE_PORT } from './esign.pdf-source-port.token.js';

export function createCatalogEsignNotificationPort(
  notifications: TenantNotificationService,
  logger: Logger,
): EsignNotificationPort {
  return {
    emitEsignInvite: async (params) => {
      try {
        await notifications.emit({
          type: TenantNotificationType.ESIGN_INVITE,
          recipients: [{ type: RecipientType.EMAIL, ref: params.email }],
          context: {
            name: params.name ?? params.email,
            role: params.role,
            block: params.block,
            magicLink: params.magicLink,
            action_link: params.magicLink,
            levelStepName: params.levelStepName ?? '',
          },
          idempotencyKey: params.resend
            ? `esign:invite:${params.role}:${params.contractSignatureId}:${params.levelKey ?? 'final'}:resend:${Date.now()}`
            : `esign:invite:${params.role}:${params.contractSignatureId}:${params.levelKey ?? 'final'}`,
        });
      } catch (err) {
        logger.warn(`ESIGN_INVITE emit failed: ${String(err)}`);
      }
    },
    emitEsignEvent: async (params) => {
      const typeMap: Record<string, TenantNotificationType> = {
        ESIGN_DECLINED: TenantNotificationType.ESIGN_DECLINED,
        ESIGN_EXPIRED: TenantNotificationType.ESIGN_EXPIRED,
      };
      const type = typeMap[params.type];
      if (!type) return;
      try {
        await notifications.emit({
          type,
          recipients: params.email
            ? [{ type: RecipientType.EMAIL, ref: params.email }]
            : [],
          context: params.context,
          idempotencyKey: params.idempotencyKey,
        });
      } catch (err) {
        logger.warn(`${params.type} emit failed: ${String(err)}`);
      }
    },
  };
}

@Injectable()
export class EsignNestService implements EsignConnectorResolver {
  private readonly logger = new Logger(EsignNestService.name);
  private service: EsignService | null = null;
  private workflowEventHandler: EsignWorkflowEventHandler | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: TenantNotificationService,
    private readonly connectors: ConnectorRepository,
    @Inject(ESIGN_PDF_SOURCE_PORT)
    private readonly pdfSource: EsignPdfSourcePort,
    @Optional()
    @Inject(ESIGN_NOTIFICATION_PORT)
    private readonly notificationPort?: EsignNotificationPort,
    @Optional()
    @Inject(ESIGN_SIGNED_PDF_ARCHIVE_PORT)
    private readonly signedPdfArchivePort?: EsignSignedPdfArchivePort,
  ) {}

  setWorkflowEventHandler(handler: EsignWorkflowEventHandler | null): void {
    this.workflowEventHandler = handler;
    this.service?.setWorkflowEventHandler(handler);
  }

  async getDefault(): Promise<ResolvedEsignConnector> {
    const row = await this.connectors.findDefaultActiveByCategory('esign');
    if (!row) {
      throw new EsignError(
        'No active e-sign connector is configured',
        'VALIDATION',
      );
    }
    return this.toResolved(row);
  }

  async getById(id: string): Promise<ResolvedEsignConnector | null> {
    const row = await this.connectors.findById(id);
    if (!row || row.category !== 'esign') return null;
    return this.toResolved(row);
  }

  /** Connector row -> adapter config (SST keys overlaid when hosted). */
  async toResolved(row: {
    id: string;
    connectorType: string;
    config: Record<string, unknown>;
    useHostedCredentials: boolean;
  }): Promise<ResolvedEsignConnector> {
    const provider = asEsignProvider(row.connectorType);
    const config = row.useHostedCredentials
      ? await overlayHostedEsignConfig(this.connectors, provider, row.config)
      : row.config;
    return { id: row.id, provider, config };
  }

  private getService(): EsignService {
    if (this.service) return this.service;

    const documentStore = new PostgresDocumentStore(this.prisma);
    const port =
      this.notificationPort ??
      createCatalogEsignNotificationPort(this.notifications, this.logger);

    this.service = new EsignService(
      this.prisma,
      {
        tokenSecret:
          process.env.ESIGN_TOKEN_SECRET ??
          process.env.BETTER_AUTH_SECRET ??
          'dev-secret-change-me-in-production',
        appBaseUrl: process.env.CLM_APP_BASE_URL ?? 'http://localhost:4200',
        esignLinkBaseUrl: (
          process.env.CLM_API_PUBLIC_URL ??
          process.env.CLM_API_BASE_URL ??
          process.env.API_PUBLIC_URL ??
          'http://localhost:3000'
        )
          .replace(/\/$/, '')
          .replace(/\/api$/i, ''),
        linkTtl: linkTtlFromEnv(),
      },
      documentStore,
      this,
      this.pdfSource,
      port,
      this.signedPdfArchivePort,
    );
    if (this.workflowEventHandler) {
      this.service.setWorkflowEventHandler(this.workflowEventHandler);
    }
    return this.service;
  }

  private mapError(err: unknown): never {
    if (err instanceof EsignError) {
      if (err.code === 'WEBHOOK_UNAUTHORIZED') {
        throw new UnauthorizedException(err.message);
      }
      if (err.code === 'NOT_FOUND') {
        throw new NotFoundException(err.message);
      }
      if (
        err.code === 'INVALID_TOKEN' ||
        err.code === 'TOKEN_EXPIRED' ||
        err.code === 'LINK_NOT_VALID' ||
        err.code === 'ATTEMPT_STALE'
      ) {
        throw new BadRequestException(err.message);
      }
      throw new BadRequestException(err.message);
    }
    throw err;
  }

  async handleWebhook(input: {
    provider: string;
    connectorId: string;
    rawBody: Buffer;
    headers: Record<string, string | string[] | undefined>;
  }) {
    try {
      return await this.getService().handleWebhook(input);
    } catch (err) {
      this.mapError(err);
    }
  }

  async resolveSigningSession(
    token: string,
  ): Promise<ResolveSigningSessionResult> {
    try {
      return await this.getService().resolveSigningSession(token);
    } catch (err) {
      this.mapError(err);
    }
  }

  async getAttemptHistory(workflowRunId: string) {
    try {
      return await this.getService().getAttemptHistory(workflowRunId);
    } catch (err) {
      this.mapError(err);
    }
  }

  async restartRun(workflowRunId: string) {
    try {
      return await this.getService().restartRun(workflowRunId);
    } catch (err) {
      this.mapError(err);
    }
  }

  async resetReferbackLevelEsign(input: {
    workflowRunId: string;
    workflowLevelId: string;
    referBackUserId: string;
    isGroupLevel: boolean;
  }) {
    try {
      await this.getService().resetReferbackLevelEsign(input);
    } catch (err) {
      this.mapError(err);
    }
  }

  async resendAllOutstanding(workflowRunId: string) {
    try {
      return await this.getService().resendAllOutstanding(workflowRunId);
    } catch (err) {
      this.mapError(err);
    }
  }

  async resendSignerInvite(input: {
    workflowRunId: string;
    block: SignatureBlock;
    levelKey: string | null;
    role: SigningRole;
  }) {
    try {
      return await this.getService().resendSignerInvite(input);
    } catch (err) {
      this.mapError(err);
    }
  }

  async resendCurrentSignerMagicLink(workflowRunId: string) {
    try {
      return await this.getService().resendCurrentSignerMagicLink(workflowRunId);
    } catch (err) {
      this.mapError(err);
    }
  }

  async getByWorkflowRunIdOrThrow(
    workflowRunId: string,
  ): Promise<ContractSignatureRow> {
    try {
      return await this.getService().getByWorkflowRunIdOrThrow(workflowRunId);
    } catch (err) {
      this.mapError(err);
    }
  }

  async getDocument(input: {
    workflowRunId: string;
    block: SignatureBlock;
    levelKey?: string | null;
    kind: 'signed' | 'auditLog';
  }) {
    const doc = await this.getService().getDocument(input);
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  async initiateLevelSigning(
    input: InitiateLevelSigningInput,
  ): Promise<ContractSignatureRow> {
    try {
      return await this.getService().initiateLevelSigning(input);
    } catch (err) {
      this.mapError(err);
    }
  }

  async initiateFinalCountersignature(
    input: InitiateFinalCountersignatureInput,
  ): Promise<ContractSignatureRow> {
    try {
      return await this.getService().initiateFinalCountersignature(input);
    } catch (err) {
      this.mapError(err);
    }
  }

  async retriggerFinalCountersignature(input: {
    workflowRunId: string;
    callbackUrl?: string;
    callbackSecret?: string;
  }): Promise<ContractSignatureRow> {
    try {
      return await this.getService().retriggerFinalCountersignature(input);
    } catch (err) {
      this.mapError(err);
    }
  }

  async rollupGroupSubsetLevelAtQuorum(input: {
    workflowRunId: string;
    subsetId: string;
    workflowLevelId: string;
  }): Promise<void> {
    try {
      await this.getService().rollupGroupSubsetLevelAtQuorum(input);
    } catch (err) {
      this.mapError(err);
    }
  }

  signUrlForLevel(row: ContractSignatureRow, levelKey: string): string | null {
    return this.getService().signUrlForLevel(row, levelKey);
  }

  async hasOpenEnvelopesForConnector(connectorId: string): Promise<boolean> {
    return this.getService().hasOpenEnvelopesForConnector(connectorId);
  }

  listInFlightBlocksForConnector(connectorId: string) {
    return this.getService().listInFlightBlocksForConnector(connectorId);
  }

  async migrateInFlightBlock(input: {
    contractSignatureId: string;
    block: SignatureBlock;
    levelKey: string | null;
    oldEnvelopeId: string;
    fromConnectorId: string;
    toConnectorId: string;
    voidConnector?: ResolvedEsignConnector;
  }): Promise<void> {
    try {
      await this.getService().migrateInFlightBlock(input);
    } catch (err) {
      this.mapError(err);
    }
  }
}

/** @deprecated Use EsignNestService */
export const DocusealNestService = EsignNestService;
