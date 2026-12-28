import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import type {
  EsignInviteParams,
  EsignNotificationPort,
} from '@clm/esign';
import {
  buildActionLink,
  formatDisplayDate,
} from '../workflow-notifications/build-notification-context.js';
import { emitWorkflowNotification } from '../workflow-notifications/emit-workflow-notification.js';
import { WORKFLOW_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';

const EVENT_TO_TEMPLATE = {
  ESIGN_DECLINED: WORKFLOW_NOTIFICATION_TEMPLATE_CODE.ESIGN_DECLINED,
  ESIGN_EXPIRED: WORKFLOW_NOTIFICATION_TEMPLATE_CODE.ESIGN_EXPIRED,
} as const;

type SubmissionNotifyBundle = {
  formId: string;
  formSubmissionsCode: string | null;
  vendorName: string;
  requesterName: string;
  requestDate: string;
};

/**
 * Routes DocuSeal e-sign notifies through emitWorkflowNotification
 * (tenant DB template if present, else lib catalog).
 */
@Injectable()
export class EsignNotificationAdapter implements EsignNotificationPort {
  private readonly logger = new Logger(EsignNotificationAdapter.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  async emitEsignInvite(params: EsignInviteParams): Promise<void> {
    try {
      const bundle = await this.loadBundleBySignatureId(
        params.contractSignatureId,
      );
      const templateCode = params.resend
        ? WORKFLOW_NOTIFICATION_TEMPLATE_CODE.ESIGN_TRIGGER
        : WORKFLOW_NOTIFICATION_TEMPLATE_CODE.ESIGN_INVITE;
      const signerName = params.name?.trim() || params.email;
      const context: Record<string, unknown> = {
        contract_id: bundle?.formSubmissionsCode ?? '',
        vendor_name: bundle?.vendorName ?? '',
        requester_name: bundle?.requesterName ?? '',
        request_date: bundle?.requestDate ?? formatDisplayDate(new Date()),
        signer_name: signerName,
        redirect_link: params.magicLink,
        magicLink: params.magicLink,
        action_link: params.magicLink,
        name: signerName,
        role: params.role,
        block: params.block,
        levelStepName: params.levelStepName ?? '',
      };

      await emitWorkflowNotification(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        {
          templateCode,
          recipientEmails: [params.email],
          context,
          idempotencyKey: params.resend
            ? `esign:invite:${params.role}:${params.contractSignatureId}:${params.levelKey ?? 'final'}:resend:${Date.now()}`
            : `esign:invite:${params.role}:${params.contractSignatureId}:${params.levelKey ?? 'final'}`,
        },
      );
    } catch (err) {
      this.logger.warn(`ESIGN_INVITE emit failed: ${String(err)}`);
    }
  }

  async emitEsignEvent(params: {
    type: 'ESIGN_DECLINED' | 'ESIGN_EXPIRED';
    email?: string;
    context: Record<string, unknown>;
    idempotencyKey: string;
  }): Promise<void> {
    const templateCode = EVENT_TO_TEMPLATE[params.type];
    if (!templateCode) return;
    try {
      const context =
        params.type === 'ESIGN_DECLINED'
          ? await this.mapDeclinedContext(params.context)
          : params.type === 'ESIGN_EXPIRED'
            ? await this.mapExpiredContext(params.context)
            : params.context;

      await emitWorkflowNotification(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        {
          templateCode,
          recipientEmails: params.email ? [params.email] : [],
          context,
          idempotencyKey: params.idempotencyKey,
          requireRecipients: false,
        },
      );
    } catch (err) {
      this.logger.warn(`${params.type} emit failed: ${String(err)}`);
    }
  }

  private async mapDeclinedContext(
    raw: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const workflowRunId =
      typeof raw.workflowRunId === 'string' ? raw.workflowRunId : null;
    const bundle = workflowRunId
      ? await this.loadBundleByFormId(workflowRunId)
      : null;

    const signerName =
      (typeof raw.declinerName === 'string' && raw.declinerName.trim()) ||
      (typeof raw.signer_name === 'string' && raw.signer_name.trim()) ||
      '';
    const declineReason =
      (typeof raw.declineReason === 'string' && raw.declineReason) ||
      (typeof raw.decline_reason === 'string' && raw.decline_reason) ||
      'No reason provided';
    const declinedAt =
      raw.declinedAt instanceof Date
        ? raw.declinedAt
        : typeof raw.declined_date === 'string'
          ? new Date(raw.declined_date)
          : new Date();

    const detailLink = bundle
      ? buildActionLink(bundle.formId)
      : typeof raw.submissionLink === 'string'
        ? raw.submissionLink
        : '';

    return {
      contract_id: bundle?.formSubmissionsCode ?? '',
      signer_name: signerName,
      declined_date: formatDisplayDate(declinedAt),
      decline_reason: declineReason,
      action_link: detailLink,
      redirect_link: detailLink,
    };
  }

  /** Fill DB template keys — DocuSeal expired callback only sends workflowRunId. */
  private async mapExpiredContext(
    raw: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const workflowRunId =
      typeof raw.workflowRunId === 'string' ? raw.workflowRunId : null;
    const bundle = workflowRunId
      ? await this.loadBundleByFormId(workflowRunId)
      : null;
    const detailLink = bundle ? buildActionLink(bundle.formId) : '';
    return {
      ...raw,
      contract_id: bundle?.formSubmissionsCode ?? '',
      vendor_name: bundle?.vendorName ?? '',
      requester_name: bundle?.requesterName ?? '',
      expired_date: formatDisplayDate(new Date()),
      action_link: detailLink,
      redirect_link: detailLink,
    };
  }

  private async loadBundleBySignatureId(
    contractSignatureId: string,
  ): Promise<SubmissionNotifyBundle | null> {
    const sig = await this.db.contractSignatures.findFirst({
      where: { id: contractSignatureId },
      select: { workflowRunId: true },
    });
    if (!sig?.workflowRunId) return null;
    return this.loadBundleByFormId(sig.workflowRunId);
  }

  private async loadBundleByFormId(
    formId: string,
  ): Promise<SubmissionNotifyBundle | null> {
    const row = await this.db.formSubmission.findFirst({
      where: { id: formId, isActive: true },
      select: {
        id: true,
        formSubmissionsCode: true,
        createdAt: true,
        vendor: { select: { organisationName: true } },
        createdByProfile: {
          select: { firstName: true, lastName: true },
        },
      },
    });
    if (!row) return null;
    const profile = row.createdByProfile;
    return {
      formId: row.id,
      formSubmissionsCode: row.formSubmissionsCode,
      vendorName: row.vendor?.organisationName?.trim() ?? '',
      requesterName: profile
        ? `${profile.firstName} ${profile.lastName}`.trim()
        : '',
      requestDate: formatDisplayDate(row.createdAt),
    };
  }
}
