import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { TenantNotificationService } from '@clm/notification-tenant';
import { createActionTiming } from '../common/action-timing.js';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { PROFILE_DELEGATION, ROLE_CODES } from '../common/constants.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import { buildDelegationContext } from '../delegation/delegation.resolver.js';
import { loadAdminDelegatorBuckets } from '../delegation/delegation.access.js';
import { isGroupQuorumMode } from '../form-actions/form-action-engine/segments/group-resolution.js';
import { RFP_STATUS } from '../rfp/rfp-status.js';
import { RFP_DETAIL_TAB_TYPES } from '../rfp/detail/constants/tab-types.js';
import { RFP_EVALUATION_APPROVAL_SCOPE } from './approval-scope.js';
import {
  createProposalClarificationDocuments,
  parseClarificationDocuments,
  requireClarificationCategoryId,
  stampDocumentCategory,
  assertActiveCategoryIds,
  type ClarificationDocumentInput,
} from '../rfp/clarification-documents.js';
import {
  assertProposalEvalActionAllowed,
  buildProposalEvalAccess,
  type ProposalEvalAccessResult,
} from './proposal-eval-access.js';
import { syncOpenNextEvaluationLevel } from './evaluation-level-sync.js';
import {
  EVALUATION_WARNING_CODE,
  isProposalEvaluationAction,
  PROPOSAL_EVALUATION_ACTION,
  type ProposalEvaluationAction,
} from './proposal-evaluation.actions.js';
import {
  CLARIFICATION_STATUS,
  EVALUATION_APPROVAL_STATUS,
  EVALUATION_BULK_COMMENT,
  EVALUATION_RECOMMENDATION,
  EVALUATION_STEP_UI_STATUS,
  PROPOSAL_STATUS,
  RFP_AWARD_STATUS,
  type EvaluationApprovalStatus,
  type EvaluationRecommendation,
} from './proposal-evaluation.constants.js';
import { revertNeedClarificationProposals } from './proposal-status.helpers.js';
import {
  actionCanAcceptScores,
  actionRequiresProposalId,
  actionRequiresScores,
  parseProposalEvaluationActionBody,
  type EvaluationScoreInput,
  type ProposalEvaluationActionRequest,
} from './dto/parse-body.js';
import { notifyProposalAwardMails } from './proposal-award-mail.js';
import { notifyEvaluationPendingAfterLevelAdvance } from './evaluation-pending-mail.js';
import { notifyEvaluatorClarificationRequested } from './evaluator-clarification-requested-mail.js';
import {
  buildMissingCompleteAllRecommendationMessage,
  COMPLETE_ALL_MUST_DECIDE_STATUSES,
  vendorsMissingCompleteAllDecision,
} from './complete-all-recommendation.js';

type ActorBucket = {
  profileId: string;
  isAdmin: boolean;
  roleIds: string[];
  departmentIds: string[];
  hasDelegateUserRole: boolean;
  adminDelegatorIds?: string[];
  adminDelegatorBuckets?: Array<{
    profileId: string;
    roleIds: string[];
    departmentIds: string[];
  }>;
};

type ApprovalRow = {
  id: string;
  rfpSubmissionId: string | null;
  workflowLevelId: string;
  roleId: string | null;
  userId: string | null;
  delegateUserId: string | null;
  departmentId: string | null;
  approvalStatus: string;
  isReportingManager: boolean;
  isFinalApprover: boolean;
  levelOrder: number;
  esignEnabled: boolean;
  esignInitiatedAt: Date | null;
  esignCompletedAt: Date | null;
  groupApprovalResolution: string | null;
  delegationEnabled: boolean;
};

type ResolvedEvalAccess = {
  approval: ApprovalRow;
  access: ProposalEvalAccessResult;
};

type EvalRow = {
  id: string;
  proposalSubmissionId: string;
  vendorId: string;
  recommendation: EvaluationRecommendation | null;
  status: EvaluationApprovalStatus | null;
  submissionApprovalId: string | null;
};

@Injectable()
export class ProposalEvaluationActionsService {
  constructor(
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  async act(
    rfpId: string,
    rawBody: Record<string, unknown>,
    session: UserSession,
  ) {
    const timing = createActionTiming({
      domain: 'proposal_evaluation',
      action: 'unknown',
      entityId: rfpId,
    });
    let ok = false;
    let errorName: string | undefined;
    try {
      timing.mark('check_user');
      const body = parseProposalEvaluationActionBody(rawBody);
      if (!isProposalEvaluationAction(body.action)) {
        throw new BadRequestException(`Unsupported action: ${body.action}`);
      }
      const action = body.action;
      timing.setMeta({ action, entityId: rfpId });
      const actor = await this.resolveActor(session);

      timing.mark('load_data');
      const rfp = await this.db.rfpSubmissions.findFirst({
        where: { id: rfpId, isActive: true },
        select: {
          id: true,
          rfpStatus: true,
          createdBy: true,
          department: true,
          isEvaluationCriteriaEnabled: true,
          userProfiles_rfpSubmissions_createdByTouserProfiles: {
            select: {
              primaryManagerId: true,
              secondaryManagerId: true,
            },
          },
        },
      });
      if (!rfp) throw new NotFoundException('RFP not found');
      if (rfp.rfpStatus === RFP_STATUS.AWARDED) {
        throw new ConflictException('RFP is already awarded');
      }
      if (rfp.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) {
        throw new ConflictException(
          `RFP must be under_evaluation to act (current: ${rfp.rfpStatus})`,
        );
      }

      timing.mark('check_rules');
      if (actionRequiresProposalId(action) && !body.proposalId) {
        throw new BadRequestException('proposalId is required for this action');
      }

      const criteriaEnabled = rfp.isEvaluationCriteriaEnabled === true;
      if (actionRequiresScores(action, criteriaEnabled)) {
        await this.assertScoresForCriteria(rfp.id, body.scores);
      } else if (
        actionCanAcceptScores(action) &&
        body.scores?.length &&
        !criteriaEnabled
      ) {
        // Criteria disabled: ignore optional scores rather than failing.
        body.scores = undefined;
      }

      if (action === PROPOSAL_EVALUATION_ACTION.REQUEST_CLARIFICATION) {
        if (!body.comments?.trim()) {
          throw new BadRequestException(
            'comments (subject) is required for REQUEST_CLARIFICATION',
          );
        }
        if (!body.questions?.trim()) {
          throw new BadRequestException(
            'questions is required for REQUEST_CLARIFICATION',
          );
        }
        if (!body.closedAt?.trim()) {
          throw new BadRequestException(
            'closedAt is required for REQUEST_CLARIFICATION',
          );
        }
        if (!body.categoryId?.trim()) {
          throw new BadRequestException(
            'categoryId is required for REQUEST_CLARIFICATION',
          );
        }
      }

      const createdByProfile =
        rfp.userProfiles_rfpSubmissions_createdByTouserProfiles;
      const requestorManagers = createdByProfile
        ? {
            primaryManagerId: createdByProfile.primaryManagerId,
            secondaryManagerId: createdByProfile.secondaryManagerId,
          }
        : null;

      timing.mark('save_action');
      const result = await this.db.$transaction(async (tx) => {
        if (
          action === PROPOSAL_EVALUATION_ACTION.COMPLETE_ALL ||
          action === PROPOSAL_EVALUATION_ACTION.SKIP
        ) {
          return this.runBulkAction(tx, {
            rfp,
            actor,
            action,
            body,
            requestorManagers,
          });
        }
        return this.runSingleProposalAction(tx, {
          rfp,
          actor,
          action,
          body,
          requestorManagers,
        });
      });

      if (
        action === PROPOSAL_EVALUATION_ACTION.AWARD &&
        isProposalAwardSuccess(result)
      ) {
        timing.mark('send_award_email');
        await notifyProposalAwardMails(
          { db: this.db, tenantNotifications: this.tenantNotifications },
          {
            rfpId,
            awardedProposalId: result.awardedProposalId,
            reason: body.comments ?? null,
            awardedAt: new Date(),
          },
        );
      } else if (isEvaluationLevelAdvanceSuccess(result)) {
        timing.mark('send_next_level_email');
        await notifyEvaluationPendingAfterLevelAdvance(
          { db: this.db, tenantNotifications: this.tenantNotifications },
          {
            rfpId,
            completedApprovalId: result.completedApprovalId,
          },
        );
      } else if (isClarificationRequestedSuccess(result)) {
        timing.mark('send_clarification_email');
        await notifyEvaluatorClarificationRequested(
          { db: this.db, tenantNotifications: this.tenantNotifications },
          {
            rfpId,
            proposalId: result.proposalId,
            vendorId: result.vendorId,
            clarificationId: result.clarificationId,
            subject: result.clarificationSubject,
            closedAt: result.clarificationClosedAt,
          },
        );
      }

      ok = true;
      return result;
    } catch (e) {
      errorName = e instanceof Error ? e.name : 'Error';
      throw e;
    } finally {
      timing.finish({ ok, error: errorName });
    }
  }

  private async runSingleProposalAction(
    tx: Prisma.TransactionClient,
    input: {
      rfp: { id: string; rfpStatus: string | null; createdBy: string | null };
      actor: ActorBucket;
      action: ProposalEvaluationAction;
      body: ProposalEvaluationActionRequest;
      requestorManagers: {
        primaryManagerId: string | null;
        secondaryManagerId: string | null;
      } | null;
    },
  ) {
    const { rfp, actor, action, body, requestorManagers } = input;
    const proposalId = body.proposalId!;
    const proposal = await tx.proposalSubmissions.findFirst({
      where: {
        id: proposalId,
        rfpSubmissionId: rfp.id,
        isActive: true,
      },
      select: { id: true, vendorId: true, status: true },
    });
    if (!proposal || !proposal.vendorId) {
      throw new NotFoundException('Proposal not found for this RFP');
    }
    if (proposal.status === PROPOSAL_STATUS.WITHDRAWN) {
      throw new ConflictException('Proposal is withdrawn');
    }

    const { approval, access } = await this.resolveEvaluationAccess(tx, {
      rfpId: rfp.id,
      actor,
      requestorManagers,
      proposalStatus: proposal.status,
    });
    assertProposalEvalActionAllowed(action, access);

    if (action === PROPOSAL_EVALUATION_ACTION.AWARD) {
      if (proposal.status !== PROPOSAL_STATUS.UNDER_REVIEW) {
        throw new ConflictException('Proposal must be under review to award');
      }
      return this.runAward(tx, {
        rfp,
        actor,
        proposal: { id: proposal.id, vendorId: proposal.vendorId },
        approval,
        access,
        comments: body.comments ?? null,
      });
    }

    const evalRow = await this.loadEvalRowForProposal(
      tx,
      approval.id,
      proposalId,
    );

    if (action === PROPOSAL_EVALUATION_ACTION.REQUEST_CLARIFICATION) {
      await this.updateEvaluationRow(tx, {
        evalRow,
        rfpId: rfp.id,
        actorId: actor.profileId,
        recommendation: null,
        comments: body.questions ?? null,
        scores: undefined,
        status: EVALUATION_APPROVAL_STATUS.UNDER_REVIEW,
        keepExistingRecommendation: true,
      });
      const categoryId = requireClarificationCategoryId(body.categoryId);
      const clarificationId = await this.writeClarification(tx, {
        rfpId: rfp.id,
        proposalId: proposal.id,
        vendorId: proposal.vendorId,
        actorId: actor.profileId,
        subject: body.comments!.trim(),
        question: body.questions!.trim(),
        closedAt: body.closedAt!,
        categoryId,
        documents: stampDocumentCategory(
          parseClarificationDocuments(body.documents, {
            fileKey: body.fileKey,
            originalFileName: body.originalFileName,
            fileType: body.fileType,
            sizeInBytes: body.sizeInBytes,
            description: body.description,
          }),
          categoryId,
        ),
      });
      const clarNow = new Date();
      await tx.proposalSubmissions.update({
        where: { id: proposal.id },
        data: {
          status: PROPOSAL_STATUS.NEED_CLARIFICATION,
          updatedBy: actor.profileId,
          updatedAt: clarNow,
        },
      });
      // Clarification does not approve the shared level or advance.
      return this.buildSuccessResponse(tx, rfp.id, {
        message: 'Clarification requested.',
        advanced: false,
        proposalId,
        vendorId: proposal.vendorId,
        action,
        clarificationId,
        clarificationSubject: body.comments!.trim(),
        clarificationClosedAt: new Date(body.closedAt!),
      });
    }

    const recommendation: EvaluationRecommendation | null =
      action === PROPOSAL_EVALUATION_ACTION.RECOMMEND
        ? EVALUATION_RECOMMENDATION.RECOMMEND
        : action === PROPOSAL_EVALUATION_ACTION.DO_NOT_RECOMMEND
          ? EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND
          : null;

    await this.updateEvaluationRow(tx, {
      evalRow,
      rfpId: rfp.id,
      actorId: actor.profileId,
      recommendation,
      comments: body.comments ?? null,
      scores: body.scores,
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
      keepExistingRecommendation: false,
    });

    // Per-proposal recommend / do-not-recommend must not approve the shared
    // level or open the next step — only COMPLETE_ALL / SKIP advance + notify.
    return this.buildSuccessResponse(tx, rfp.id, {
      message: 'Workflow action completed successfully.',
      advanced: false,
      proposalId,
      action,
    });
  }

  private async runBulkAction(
    tx: Prisma.TransactionClient,
    input: {
      rfp: { id: string; rfpStatus: string | null; createdBy: string | null };
      actor: ActorBucket;
      action: ProposalEvaluationAction;
      body: ProposalEvaluationActionRequest;
      requestorManagers: {
        primaryManagerId: string | null;
        secondaryManagerId: string | null;
      } | null;
    },
  ) {
    const { rfp, actor, action, body, requestorManagers } = input;
    const { approval, access } = await this.resolveEvaluationAccess(tx, {
      rfpId: rfp.id,
      actor,
      requestorManagers,
    });
    assertProposalEvalActionAllowed(action, access);

    if (action === PROPOSAL_EVALUATION_ACTION.COMPLETE_ALL) {
      await this.assertCompleteAllRecommendations(tx, approval.id);
    }

    const targetStatus =
      action === PROPOSAL_EVALUATION_ACTION.SKIP
        ? EVALUATION_APPROVAL_STATUS.SKIPPED
        : EVALUATION_APPROVAL_STATUS.COMPLETED;

    const rows = await tx.proposalEvaluationApproval.findMany({
      where: {
        submissionApprovalId: approval.id,
        isActive: true,
        status: {
          notIn: [
            EVALUATION_APPROVAL_STATUS.WITHDRAWN,
            EVALUATION_APPROVAL_STATUS.SELECTED,
            EVALUATION_APPROVAL_STATUS.REJECTED,
          ],
        },
      },
    });

    const now = new Date();
    const bulkComment =
      body.comments ??
      (action === PROPOSAL_EVALUATION_ACTION.SKIP
        ? EVALUATION_BULK_COMMENT.SKIP
        : null);

    for (const row of rows) {
      // Keep existing recommendation; only bump status (+ comments if provided).
      await tx.proposalEvaluationApproval.update({
        where: { id: row.id },
        data: {
          status: targetStatus,
          evaluatorID: actor.profileId,
          comments: bulkComment ?? row.comments,
          completedAt: now,
          updatedBy: actor.profileId,
          updatedAt: now,
        },
      });
    }

    const bulkProposalIds = [
      ...new Set(rows.map((r) => r.proposalSubmissionId)),
    ];
    await revertNeedClarificationProposals(
      tx,
      bulkProposalIds,
      actor.profileId,
      now,
    );

    const stamp = access.actionStamp ?? {
      userId: actor.profileId,
      delegateUserId: null,
    };
    await tx.submissionApprovals.update({
      where: { id: approval.id },
      data: {
        userId: stamp.userId,
        delegateUserId: stamp.delegateUserId,
        comments: bulkComment,
        updatedBy: actor.profileId,
        updatedAt: now,
      },
    });

    const sync = await syncOpenNextEvaluationLevel(tx, {
      rfpSubmissionId: rfp.id,
      submissionApprovalId: approval.id,
      completedLevelOrder: approval.levelOrder,
      actorId: actor.profileId,
    });

    return this.buildSuccessResponse(tx, rfp.id, {
      message: 'Workflow action completed successfully.',
      advanced: sync.advanced,
      ...(sync.advanced ? { completedApprovalId: approval.id } : {}),
      action,
    });
  }

  private async runAward(
    tx: Prisma.TransactionClient,
    input: {
      rfp: { id: string; createdBy: string | null };
      actor: ActorBucket;
      proposal: { id: string; vendorId: string };
      approval: ApprovalRow;
      access: ProposalEvalAccessResult;
      comments: string | null;
    },
  ) {
    const { rfp, actor, proposal, approval, access, comments } = input;
    if (!approval.isFinalApprover) {
      return {
        success: false,
        code: EVALUATION_WARNING_CODE.ACTION_NOT_ALLOWED,
        message: 'AWARD action is not allowed for the current workflow step.',
        rfpStatus: RFP_STATUS.UNDER_EVALUATION,
      };
    }

    const existingAward = await tx.rfpAwards.findFirst({
      where: { rfpSubmissionId: rfp.id },
      select: { id: true },
    });
    if (existingAward) {
      throw new ConflictException('RFP already has an award');
    }

    const now = new Date();
    const stamp = access.actionStamp ?? {
      userId: actor.profileId,
      delegateUserId: null,
    };

    // Mark winner / losers on evaluation rows for this final level (and proposal status).
    await tx.proposalEvaluationApproval.updateMany({
      where: {
        submissionApprovalId: approval.id,
        proposalSubmissionId: proposal.id,
        isActive: true,
      },
      data: {
        status: EVALUATION_APPROVAL_STATUS.SELECTED,
        evaluatorID: actor.profileId,
        comments,
        completedAt: now,
        updatedBy: actor.profileId,
        updatedAt: now,
      },
    });
    await tx.proposalEvaluationApproval.updateMany({
      where: {
        submissionApprovalId: approval.id,
        proposalSubmissionId: { not: proposal.id },
        isActive: true,
        status: { not: EVALUATION_APPROVAL_STATUS.WITHDRAWN },
      },
      data: {
        status: EVALUATION_APPROVAL_STATUS.REJECTED,
        evaluatorID: actor.profileId,
        completedAt: now,
        updatedBy: actor.profileId,
        updatedAt: now,
      },
    });

    await tx.submissionApprovals.update({
      where: { id: approval.id },
      data: {
        approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
        userId: stamp.userId,
        delegateUserId: stamp.delegateUserId,
        actionAt: now,
        comments,
        updatedBy: actor.profileId,
        updatedAt: now,
      },
    });

    await tx.rfpAwards.create({
      data: {
        rfpSubmissionId: rfp.id,
        proposalSubmissionId: proposal.id,
        awardedBy: actor.profileId,
        status: RFP_AWARD_STATUS.AWARDED,
        awardedDate: now,
        justification: comments,
      },
    });

    await tx.proposalSubmissions.update({
      where: { id: proposal.id },
      data: {
        status: PROPOSAL_STATUS.SELECTED,
        updatedBy: actor.profileId,
        updatedAt: now,
      },
    });

    const others = await tx.proposalSubmissions.findMany({
      where: {
        rfpSubmissionId: rfp.id,
        isActive: true,
        id: { not: proposal.id },
        status: PROPOSAL_STATUS.UNDER_REVIEW,
      },
      select: { id: true },
    });
    if (others.length) {
      await tx.proposalSubmissions.updateMany({
        where: { id: { in: others.map((o) => o.id) } },
        data: {
          status: PROPOSAL_STATUS.REJECTED,
          updatedBy: actor.profileId,
          updatedAt: now,
        },
      });
    }

    await tx.rfpSubmissions.update({
      where: { id: rfp.id },
      data: {
        rfpStatus: RFP_STATUS.AWARDED,
        updatedBy: actor.profileId,
        updatedAt: now,
      },
    });

    return {
      success: true,
      message: 'Workflow action completed successfully.',
      rfpStatus: RFP_STATUS.AWARDED,
      currentStep: {
        stepId: approval.id,
        stepName: 'Final Approver',
        status: EVALUATION_STEP_UI_STATUS.COMPLETED,
      },
      awardedProposalId: proposal.id,
    };
  }

  private async updateEvaluationRow(
    tx: Prisma.TransactionClient,
    input: {
      evalRow: EvalRow;
      rfpId: string;
      actorId: string;
      recommendation: EvaluationRecommendation | null;
      comments: string | null;
      scores?: EvaluationScoreInput[];
      status: EvaluationApprovalStatus;
      keepExistingRecommendation: boolean;
    },
  ) {
    const now = new Date();
    const recommendation = input.keepExistingRecommendation
      ? input.evalRow.recommendation
      : input.recommendation;

    await tx.proposalEvaluationApproval.update({
      where: { id: input.evalRow.id },
      data: {
        evaluatorID: input.actorId,
        recommendation,
        comments: input.comments,
        status: input.status,
        submittedAt: now,
        evaluationDate: now,
        completedAt:
          input.status === EVALUATION_APPROVAL_STATUS.COMPLETED ||
          input.status === EVALUATION_APPROVAL_STATUS.SKIPPED
            ? now
            : undefined,
        updatedBy: input.actorId,
        updatedAt: now,
      },
    });

    if (input.scores?.length) {
      const criteriaIds = input.scores.map((s) => s.criteriaId);
      const criteria = await tx.rfpEvaluationCriteria.findMany({
        where: {
          id: { in: criteriaIds },
          rfpSubmissionId: input.rfpId,
          isActive: true,
        },
        select: { id: true, weight: true, maximumScore: true },
      });
      const byId = new Map(criteria.map((c) => [c.id, c]));
      const missing = criteriaIds.filter((id) => !byId.has(id));
      if (missing.length) {
        throw new BadRequestException(
          `Invalid criteriaId for this RFP: ${missing.join(', ')}`,
        );
      }

      await tx.proposalEvaluationScores.deleteMany({
        where: { proposalEvaluationApprovalId: input.evalRow.id },
      });
      await tx.proposalEvaluationScores.createMany({
        data: input.scores.map((s) => {
          const c = byId.get(s.criteriaId)!;
          return {
            proposalEvaluationApprovalId: input.evalRow.id,
            evaluationCriteriaId: s.criteriaId,
            score: s.score,
            weight: c.weight,
            maximumScore: c.maximumScore,
            createdBy: input.actorId,
            updatedBy: input.actorId,
            updatedAt: now,
          };
        }),
      });
    }
  }

  private async writeClarification(
    tx: Prisma.TransactionClient,
    input: {
      rfpId: string;
      proposalId: string;
      vendorId: string;
      actorId: string;
      subject: string;
      question: string;
      closedAt: string;
      categoryId: string;
      documents: ClarificationDocumentInput[];
    },
  ): Promise<string> {
    const end = new Date(input.closedAt);
    if (Number.isNaN(end.getTime())) {
      throw new BadRequestException('Invalid closedAt');
    }

    await assertActiveCategoryIds(tx, [input.categoryId]);

    const row = await tx.proposalClarifications.create({
      data: {
        proposalSubmissionId: input.proposalId,
        requestedBy: input.actorId,
        subject: input.subject,
        question: input.question,
        categoryId: input.categoryId,
        closedAt: end,
        status: CLARIFICATION_STATUS.OPEN,
        createdBy: input.actorId,
        updatedBy: input.actorId,
      },
    });

    await createProposalClarificationDocuments(tx, {
      clarificationId: row.id,
      actorId: input.actorId,
      direction: 'evaluator_to_vendor',
      documents: input.documents,
    });

    // ponytail: keep invitation deadline in sync for existing clarification warnings.
    await tx.rfpVendorInvitations.updateMany({
      where: {
        rfpSubmissionId: input.rfpId,
        vendorId: input.vendorId,
        isActive: true,
      },
      data: {
        clarificationEndDate: end,
        updatedBy: input.actorId,
        updatedAt: new Date(),
      },
    });

    return row.id;
  }

  /**
   * When criteria are enabled: require a score for every active RFP criterion.
   * SKIP / COMPLETE_ALL never call this.
   */
  private async assertScoresForCriteria(
    rfpId: string,
    scores: EvaluationScoreInput[] | undefined,
  ) {
    const criteria = await this.db.rfpEvaluationCriteria.findMany({
      where: { rfpSubmissionId: rfpId, isActive: true },
      select: { id: true, maximumScore: true },
    });
    if (!criteria.length) {
      throw new BadRequestException(
        'Evaluation criteria are enabled but none are configured for this RFP',
      );
    }
    if (!scores?.length) {
      throw new BadRequestException(
        'scores are required when evaluation criteria are enabled',
      );
    }
    for (const row of scores) {
      if (!row.criteriaId || !Number.isFinite(row.score)) {
        throw new BadRequestException(
          'Each score requires criteriaId (uuid) and numeric score',
        );
      }
    }

    const byId = new Map(criteria.map((c) => [c.id, c]));
    const seen = new Set<string>();
    for (const row of scores) {
      const c = byId.get(row.criteriaId);
      if (!c) {
        throw new BadRequestException(
          `Invalid criteriaId for this RFP: ${row.criteriaId}`,
        );
      }
      if (seen.has(row.criteriaId)) {
        throw new BadRequestException(
          `Duplicate score for criteriaId: ${row.criteriaId}`,
        );
      }
      seen.add(row.criteriaId);
      if (c.maximumScore != null && row.score > Number(c.maximumScore)) {
        throw new BadRequestException(
          `Score for criteria ${row.criteriaId} exceeds maximumScore ${c.maximumScore}`,
        );
      }
      if (row.score < 0) {
        throw new BadRequestException('Score must be >= 0');
      }
    }

    const missing = criteria.map((c) => c.id).filter((id) => !seen.has(id));
    if (missing.length) {
      throw new BadRequestException(
        `Missing scores for criteria: ${missing.join(', ')}`,
      );
    }
  }

  private async resolveEvaluationAccess(
    tx: Prisma.TransactionClient,
    input: {
      rfpId: string;
      actor: ActorBucket;
      requestorManagers: {
        primaryManagerId: string | null;
        secondaryManagerId: string | null;
      } | null;
      proposalStatus?: string | null;
    },
  ): Promise<ResolvedEvalAccess> {
    const rows = await tx.submissionApprovals.findMany({
      where: {
        rfpSubmissionId: input.rfpId,
        ...RFP_EVALUATION_APPROVAL_SCOPE,
        isActive: true,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      },
      orderBy: { levelOrder: 'asc' },
      select: {
        id: true,
        rfpSubmissionId: true,
        workflowLevelId: true,
        roleId: true,
        userId: true,
        delegateUserId: true,
        departmentId: true,
        approvalStatus: true,
        isReportingManager: true,
        isFinalApprover: true,
        levelOrder: true,
        esignEnabled: true,
        esignInitiatedAt: true,
        esignCompletedAt: true,
        groupApprovalResolution: true,
        workflowLevels: {
          select: { delegationApproval: true },
        },
      },
    });
    const approval = rows[0];
    if (!approval) {
      throw new ConflictException(
        'No pending evaluation workflow level found for this RFP',
      );
    }
    if (isGroupQuorumMode(approval.groupApprovalResolution)) {
      throw new BadRequestException(
        'Group quorum (everyone/majority) is not supported for proposal evaluation; only anyone is allowed',
      );
    }

    const delegationEnabled =
      approval.workflowLevels?.delegationApproval === true;
    const delegationCtx = delegationEnabled
      ? await buildDelegationContext(tx, {
          approval: {
            id: approval.id,
            submissionId: input.rfpId,
            workflowLevelId: approval.workflowLevelId,
            roleId: approval.roleId,
            departmentId: approval.departmentId,
            userId: approval.userId,
            delegateUserId: approval.delegateUserId,
            approvalStatus: approval.approvalStatus,
            isReportingManager: approval.isReportingManager,
            groupApprovalResolution: approval.groupApprovalResolution,
          },
          delegationEnabled: true,
          requestorManagers: input.requestorManagers,
        })
      : null;

    const access = buildProposalEvalAccess({
      tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
      rfpStatus: RFP_STATUS.UNDER_EVALUATION,
      pending: {
        id: approval.id,
        roleId: approval.roleId,
        userId: approval.userId,
        delegateUserId: approval.delegateUserId,
        departmentId: approval.departmentId,
        approvalStatus: approval.approvalStatus,
        isReportingManager: approval.isReportingManager,
        isFinalApprover: approval.isFinalApprover,
        submissionId: input.rfpId,
        workflowLevelId: approval.workflowLevelId,
        groupApprovalResolution: approval.groupApprovalResolution,
      },
      actor: input.actor,
      requestorManagers: input.requestorManagers,
      delegationEnabled,
      delegationCtx,
      adminDelegatorBuckets: input.actor.adminDelegatorBuckets,
      proposalStatus: input.proposalStatus,
      hasUnderReviewProposal:
        input.proposalStatus === PROPOSAL_STATUS.UNDER_REVIEW ||
        input.proposalStatus == null,
    });

    if (
      access.delegationAccess?.isDelegateActing &&
      !input.actor.hasDelegateUserRole
    ) {
      throw new ForbiddenException('Invalid permission');
    }

    return {
      approval: {
        ...approval,
        delegationEnabled,
      } as ApprovalRow,
      access,
    };
  }

  private async assertCompleteAllRecommendations(
    tx: Prisma.TransactionClient,
    submissionApprovalId: string,
  ): Promise<void> {
    const rows = await tx.proposalEvaluationApproval.findMany({
      where: {
        submissionApprovalId,
        isActive: true,
        status: { in: [...COMPLETE_ALL_MUST_DECIDE_STATUSES] },
      },
      select: {
        status: true,
        recommendation: true,
        organisations: { select: { organisationName: true } },
      },
    });

    const missing = vendorsMissingCompleteAllDecision(
      rows.map((row) => ({
        status: row.status,
        recommendation: row.recommendation,
        vendorName: row.organisations?.organisationName ?? null,
      })),
    );
    if (missing.length === 0) return;

    throw new ConflictException(
      buildMissingCompleteAllRecommendationMessage(missing),
    );
  }

  private async loadEvalRowForProposal(
    tx: Prisma.TransactionClient,
    submissionApprovalId: string,
    proposalId: string,
  ): Promise<EvalRow> {
    const row = await tx.proposalEvaluationApproval.findFirst({
      where: {
        submissionApprovalId,
        proposalSubmissionId: proposalId,
        isActive: true,
      },
    });
    if (!row) {
      throw new NotFoundException(
        'Evaluation record not found for this proposal at the current level',
      );
    }
    if (row.status === EVALUATION_APPROVAL_STATUS.WITHDRAWN) {
      throw new ConflictException('Proposal evaluation is withdrawn');
    }
    if (row.status === EVALUATION_APPROVAL_STATUS.UPCOMING) {
      throw new ConflictException(
        'This evaluation level is not open for the proposal yet',
      );
    }
    return row as EvalRow;
  }

  private async buildSuccessResponse(
    tx: Prisma.TransactionClient,
    rfpId: string,
    extra: Record<string, unknown>,
  ) {
    const rfp = await tx.rfpSubmissions.findFirst({
      where: { id: rfpId },
      select: { rfpStatus: true },
    });
    const pending = await tx.submissionApprovals.findFirst({
      where: {
        rfpSubmissionId: rfpId,
        ...RFP_EVALUATION_APPROVAL_SCOPE,
        isActive: true,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      },
      orderBy: { levelOrder: 'asc' },
    });
    return {
      success: true,
      message: extra.message ?? 'Workflow action completed successfully.',
      rfpStatus: rfp?.rfpStatus ?? RFP_STATUS.UNDER_EVALUATION,
      currentStep: pending
        ? {
            stepId: pending.id,
            stepName: `Proposal Approver ${pending.levelOrder}`,
            status: EVALUATION_STEP_UI_STATUS.IN_PROGRESS,
          }
        : null,
      ...extra,
    };
  }

  private async resolveActor(session: UserSession): Promise<ActorBucket> {
    const profileId = await resolveActorProfileId(this.db, session);
    const mappings = await this.db.userMapping.findMany({
      where: { userId: profileId, isActive: true },
      select: {
        roleId: true,
        departmentId: true,
        role: { select: { code: true } },
      },
    });
    const { isAdmin: permAdmin } =
      await this.actorPermissions.resolveForProfile(profileId);
    const isAdmin =
      permAdmin || mappings.some((m) => m.role.code === ROLE_CODES.ADMIN);
    const hasDelegateUserRole = mappings.some(
      (m) => m.role.code === PROFILE_DELEGATION.roleCode,
    );
    const adminDelegatorBuckets = hasDelegateUserRole
      ? await loadAdminDelegatorBuckets(this.db, profileId)
      : [];
    return {
      profileId,
      isAdmin,
      roleIds: [...new Set(mappings.map((m) => m.roleId))],
      departmentIds: [...new Set(mappings.map((m) => m.departmentId))],
      hasDelegateUserRole,
      adminDelegatorIds: adminDelegatorBuckets.map((b) => b.profileId),
      adminDelegatorBuckets,
    };
  }
}

function isProposalAwardSuccess(
  value: unknown,
): value is { success: true; awardedProposalId: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { success?: boolean }).success === true &&
    typeof (value as { awardedProposalId?: unknown }).awardedProposalId ===
      'string'
  );
}

function isClarificationRequestedSuccess(
  value: unknown,
): value is {
  proposalId: string;
  vendorId: string;
  clarificationId: string;
  clarificationSubject: string;
  clarificationClosedAt: Date;
} {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { proposalId?: unknown }).proposalId === 'string' &&
    typeof (value as { vendorId?: unknown }).vendorId === 'string' &&
    typeof (value as { clarificationId?: unknown }).clarificationId ===
      'string' &&
    typeof (value as { clarificationSubject?: unknown }).clarificationSubject ===
      'string' &&
    (value as { clarificationClosedAt?: unknown }).clarificationClosedAt instanceof
      Date
  );
}

function isEvaluationLevelAdvanceSuccess(
  value: unknown,
): value is { advanced: true; completedApprovalId: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { advanced?: boolean }).advanced === true &&
    typeof (value as { completedApprovalId?: unknown }).completedApprovalId ===
      'string'
  );
}

