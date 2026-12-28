import type { PrismaService } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { TenantNotificationService } from '@clm/notification-tenant';
import {
  RFP_EVALUATION_APPROVAL_SCOPE,
  RFP_PUBLISH_APPROVAL_SCOPE,
} from '../../proposal-evaluation/approval-scope.js';
import { formatDisplayDate } from '../../workflow-notifications/build-notification-context.js';
import {
  resolveApproverEmails,
  uniqueEmails,
} from '../../workflow-notifications/resolve-recipient-emails.js';
import { VENDOR_NOTIFICATION_TEMPLATE_CODE } from '../../workflow-notifications/template-codes.js';
import { emitWelcomeNotification } from '../../welcome-notifications/emit-welcome-notification.js';
import { RFP_VENDOR_INVITATION_STATUS } from '../rfp-status.js';
import {
  RFP_CANCEL_MAIL_SEGMENT,
  RFP_CANCEL_SKIP_PROPOSAL_STATUSES,
  RFP_CANCEL_TYPE,
  type RfpCancelMailSegment,
  type RfpCancelType,
} from './rfp-cancel.constants.js';

type MailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

function appBaseUrl(): string {
  return (
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200'
  );
}

function rfpDetailLink(rfpId: string): string {
  return `${appBaseUrl()}/rfp-management/${rfpId}`;
}

function proposalsLink(): string {
  return `${appBaseUrl()}/proposals`;
}

async function profileEmail(
  db: PrismaService,
  profileId: string | null | undefined,
): Promise<string | null> {
  if (!profileId) return null;
  const row = await db.userProfile.findFirst({
    where: { id: profileId, isActive: true },
    select: { email: true },
  });
  const email = row?.email?.trim();
  return email || null;
}

async function loadRequestorEmail(
  db: PrismaService,
  rfp: { createdBy: string | null; requesterEmail: string | null },
): Promise<string | null> {
  const fromProfile = await profileEmail(db, rfp.createdBy);
  if (fromProfile) return fromProfile;
  const fallback = rfp.requesterEmail?.trim();
  return fallback || null;
}

async function loadVendorEmails(
  db: PrismaService,
  rfpSubmissionId: string,
  kind: 'invited' | 'submitted',
): Promise<string[]> {
  if (kind === 'submitted') {
    const proposals = await db.proposalSubmissions.findMany({
      where: {
        rfpSubmissionId,
        isActive: true,
        status: { notIn: [...RFP_CANCEL_SKIP_PROPOSAL_STATUSES] },
      },
      select: {
        organisations: {
          select: { email: true, linkedUserProfileId: true },
        },
      },
    });
    const emails: string[] = [];
    for (const row of proposals) {
      const org = row.organisations;
      if (!org) continue;
      const fromProfile = await profileEmail(db, org.linkedUserProfileId);
      const email = fromProfile || org.email?.trim() || '';
      if (email) emails.push(email);
    }
    return uniqueEmails(emails);
  }

  const invitations = await db.rfpVendorInvitations.findMany({
    where: {
      rfpSubmissionId,
      isActive: true,
      // Include expired — cancel persist expires invites before mail runs.
      status: { not: RFP_VENDOR_INVITATION_STATUS.DECLINED },
    },
    select: {
      organisations: {
        select: { email: true, linkedUserProfileId: true },
      },
    },
  });
  const emails: string[] = [];
  for (const row of invitations) {
    const fromProfile = await profileEmail(
      db,
      row.organisations.linkedUserProfileId,
    );
    const email = fromProfile || row.organisations.email?.trim() || '';
    if (email) emails.push(email);
  }
  return uniqueEmails(emails);
}

async function loadPendingRoleEmails(
  db: PrismaService,
  rfpSubmissionId: string,
  isProposalEvaluation: boolean,
): Promise<string[]> {
  const scope = isProposalEvaluation
    ? RFP_EVALUATION_APPROVAL_SCOPE
    : RFP_PUBLISH_APPROVAL_SCOPE;
  const pending = await db.submissionApprovals.findFirst({
    where: {
      rfpSubmissionId,
      ...scope,
      // isActive may already be false — cancel deactivates live rows first.
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    },
    orderBy: { levelOrder: 'asc' },
    select: {
      roleId: true,
      departmentId: true,
      delegateUserId: true,
      isReportingManager: true,
      workflowLevels: { select: { delegationApproval: true } },
    },
  });
  if (!pending) return [];
  const rfp = await db.rfpSubmissions.findFirst({
    where: { id: rfpSubmissionId },
    select: {
      userProfiles_rfpSubmissions_createdByTouserProfiles: {
        select: { primaryManagerId: true, secondaryManagerId: true },
      },
    },
  });
  const managers = rfp?.userProfiles_rfpSubmissions_createdByTouserProfiles;
  return resolveApproverEmails(
    db,
    {
      roleId: pending.roleId,
      departmentId: pending.departmentId,
      delegateUserId: pending.delegateUserId,
      isReportingManager: pending.isReportingManager,
      delegationEnabled: pending.workflowLevels?.delegationApproval === true,
    },
    managers
      ? {
          primaryManagerId: managers.primaryManagerId,
          secondaryManagerId: managers.secondaryManagerId,
        }
      : null,
  );
}

async function loadReferBackActorEmail(
  db: PrismaService,
  rfpSubmissionId: string,
): Promise<string | null> {
  const rows = await db.submissionApprovals.findMany({
    where: {
      rfpSubmissionId,
      ...RFP_PUBLISH_APPROVAL_SCOPE,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.REFER_BACK,
    },
    select: { userId: true, delegateUserId: true, levelOrder: true },
  });
  rows.sort((a, b) => b.levelOrder - a.levelOrder);
  const row = rows[0];
  if (!row) return null;
  return (
    (await profileEmail(db, row.delegateUserId)) ||
    (await profileEmail(db, row.userId))
  );
}

function cancelContext(input: {
  rfpName: string;
  rfpNumber: string;
  cancelledAt: Date;
  reason: string;
  actionLink: string;
}): Record<string, unknown> {
  return {
    rfp_name: input.rfpName,
    rfp_number: input.rfpNumber,
    cancelled_date: formatDisplayDate(input.cancelledAt),
    reason: input.reason,
    action_link: input.actionLink,
  };
}

/**
 * Template code `rfp_cancelled` — skips when data team has not seeded it.
 * Requestor cancel: requestor is CC only (never TO). Final-approver cancel:
 * requestor is TO, actor is CC.
 */
export async function emitRfpCancelledMails(
  deps: MailDeps,
  input: {
    rfpId: string;
    actorType: RfpCancelType;
    actorProfileId: string;
    comments: string;
    segment: RfpCancelMailSegment;
    cancelledAt: Date;
  },
): Promise<number> {
  if (input.segment === RFP_CANCEL_MAIL_SEGMENT.NONE) return 0;

  const rfp = await deps.db.rfpSubmissions.findFirst({
    where: { id: input.rfpId, isActive: true },
    select: {
      id: true,
      rfpName: true,
      rfpNumber: true,
      createdBy: true,
      requesterEmail: true,
    },
  });
  if (!rfp) return 0;

  const requestorEmail = await loadRequestorEmail(deps.db, rfp);
  let to: string[] = [];
  let vendorOnly = false;

  if (input.segment === RFP_CANCEL_MAIL_SEGMENT.PENDING_PUBLISH) {
    to = await loadPendingRoleEmails(deps.db, rfp.id, false);
  } else if (input.segment === RFP_CANCEL_MAIL_SEGMENT.REFER_BACK) {
    const actorEmail = await loadReferBackActorEmail(deps.db, rfp.id);
    to = actorEmail ? [actorEmail] : [];
  } else if (input.segment === RFP_CANCEL_MAIL_SEGMENT.INVITED_VENDORS) {
    to = await loadVendorEmails(deps.db, rfp.id, 'invited');
    vendorOnly = true;
  } else if (input.segment === RFP_CANCEL_MAIL_SEGMENT.SUBMITTED_VENDORS) {
    to = await loadVendorEmails(deps.db, rfp.id, 'submitted');
    vendorOnly = true;
  } else if (
    input.segment === RFP_CANCEL_MAIL_SEGMENT.SUBMITTED_VENDORS_AND_EVAL
  ) {
    const submitted = await loadVendorEmails(deps.db, rfp.id, 'submitted');
    const evalRoles = await loadPendingRoleEmails(deps.db, rfp.id, true);
    to = uniqueEmails([...submitted, ...evalRoles]);
    if (to.length === 0) {
      to = await loadVendorEmails(deps.db, rfp.id, 'invited');
      vendorOnly = true;
    } else {
      vendorOnly = evalRoles.length === 0;
    }
  }

  let cc: string[] = [];
  if (input.actorType === RFP_CANCEL_TYPE.FINAL_APPROVER) {
    if (requestorEmail) to = uniqueEmails([...to, requestorEmail]);
    const actorEmail = await profileEmail(deps.db, input.actorProfileId);
    if (actorEmail) cc = [actorEmail];
  } else if (requestorEmail) {
    cc = [requestorEmail];
  }

  const result = await emitWelcomeNotification(deps, {
    templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.RFP_CANCELLED,
    recipientEmails: to,
    ccEmails: cc,
    context: cancelContext({
      rfpName: rfp.rfpName?.trim() || rfp.rfpNumber || 'RFP',
      rfpNumber: rfp.rfpNumber?.trim() || '',
      cancelledAt: input.cancelledAt,
      reason: input.comments,
      actionLink: vendorOnly ? proposalsLink() : rfpDetailLink(rfp.id),
    }),
    idempotencyKey: `rfp-cancelled:${rfp.id}`,
  });
  return result.emitted ? 1 : 0;
}
