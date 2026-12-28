/// <reference types="node" />
import process from 'node:process';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import {
  BlockStatus,
  DocusealCallbackEventKind,
  EsignNestService,
  type ApprovalLevelState,
  type DocusealCallbackEvent,
  type FinalCountersignatureState,
} from '@clm/esign';
import {
  FORM_SUBMISSION_STATUS,
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
  resolveFormStatusAfterFinalApproval,
} from '@clm/workflow';
import {
  isCounterpartySignTypeOffline,
  isCounterpartySignTypeOnline,
} from '../common/counterparty-sign.constants.js';
import { promoteSubmissionToContractRepository } from '../contract-management/promote-submission-to-contract-repository.js';
import {
  completeApprovedLevel,
  openNextUpcomingLevel,
} from '../form-actions/form-action-engine/segments/advance.level.js';
import {
  countApprovedSubsetVotes,
  countEligibleApprovers,
  majorityThreshold,
} from '../form-actions/form-action-engine/segments/group-resolution.js';
import type { PendingApprovalSnapshot } from '../form-actions/form-action-engine/validators/common.validation.js';
import { WorkflowNotificationService } from '../workflow-notifications/workflow-notification.service.js';
import { ScheduledJobsService } from '../scheduled-jobs/scheduled-jobs.service.js';

/** API origin for callbacks / magic-link bases (no trailing `/api`). */
export function resolveClmApiOrigin(): string {
  const raw = (
    process.env.CLM_API_BASE_URL ??
    process.env.API_PUBLIC_URL ??
    'http://localhost:3000'
  )
    .trim()
    .replace(/\/$/, '');
  return raw.replace(/\/api$/i, '');
}

/** Resolve workflow callback target for DocuSeal initiate (SPA may omit body fields). */
export function resolveEsignInitiateCallbacks(body: {
  callbackUrl?: string;
  callbackSecret?: string;
}): { callbackUrl: string; callbackSecret: string } {
  const apiOrigin = resolveClmApiOrigin();
  const defaultPath = '/api/esign/callback';

  const fromEnvOrBody = (
    body.callbackUrl ?? process.env.ESIGN_CALLBACK_URL ?? ''
  ).trim();

  let callbackUrl: string;
  if (!fromEnvOrBody) {
    callbackUrl = `${apiOrigin}${defaultPath}`;
  } else if (/^https?:\/\//i.test(fromEnvOrBody)) {
    callbackUrl = fromEnvOrBody;
  } else {
    const path = fromEnvOrBody.startsWith('/')
      ? fromEnvOrBody
      : `/${fromEnvOrBody}`;
    const normalized = path.startsWith('/api/')
      ? path
      : `/api${path.startsWith('/') ? path : `/${path}`}`;
    callbackUrl = `${apiOrigin}${normalized}`;
  }

  const callbackSecret = (
    body.callbackSecret ??
    process.env.ESIGN_CALLBACK_SECRET ??
    process.env.BETTER_AUTH_SECRET ??
    ''
  ).trim();

  if (!callbackUrl || !callbackSecret) {
    throw new BadRequestException(
      'callbackUrl and callbackSecret are required on the request body, or set ESIGN_CALLBACK_SECRET (or BETTER_AUTH_SECRET) on the API',
    );
  }

  return { callbackUrl, callbackSecret };
}

function parseApprovalLevels(
  raw: unknown,
): Record<string, ApprovalLevelState> {
  if (!raw || typeof raw !== 'object') return {};
  return raw as Record<string, ApprovalLevelState>;
}

function parseFinal(raw: unknown): FinalCountersignatureState | null {
  if (!raw || typeof raw !== 'object') return null;
  return raw as FinalCountersignatureState;
}

/** No tracked levels (approve-only) → true. */
function allApprovalLevelsComplete(
  levels: Record<string, ApprovalLevelState>,
): boolean {
  const entries = Object.values(levels);
  if (entries.length === 0) return true;
  return entries.every((l) => l.status === BlockStatus.Completed);
}

@Injectable()
export class EsignCallbackWorkflowService {
  private readonly logger = new Logger(EsignCallbackWorkflowService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly docuseal: EsignNestService,
    private readonly workflowNotifications: WorkflowNotificationService,
    private readonly scheduledJobActionSync: ScheduledJobsService,
  ) {}

  async handle(payload: DocusealCallbackEvent): Promise<void> {
    switch (payload.event) {
      case DocusealCallbackEventKind.LEVEL_COMPLETED:
        await this.handleLevelCompleted(payload);
        break;
      case DocusealCallbackEventKind.RUN_COMPLETED:
        await this.handleRunCompleted(payload);
        break;
      default:
        break;
    }
  }

  private async handleLevelCompleted(
    payload: DocusealCallbackEvent,
  ): Promise<void> {
    if (payload.block !== 'level' || !payload.levelKey) return;

    const submissionId = payload.workflowRunId;
    const levelKey = payload.levelKey;

    // Everyone/majority + e-sign: levelKey is submissionApprovalsSubset.id
    const subset = await this.prisma.submissionApprovalsSubset.findFirst({
      where: { id: levelKey, isActive: true },
      select: {
        id: true,
        submissionId: true,
        workflowLevelId: true,
        userId: true,
      },
    });
    if (subset) {
      await this.handleSubsetVoterCompleted(subset, payload.role);
      return;
    }

    const approval = await this.prisma.submissionApprovals.findFirst({
      where: {
        submissionId,
        workflowLevelId: levelKey,
        isActive: true,
      },
      select: {
        id: true,
        isFinalApprover: true,
        approvalStatus: true,
        userId: true,
      },
    });
    if (!approval) return;
    // Sync may already have set approved before this callback; still advance form.
    // Ignore pending/other (reset, retrigger, decline recovery).
    if (
      approval.approvalStatus !== SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED &&
      approval.approvalStatus !== SUBMISSION_APPROVAL_STATUS.APPROVED
    ) {
      this.logger.warn(
        `Ignoring late e-sign callback for level ${levelKey} (status=${approval.approvalStatus})`,
      );
      return;
    }

    // Belt-and-suspenders: callback already resolved the row — mark approved here
    // even if webhook sync missed (enrichment errors / where mismatch).
    await this.markEsignLevelApproved(approval.id, payload.role);

    // Mid-workflow e-sign: resume approval queue (form pending + open next level).
    if (!approval.isFinalApprover) {
      const form = await this.prisma.formSubmission.findUnique({
        where: { id: submissionId },
        select: { status: true },
      });
      if (form?.status === FORM_SUBMISSION_STATUS.ESIGN_INITIATED) {
        await this.setFormStatus(submissionId, FORM_SUBMISSION_STATUS.PENDING);
        await openNextUpcomingLevel(this.prisma, submissionId, null);
        this.scheduledJobActionSync.afterLevelAdvanced(submissionId, approval.id);
      } else if (form?.status !== FORM_SUBMISSION_STATUS.PENDING) {
        return;
      }
      await this.workflowNotifications.notifyAfterEsignLevelAdvancedToNext({
        formId: submissionId,
        actedApprovalId: approval.id,
        actorId: approval.userId,
      });
      return;
    }

    await this.tryInitiateOnlineFinalCountersignature(submissionId, levelKey);
  }

  /**
   * Per-voter group e-sign completed: approve subset, then close parent only at quorum.
   */
  private async handleSubsetVoterCompleted(
    subset: {
      id: string;
      submissionId: string;
      workflowLevelId: string;
      userId: string | null;
    },
    role: string | undefined,
  ): Promise<void> {
    const live = await this.prisma.submissionApprovalsSubset.findFirst({
      where: { id: subset.id, isActive: true },
      select: { approvalStatus: true },
    });
    // Sync may already have set approved before this callback; still run quorum/form path.
    // Ignore pending/other (reset, retrigger, decline recovery).
    if (
      live?.approvalStatus !== SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED &&
      live?.approvalStatus !== SUBMISSION_APPROVAL_STATUS.APPROVED
    ) {
      this.logger.warn(
        `Ignoring late e-sign callback for subset ${subset.id} (status=${live?.approvalStatus ?? 'missing'})`,
      );
      return;
    }

    const now = new Date();
    await this.prisma.submissionApprovalsSubset.update({
      where: { id: subset.id },
      data: {
        approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
        actionAt: now,
        envelopeStatus: 'completed',
        updatedAt: now,
        ...(role === 'witness'
          ? { witnessSignCompletedAt: now }
          : { esignCompletedAt: now }),
      },
    });
    this.logger.log(
      `submissionApprovalsSubset ${subset.id} → approved (esign voter complete${role ? `, role=${role}` : ''})`,
    );

    const parent = await this.prisma.submissionApprovals.findFirst({
      where: {
        submissionId: subset.submissionId,
        workflowLevelId: subset.workflowLevelId,
        isActive: true,
      },
    });
    if (!parent) return;
    const parentSubmissionId = parent.submissionId ?? subset.submissionId;
    if (!parentSubmissionId) return;

    if (parent.approvalStatus === SUBMISSION_APPROVAL_STATUS.APPROVED) {
      return;
    }

    const groupMode = parent.groupApprovalResolution;
    const eligible = await countEligibleApprovers(this.prisma, {
      roleId: parent.roleId,
      departmentId: parent.departmentId,
    });
    let required = 1;
    if (groupMode === GROUP_APPROVAL_RESOLUTION.EVERYONE) {
      required = eligible;
    } else if (groupMode === GROUP_APPROVAL_RESOLUTION.MAJORITY) {
      required = majorityThreshold(eligible);
    }

    const approvedVotes = await countApprovedSubsetVotes(this.prisma, {
      submissionId: subset.submissionId,
      workflowLevelId: subset.workflowLevelId,
    });
    if (approvedVotes < required) {
      this.logger.debug(
        `subset quorum not met (${approvedVotes}/${required}) for level ${subset.workflowLevelId}`,
      );
      return;
    }

    if (parent.esignEnabled) {
      await this.docuseal.rollupGroupSubsetLevelAtQuorum({
        workflowRunId: parentSubmissionId,
        subsetId: subset.id,
        workflowLevelId: subset.workflowLevelId,
      });
    }

    const approval: PendingApprovalSnapshot = {
      id: parent.id,
      submissionId: parentSubmissionId,
      workflowLevelId: parent.workflowLevelId,
      roleId: parent.roleId,
      userId: parent.userId,
      delegateUserId: parent.delegateUserId,
      departmentId: parent.departmentId,
      approvalStatus: parent.approvalStatus,
      isReportingManager: parent.isReportingManager,
      esignEnabled: parent.esignEnabled,
      esignInitiatedAt: parent.esignInitiatedAt,
      esignCompletedAt: parent.esignCompletedAt,
      comments: parent.comments,
      approveCommentsRequired: parent.approveCommentsRequired,
      approveQuestionairePopup: parent.approveQuestionairePopup,
      approveQuestionnaireFormTemplateId:
        parent.approveQuestionnaireFormTemplateId,
      rejectCommentsRequired: parent.rejectCommentsRequired,
      rejectQuestionnairePopup: parent.rejectQuestionnairePopup,
      rejectQuestionnaireFormTemplateId:
        parent.rejectQuestionnaireFormTemplateId,
      referbackCommentsRequired: parent.referbackCommentsRequired,
      groupApprovalResolution: parent.groupApprovalResolution,
      isFinalApprover: parent.isFinalApprover,
      witnessEsignEnabled: parent.witnessEsignEnabled,
      witnessName: parent.witnessName,
      witnessEmail: parent.witnessEmail,
      levelOrder: parent.levelOrder,
    };

    await completeApprovedLevel(this.prisma, {
      formId: subset.submissionId,
      approval,
      actorId: subset.userId ?? parent.updatedBy ?? parent.id,
      comments: parent.comments,
      witnessName: parent.witnessName,
      witnessEmail: parent.witnessEmail,
      signaturesAlreadyDone: true,
    });

    if (!parent.isFinalApprover) {
      this.scheduledJobActionSync.afterLevelAdvanced(
        subset.submissionId,
        parent.id,
      );
      await this.workflowNotifications.notifyAfterEsignLevelAdvancedToNext({
        formId: subset.submissionId,
        actedApprovalId: parent.id,
        actorId: subset.userId ?? parent.userId,
      });
    }

    if (parent.isFinalApprover) {
      await this.tryInitiateOnlineFinalCountersignature(
        subset.submissionId,
        subset.workflowLevelId,
      );
    }
  }

  /**
   * Start online final countersign when form fields require it.
   * Used after final-level e-sign and after approve-only terminalizes.
   */
  async tryInitiateOnlineFinalCountersignature(
    submissionId: string,
    levelKey?: string,
  ): Promise<void> {
    const run = await this.prisma.contractSignatures.findFirst({
      where: { workflowRunId: submissionId, isCurrent: true },
      select: {
        approvalLevels: true,
        finalCountersignature: true,
      },
    });

    // Missing run is OK (approve-only — initiate creates the row). Incomplete levels are not.
    const levels = parseApprovalLevels(run?.approvalLevels);
    if (run && !allApprovalLevelsComplete(levels)) {
      this.logger.debug(
        `skip final CP for ${submissionId}${levelKey ? ` after ${levelKey}` : ''}: approval levels not all complete`,
      );
      return;
    }

    const form = await this.prisma.formSubmission.findUnique({
      where: { id: submissionId },
      select: {
        status: true,
        counterPartySignRequired: true,
        counterpartySignType: true,
        primaryCounterPartyName: true,
        primaryCounterPartyEmail: true,
        secondaryCounterPartyName: true,
        secondaryCounterPartyEmail: true,
      },
    });
    if (!form) return;

    if (
      form.status !== FORM_SUBMISSION_STATUS.ESIGN_INITIATED &&
      form.status !== FORM_SUBMISSION_STATUS.COMPLETED &&
      form.status !== FORM_SUBMISSION_STATUS.EXECUTED &&
      form.status !== FORM_SUBMISSION_STATUS.PENDING
    ) {
      return;
    }

    if (!form.counterPartySignRequired) {
      const terminal = resolveFormStatusAfterFinalApproval({
        counterPartySignRequired: false,
      });
      if (form.status !== terminal) {
        await this.setFormStatus(submissionId, terminal);
      }
      return;
    }

    const signType = (form.counterpartySignType ?? '').trim();
    if (isCounterpartySignTypeOffline(signType)) {
      if (form.status !== FORM_SUBMISSION_STATUS.COMPLETED) {
        await this.setFormStatus(submissionId, FORM_SUBMISSION_STATUS.COMPLETED);
      }
      return;
    }

    if (!isCounterpartySignTypeOnline(signType)) {
      this.logger.warn(
        `Counterparty sign required but counterpartySignType=${signType ?? 'null'} for ${submissionId}`,
      );
      return;
    }

    const final = parseFinal(run?.finalCountersignature);
    if (final?.requested) {
      if (form.status !== FORM_SUBMISSION_STATUS.COMPLETED) {
        await this.setFormStatus(submissionId, FORM_SUBMISSION_STATUS.COMPLETED);
      }
      return;
    }

    // Online final: form must be completed first (never start final from esign-initiated).
    if (form.status === FORM_SUBMISSION_STATUS.EXECUTED) {
      return;
    }
    if (form.status !== FORM_SUBMISSION_STATUS.COMPLETED) {
      await this.setFormStatus(submissionId, FORM_SUBMISSION_STATUS.COMPLETED);
    }

    const primaryName = form.primaryCounterPartyName?.trim() ?? '';
    const primaryEmail = form.primaryCounterPartyEmail?.trim() ?? '';
    const secondaryName = form.secondaryCounterPartyName?.trim() ?? '';
    const secondaryEmail = form.secondaryCounterPartyEmail?.trim() ?? '';
    if (!primaryName || !primaryEmail) {
      this.logger.error(
        `Missing counterparty primary details for ${submissionId}`,
      );
      return;
    }

    const secondary =
      secondaryName && secondaryEmail
        ? { name: secondaryName, email: secondaryEmail }
        : undefined;

    const callbacks = resolveEsignInitiateCallbacks({});
    try {
      await this.docuseal.initiateFinalCountersignature({
        contractSubmissionId: submissionId,
        workflowRunId: submissionId,
        mode: 'automatic',
        primary: { name: primaryName, email: primaryEmail },
        ...(secondary ? { secondary } : {}),
        ...callbacks,
      });
      // Sync no longer flips form to esign-initiated; keep completed while waiting on CP.
      await this.setFormStatus(submissionId, FORM_SUBMISSION_STATUS.COMPLETED);
    } catch (err) {
      this.logger.error(
        `initiateFinalCountersignature failed for ${submissionId}: ${String(err)}`,
      );
    }
  }

  private async handleRunCompleted(
    payload: DocusealCallbackEvent,
  ): Promise<void> {
    const submissionId = payload.workflowRunId;
    const form = await this.prisma.formSubmission.findUnique({
      where: { id: submissionId },
      select: {
        status: true,
        counterPartySignRequired: true,
        counterpartySignStatus: true,
        counterpartySignType: true,
      },
    });
    if (!form) return;

    // Sync may have already flipped to executed before this callback.
    if (form.status === FORM_SUBMISSION_STATUS.EXECUTED) {
      await this.workflowNotifications.notifyExecuted(submissionId);
      const promoted = await promoteSubmissionToContractRepository(this.prisma, {
        submissionId,
      });
      if (promoted?.created) {
        this.scheduledJobActionSync.afterContractPromoted(promoted.id);
      }
      return;
    }

    // Mid-workflow e-sign resume sets form → pending + opens next level before
    // RUN_COMPLETED runs; never terminalize while approval queue is still active.
    if (form.status === FORM_SUBMISSION_STATUS.PENDING) return;

    if (!form.counterPartySignRequired) {
      const terminal = resolveFormStatusAfterFinalApproval({
        counterPartySignRequired: false,
      });
      if (form.status !== terminal) {
        await this.setFormStatus(submissionId, terminal);
      }
      return;
    }

    // Manual/offline CP: stay completed until requestor uploads signed PDF.
    if (isCounterpartySignTypeOffline(form.counterpartySignType ?? '')) {
      this.logger.debug(
        `run.completed for ${submissionId} skipped — offline CP awaits manual upload`,
      );
      return;
    }

    // Digital CP: form may still be completed if sync missed stamping EXECUTED.
    if (form.counterpartySignStatus !== 'completed') {
      const digitalFinalDone = await this.isDigitalFinalCountersignComplete(
        submissionId,
      );
      if (!digitalFinalDone) {
        this.logger.debug(
          `run.completed for ${submissionId} skipped — counterparty sign still ${form.counterpartySignStatus ?? 'null'}`,
        );
        return;
      }
      const now = new Date();
      await this.prisma.formSubmission.update({
        where: { id: submissionId },
        data: {
          counterpartySignStatus: 'completed',
          counterpartySignCompletedAt: now,
          updatedAt: now,
        },
      });
    }

    const remainingApprovals = await this.prisma.submissionApprovals.count({
      where: {
        submissionId,
        isActive: true,
        approvalStatus: {
          in: [
            SUBMISSION_APPROVAL_STATUS.UPCOMING,
            SUBMISSION_APPROVAL_STATUS.PENDING,
          ],
        },
      },
    });
    if (remainingApprovals > 0) {
      this.logger.debug(
        `run.completed for ${submissionId} skipped — ${remainingApprovals} pending/upcoming approval level(s) remain`,
      );
      return;
    }

    const finalApproval = await this.prisma.submissionApprovals.findFirst({
      where: { submissionId, isActive: true, isFinalApprover: true },
      select: { esignEnabled: true, esignCompletedAt: true },
    });
    if (finalApproval?.esignEnabled && !finalApproval.esignCompletedAt) {
      this.logger.debug(
        `run.completed for ${submissionId} skipped — final approver e-sign not complete`,
      );
      return;
    }

    await this.setFormStatus(submissionId, FORM_SUBMISSION_STATUS.EXECUTED);
  }

  /** True when DocuSeal automatic final countersignature block is Completed. */
  private async isDigitalFinalCountersignComplete(
    submissionId: string,
  ): Promise<boolean> {
    const run = await this.prisma.contractSignatures.findFirst({
      where: { workflowRunId: submissionId, isCurrent: true },
      select: { finalCountersignature: true },
    });
    const final = parseFinal(run?.finalCountersignature);
    return (
      !!final?.requested &&
      final.mode === 'automatic' &&
      final.status === BlockStatus.Completed
    );
  }

  private async markEsignLevelApproved(
    approvalId: string,
    role: string | undefined,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.submissionApprovals.update({
      where: { id: approvalId },
      data: {
        approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
        actionAt: now,
        envelopeStatus: 'completed',
        updatedAt: now,
      },
    });
    this.logger.log(
      `submissionApprovals ${approvalId} → approved (esign level complete${role ? `, role=${role}` : ''})`,
    );
  }

  private async setFormStatus(
    submissionId: string,
    status: string,
  ): Promise<void> {
    const prev = await this.prisma.formSubmission.findUnique({
      where: { id: submissionId },
      select: { status: true },
    });

    await this.prisma.formSubmission.update({
      where: { id: submissionId },
      data: { status, updatedAt: new Date() },
    });
    this.logger.log(`formSubmission ${submissionId} status → ${status}`);

    if (
      status === FORM_SUBMISSION_STATUS.COMPLETED &&
      prev?.status !== FORM_SUBMISSION_STATUS.COMPLETED
    ) {
      await this.workflowNotifications.notifyCompleted(submissionId);
    }

    if (status === FORM_SUBMISSION_STATUS.EXECUTED) {
      if (prev?.status !== FORM_SUBMISSION_STATUS.EXECUTED) {
        await this.workflowNotifications.notifyExecuted(submissionId);
      }
      await promoteSubmissionToContractRepository(this.prisma, {
        submissionId,
      }).then((promoted) => {
        if (promoted?.created) {
          this.scheduledJobActionSync.afterContractPromoted(promoted.id);
        }
      });
    }
  }
}
