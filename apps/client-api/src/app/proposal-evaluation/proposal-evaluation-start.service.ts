import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { TenantNotificationService } from '@clm/notification-tenant';
import { WorkflowInstantiationService } from '../workflow-engine/workflow-instantiation.service.js';
import { allocateModuleCode } from '../configurations/configurations.service.js';
import { RFP_STATUS } from '../rfp/rfp-status.js';
import { RFP_EVALUATION_APPROVAL_SCOPE } from './approval-scope.js';
import { notifyEvaluationPendingOnStart } from './evaluation-pending-mail.js';
import {
  EVALUATION_APPROVAL_STATUS,
  PROPOSAL_STATUS,
} from './proposal-evaluation.constants.js';

export type StartEvaluationForRfpResult = {
  rfpSubmissionId: string;
  started: number;
  skipped: number;
  evaluationRows: number;
  skippedReason?: string;
};

@Injectable()
export class ProposalEvaluationStartService {
  private readonly logger = new Logger(ProposalEvaluationStartService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly workflowInstantiation: WorkflowInstantiationService,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  /**
   * After RFP reaches under_evaluation:
   * 1) One shared evaluation workflow on the RFP (isProposalEvaluation=true).
   * 2) Pre-insert proposalEvaluationApproval for every submitted proposal × level
   *    (L1 pending, L2+ upcoming), linked via submissionApprovalId.
   */
  async startForRfp(rfpSubmissionId: string): Promise<StartEvaluationForRfpResult> {
    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpSubmissionId, isActive: true },
      select: {
        id: true,
        rfpStatus: true,
        proposalTemplateId: true,
        department: true,
        createdBy: true,
      },
    });
    if (!rfp) {
      return {
        rfpSubmissionId,
        started: 0,
        skipped: 0,
        evaluationRows: 0,
        skippedReason: 'RFP not found',
      };
    }
    if (rfp.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) {
      return {
        rfpSubmissionId,
        started: 0,
        skipped: 0,
        evaluationRows: 0,
        skippedReason: `RFP status is ${rfp.rfpStatus}, expected under_evaluation`,
      };
    }
    if (!rfp.proposalTemplateId) {
      this.logger.warn(
        `RFP ${rfpSubmissionId}: no proposalTemplateId — skip evaluation start`,
      );
      return {
        rfpSubmissionId,
        started: 0,
        skipped: 0,
        evaluationRows: 0,
        skippedReason: 'proposalTemplateId missing',
      };
    }
    if (!rfp.createdBy) {
      this.logger.warn(
        `RFP ${rfpSubmissionId}: no createdBy — skip evaluation start`,
      );
      return {
        rfpSubmissionId,
        started: 0,
        skipped: 0,
        evaluationRows: 0,
        skippedReason: 'RFP createdBy missing',
      };
    }

    const proposals = await this.db.proposalSubmissions.findMany({
      where: {
        rfpSubmissionId,
        isActive: true,
        status: PROPOSAL_STATUS.SUBMITTED,
      },
      select: {
        id: true,
        vendorId: true,
        createdBy: true,
      },
    });
    if (proposals.length < 1) {
      return {
        rfpSubmissionId,
        started: 0,
        skipped: 0,
        evaluationRows: 0,
        skippedReason: 'no submitted proposals',
      };
    }
    if (proposals.some((p) => !p.vendorId)) {
      return {
        rfpSubmissionId,
        started: 0,
        skipped: 0,
        evaluationRows: 0,
        skippedReason: 'proposal missing vendorId',
      };
    }

    const existing = await this.db.submissionApprovals.count({
      where: {
        rfpSubmissionId,
        ...RFP_EVALUATION_APPROVAL_SCOPE,
        isActive: true,
      },
    });
    if (existing > 0) {
      return {
        rfpSubmissionId,
        started: 0,
        skipped: 1,
        evaluationRows: 0,
        skippedReason: 'evaluation workflow already started',
      };
    }

    const actorId = rfp.createdBy;

    try {
      const evaluationRows = await this.db.$transaction(async (tx) => {
        await this.workflowInstantiation.instantiate(tx, {
          rfpSubmissionId: rfp.id,
          isProposalEvaluation: true,
          formTemplateId: rfp.proposalTemplateId!,
          actorId,
          departmentId: rfp.department,
          payload: {},
        });

        const approvals = await tx.submissionApprovals.findMany({
          where: {
            rfpSubmissionId: rfp.id,
            ...RFP_EVALUATION_APPROVAL_SCOPE,
            isActive: true,
          },
          orderBy: { levelOrder: 'asc' },
          select: {
            id: true,
            levelOrder: true,
            approvalStatus: true,
          },
        });
        if (!approvals.length) {
          throw new Error('Evaluation workflow created zero approval levels');
        }

        let created = 0;
        const now = new Date();
        for (const approval of approvals) {
          const rowStatus =
            approval.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING
              ? EVALUATION_APPROVAL_STATUS.PENDING
              : EVALUATION_APPROVAL_STATUS.UPCOMING;

          for (const proposal of proposals) {
            const evaluationNumber = await allocateModuleCode(tx, 'evaluation');
            await tx.proposalEvaluationApproval.create({
              data: {
                evaluationNumber,
                rfpSubmissionId: rfp.id,
                proposalSubmissionId: proposal.id,
                vendorId: proposal.vendorId!,
                submissionApprovalId: approval.id,
                status: rowStatus,
                createdBy: actorId,
                updatedBy: actorId,
                createdAt: now,
                updatedAt: now,
              },
            });
            created += 1;
          }
        }

        await tx.proposalSubmissions.updateMany({
          where: { id: { in: proposals.map((p) => p.id) } },
          data: {
            status: PROPOSAL_STATUS.UNDER_REVIEW,
            updatedBy: actorId,
            updatedAt: now,
          },
        });

        return created;
      });

      this.logger.log(
        `RFP ${rfpSubmissionId}: evaluation workflow started with ${evaluationRows} evaluation row(s)`,
      );
      await notifyEvaluationPendingOnStart(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        { rfpId: rfpSubmissionId },
      );
      return {
        rfpSubmissionId,
        started: 1,
        skipped: 0,
        evaluationRows,
      };
    } catch (err) {
      this.logger.warn(
        `RFP ${rfpSubmissionId}: evaluation start failed — ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return {
        rfpSubmissionId,
        started: 0,
        skipped: 1,
        evaluationRows: 0,
        skippedReason: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /** Used by cron after close → under_evaluation. */
  async startForRfpInTx(
    tx: Prisma.TransactionClient,
    rfpSubmissionId: string,
  ): Promise<StartEvaluationForRfpResult> {
    void tx;
    return this.startForRfp(rfpSubmissionId);
  }
}

