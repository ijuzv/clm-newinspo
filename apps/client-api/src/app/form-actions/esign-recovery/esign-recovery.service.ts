import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { EsignNestService } from '@clm/esign';
import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from '../../common/actor-permissions.service.js';
import { PROFILE_DELEGATION, ROLE_CODES } from '../../common/constants.js';
import {
  EsignCallbackWorkflowService,
  resolveEsignInitiateCallbacks,
} from '../../esign/esign-callback-workflow.service.js';
import type { ActorBucket } from '../../form-detail/tab-access/tab-access.js';
import {
  isCounterpartyRetriggerEligible,
  parseFinalLite,
} from '../counterparty-retrigger.eligibility.js';
import {
  buildStuckSnapshot,
  computeEsignRecoveryFlags,
  isActorEsignInitiator,
  primaryStuckRow,
} from './stuck-esign.js';
import { restartStuckEsignSlot } from './restart-workflow.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';

export type EsignRecoveryActionResponse = {
  ok: true;
  formId: string;
  message: string;
  formStatus?: string;
};

@Injectable()
export class EsignRecoveryService {
  constructor(
    private readonly db: PrismaService,
    private readonly docuseal: EsignNestService,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly scheduledJobActionSync: ScheduledJobsService,
    private readonly esignCallbackWorkflow: EsignCallbackWorkflowService,
  ) {}

  /**
   * @param parentsWhenKnown — skip re-querying submissionApprovals when the
   *   caller already loaded them (e.g. form-detail getById).
   */
  async loadStuckSnapshot(
    formId: string,
    parentsWhenKnown?: Array<{
      id: string;
      submissionId: string | null;
      workflowLevelId: string;
      levelOrder: number;
      userId: string | null;
      delegateUserId: string | null;
      approvalStatus: string;
      esignInitiatedAt: Date | null;
      esignCompletedAt: Date | null;
    }>,
  ) {
    const [parents, subsets] = await Promise.all([
      parentsWhenKnown
        ? Promise.resolve(parentsWhenKnown)
        : this.db.submissionApprovals.findMany({
            where: { submissionId: formId, isActive: true },
            select: {
              id: true,
              submissionId: true,
              workflowLevelId: true,
              levelOrder: true,
              userId: true,
              delegateUserId: true,
              approvalStatus: true,
              esignInitiatedAt: true,
              esignCompletedAt: true,
            },
          }),
      this.db.submissionApprovalsSubset.findMany({
        where: { submissionId: formId, isActive: true },
        select: {
          id: true,
          submissionId: true,
          workflowLevelId: true,
          userId: true,
          delegateUserId: true,
          updatedBy: true,
          approvalStatus: true,
          esignInitiatedAt: true,
          esignCompletedAt: true,
        },
      }),
    ]);

    const parentLevelOrderByWorkflowLevelId = new Map(
      parents.map((p) => [p.workflowLevelId, p.levelOrder]),
    );

    return buildStuckSnapshot({
      parents,
      subsets,
      parentLevelOrderByWorkflowLevelId,
    });
  }

  async resendEsignature(
    formId: string,
    session: UserSession,
  ): Promise<EsignRecoveryActionResponse> {
    const actor = await this.resolveActorBucket(session);
    const { isAdmin } = await this.actorPermissions.resolveForProfile(
      actor.profileId,
    );
    const effectiveAdmin = isAdmin || actor.isAdmin;

    await this.assertFormExists(formId);

    const snapshot = await this.loadStuckSnapshot(formId);
    const stuck = primaryStuckRow(snapshot);
    if (!stuck) {
      throw new ConflictException('No e-sign in progress for this form');
    }

    if (
      !effectiveAdmin &&
      !isActorEsignInitiator(stuck, actor.profileId)
    ) {
      throw new ForbiddenException(
        'Only admin or the e-sign initiator can resend',
      );
    }

    await this.docuseal.resendCurrentSignerMagicLink(formId);

    return {
      ok: true,
      formId,
      message: 'Signing link resent',
    };
  }

  async restartWorkflow(
    formId: string,
    session: UserSession,
  ): Promise<EsignRecoveryActionResponse> {
    const actor = await this.resolveActorBucket(session);
    const { isAdmin } = await this.actorPermissions.resolveForProfile(
      actor.profileId,
    );
    const effectiveAdmin = isAdmin || actor.isAdmin;

    if (!effectiveAdmin) {
      throw new ForbiddenException('Only admin can restart workflow');
    }

    await this.assertFormExists(formId);

    const snapshot = await this.loadStuckSnapshot(formId);
    const stuck = primaryStuckRow(snapshot);
    if (!stuck) {
      throw new ConflictException(
        'No approval level in esign-initiated status to restart',
      );
    }

    const result = await this.db.$transaction((tx) =>
      restartStuckEsignSlot(tx, {
        formId,
        stuckRow: stuck,
        actorId: actor.profileId,
      }),
    );

    this.scheduledJobActionSync.afterEsignRestartPending(formId);

    if (result.formStatus === FORM_SUBMISSION_STATUS.COMPLETED) {
      await this.esignCallbackWorkflow.tryInitiateOnlineFinalCountersignature(
        formId,
      );
    }

    return {
      ok: true,
      formId,
      message: result.message,
      formStatus: result.formStatus,
    };
  }

  computeFlagsForDetail(input: {
    tabIsEsign: boolean;
    snapshot: Awaited<ReturnType<EsignRecoveryService['loadStuckSnapshot']>>;
    actorProfileId: string;
    isAdmin: boolean;
  }) {
    return computeEsignRecoveryFlags(input);
  }

  async retriggerCounterpartySign(
    formId: string,
    session: UserSession,
  ): Promise<EsignRecoveryActionResponse> {
    const actor = await this.resolveActorBucket(session);
    const form = await this.db.formSubmission.findFirst({
      where: { id: formId, isActive: true },
      select: {
        id: true,
        status: true,
        createdBy: true,
        counterPartySignRequired: true,
        counterpartySignType: true,
        counterpartySignStatus: true,
      },
    });
    if (!form) {
      throw new NotFoundException('Form submission not found');
    }
    if (form.status !== FORM_SUBMISSION_STATUS.COMPLETED) {
      throw new BadRequestException(
        'Form must be completed to retrigger counterparty sign',
      );
    }
    if (form.createdBy !== actor.profileId) {
      throw new ForbiddenException(
        'Only the requestor can retrigger counterparty sign',
      );
    }

    const run = await this.db.contractSignatures.findFirst({
      where: { workflowRunId: formId, isCurrent: true },
      select: { overallStatus: true, finalCountersignature: true },
    });
    const eligible = isCounterpartyRetriggerEligible({
      actorProfileId: actor.profileId,
      formCreatedBy: form.createdBy,
      formStatus: form.status,
      counterPartySignRequired: form.counterPartySignRequired,
      counterpartySignType: form.counterpartySignType,
      counterpartySignStatus: form.counterpartySignStatus,
      signatureOverallStatus: run?.overallStatus,
      final: parseFinalLite(run?.finalCountersignature),
    });
    if (!eligible) {
      throw new ConflictException(
        'Counterparty retrigger is not available for this form',
      );
    }

    const callbacks = resolveEsignInitiateCallbacks({});
    await this.docuseal.retriggerFinalCountersignature({
      workflowRunId: formId,
      ...callbacks,
    });

    return {
      ok: true,
      formId,
      message: 'Counterparty signing retriggered',
    };
  }

  private async assertFormExists(formId: string): Promise<void> {
    const form = await this.db.formSubmission.findFirst({
      where: { id: formId, isActive: true },
      select: { id: true },
    });
    if (!form) {
      throw new NotFoundException('Form submission not found');
    }
  }

  private async resolveActorBucket(session: UserSession): Promise<ActorBucket> {
    const profileId = await this.resolveActorId(session);
    const mappings = await this.db.userMapping.findMany({
      where: { userId: profileId, isActive: true },
      select: {
        roleId: true,
        departmentId: true,
        role: { select: { code: true } },
      },
    });

    const isAdmin = mappings.some((m) => m.role.code === ROLE_CODES.ADMIN);

    return {
      profileId,
      isAdmin,
      roleIds: [...new Set(mappings.map((m) => m.roleId))],
      departmentIds: [...new Set(mappings.map((m) => m.departmentId))],
      hasDelegateUserRole: mappings.some(
        (m) => m.role.code === PROFILE_DELEGATION.roleCode,
      ),
    };
  }

  private async resolveActorId(session: UserSession): Promise<string> {
    const email = session.user.email?.trim();
    if (email) {
      const profile = await this.db.userProfile.findFirst({
        where: { email, isActive: true },
        select: { id: true },
      });
      if (profile) return profile.id;
    }
    throw new ForbiddenException('User profile not found');
  }
}
