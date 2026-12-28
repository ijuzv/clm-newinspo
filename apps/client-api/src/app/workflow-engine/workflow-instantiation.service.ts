import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  WORKFLOW_SETUP_RUNTIME,
  buildApprovalPlan,
  filterSkippedReportingManagerLevels,
  matchWorkflowLevels,
  type FormFieldValue,
  type WorkflowLevelInput,
} from '@clm/workflow';

type Tx = Prisma.TransactionClient;

export type InstantiateWorkflowInput = {
  formTemplateId: string;
  actorId: string;
  departmentId?: string | null;
  /** Payload keys = fieldKey or fieldId; used with template fields to build values. */
  payload: Record<string, unknown>;
  /** Contract subject. Exactly one of submissionId / rfpSubmissionId. */
  submissionId?: string | null;
  /**
   * RFP subject (publish or proposal evaluation).
   * Use `isProposalEvaluation: true` for the shared evaluation chain.
   */
  rfpSubmissionId?: string | null;
  /**
   * When true with rfpSubmissionId: RFP-level proposal-evaluation workflow
   * (one chain for the RFP). Default false = RFP publish or contract.
   */
  isProposalEvaluation?: boolean;
};

/**
 * Segment 1: resolve published workflow for a form, match levels by conditions,
 * insert submissionApprovals (pending / upcoming / isFinalApprover).
 */
@Injectable()
export class WorkflowInstantiationService {
  private readonly logger = new Logger(WorkflowInstantiationService.name);

  async instantiate(
    tx: Tx,
    input: InstantiateWorkflowInput,
  ): Promise<{ workflowSetupId: string; levelCount: number }> {
    const subject = this.resolveSubject(input);
    const { setup, formTypeId } = await this.resolvePublishedSetupByFormType(
      tx,
      input.formTemplateId,
    );
    const workflowTemplateId = setup.formTemplateId;

    if (!setup.workflowLevels.length) {
      throw new BadRequestException(
        'Published workflow has no active levels configured',
      );
    }

    const existingActive = await tx.submissionApprovals.count({
      where: { ...subject.where, isActive: true },
    });
    if (existingActive > 0) {
      throw new BadRequestException(
        'Workflow approvals already exist for this submission',
      );
    }

    // Amend / decline leftovers — unique may still be on (submissionId, level).
    await tx.submissionApprovals.deleteMany({
      where: subject.where,
    });

    // Condition field IDs belong to the workflow's form; match payload by fieldKey.
    const fields = await tx.formField.findMany({
      where: { formTemplateId: workflowTemplateId, isActive: true },
      select: { id: true, fieldKey: true, type: true },
    });

    const fieldValues = this.toFieldValues(fields, input.payload);
    const levels = this.toLevelInputs(setup.workflowLevels);
    const requestorManagers = await this.loadRequestorManagers(tx, input.actorId);
    const matchedPreview = matchWorkflowLevels(levels, fieldValues);
    const { skippedWorkflowLevelIds } = filterSkippedReportingManagerLevels(
      matchedPreview,
      requestorManagers,
    );
    if (skippedWorkflowLevelIds.length > 0) {
      this.logger.warn(
        `subject=${subject.logId} skipped reporting-manager level(s) — requestor has no primary/secondary manager: ${skippedWorkflowLevelIds.join(', ')}`,
      );
    }

    console.log('fieldValues', fieldValues);

    const plan = buildApprovalPlan({
      levels,
      fieldValues,
      departmentId: input.departmentId,
      requestorManagers,
    });

    console.log('plan', plan);

    if (!plan.length) {
      throw new BadRequestException(
        'No approval levels matched for this submission under the active workflow',
      );
    }

    console.log('plan', plan);

    await tx.submissionApprovals.createMany({
      data: plan.map((row) => ({
        submissionId: subject.submissionId,
        rfpSubmissionId: subject.rfpSubmissionId,
        isProposalEvaluation: subject.isProposalEvaluation,
        formTypeId,
        workflowLevelId: row.workflowLevelId,
        departmentId: row.departmentId,
        roleId: row.roleId,
        userId: row.userId,
        delegateUserId: row.delegateUserId,
        isReportingManager: row.isReportingManager,
        approvalStatus: row.approvalStatus,
        isFinalApprover: row.isFinalApprover,
        slaExceedsAt: row.slaExceedsAt,
        slaEnabled: row.slaEnabled,
        slaDuration: row.slaDuration,
        slaUnit: row.slaUnit,
        slaAutoApproveEnabled: row.slaAutoApproveEnabled,
        slaEsclateToManager: row.slaEsclateToManager,
        slaEsclateNotificationSent: false,
        groupApprovalResolution: row.groupApprovalResolution,
        approveCommentsRequired: row.approveCommentsRequired,
        approveQuestionairePopup: row.approveQuestionairePopup,
        approveQuestionnaireFormTemplateId:
          row.approveQuestionnaireFormTemplateId,
        approvalNotificationToRequester: row.approvalNotificationToRequester,
        approvalNotificationToNextApprover:
          row.approvalNotificationToNextApprover,
        esignEnabled: row.esignEnabled,
        witnessEsignEnabled: row.witnessEsignEnabled,
        rejectCommentsRequired: row.rejectCommentsRequired,
        rejectQuestionnairePopup: row.rejectQuestionnairePopup,
        rejectQuestionnaireFormTemplateId:
          row.rejectQuestionnaireFormTemplateId,
        referbackCommentsRequired: row.referbackCommentsRequired,
        referbackReinitiateFlow: row.referbackReinitiateFlow,
        levelOrder: row.levelOrder,
        createdBy: input.actorId,
        updatedBy: input.actorId,
      })),
    });

    if (subject.submissionId) {
      await tx.formSubmission.update({
        where: { id: subject.submissionId },
        data: {
          status: FORM_SUBMISSION_STATUS.PENDING,
          departmentId: input.departmentId ?? undefined,
          updatedBy: input.actorId,
          updatedAt: new Date(),
        },
      });
    }

    return { workflowSetupId: setup.id, levelCount: plan.length };
  }

  private resolveSubject(input: InstantiateWorkflowInput): {
    submissionId: string | null;
    rfpSubmissionId: string | null;
    isProposalEvaluation: boolean;
    where:
      | { submissionId: string }
      | {
          rfpSubmissionId: string;
          isProposalEvaluation: boolean;
        };
    logId: string;
  } {
    const submissionId = input.submissionId?.trim() || null;
    const rfpSubmissionId = input.rfpSubmissionId?.trim() || null;
    const isProposalEvaluation = input.isProposalEvaluation === true;
    const filled = [submissionId, rfpSubmissionId].filter(Boolean).length;
    if (filled !== 1) {
      throw new BadRequestException(
        'Exactly one of submissionId or rfpSubmissionId is required',
      );
    }
    if (submissionId) {
      if (isProposalEvaluation) {
        throw new BadRequestException(
          'isProposalEvaluation requires rfpSubmissionId',
        );
      }
      return {
        submissionId,
        rfpSubmissionId: null,
        isProposalEvaluation: false,
        where: { submissionId },
        logId: submissionId,
      };
    }
    return {
      submissionId: null,
      rfpSubmissionId,
      isProposalEvaluation,
      // Scope by flag so publish and evaluation chains on the same RFP never collide.
      where: {
        rfpSubmissionId: rfpSubmissionId!,
        isProposalEvaluation,
      },
      logId: rfpSubmissionId!,
    };
  }

  private async resolvePublishedSetupByFormType(tx: Tx, formTemplateId: string) {
    // Submission may still reference a retired (inactive) template after a newer form is published.
    const template = await tx.formTemplate.findFirst({
      where: { id: formTemplateId },
      select: { id: true, formTypeId: true },
    });
    if (!template) {
      throw new NotFoundException('Form template not found');
    }

    const setup = await tx.workflowSetups.findFirst({
      where: {
        status: WORKFLOW_SETUP_RUNTIME.status,
        isActive: WORKFLOW_SETUP_RUNTIME.isActive,
        OR: [
          { formTypeId: template.formTypeId },
          // Legacy backfill safety: old rows may have null setup.formTypeId.
          { formTemplates: { formTypeId: template.formTypeId } },
        ],
      },
      orderBy: { versionNumber: 'desc' },
      include: {
        workflowLevels: {
          where: { isActive: true },
          orderBy: { levelOrder: 'asc' },
          include: {
            workflowBusinessConditions: { where: { isActive: true } },
            workflowLevelOptions: true,
          },
        },
      },
    });
    if (!setup) {
      throw new NotFoundException(
        'No published active workflow setup found for this form type',
      );
    }

    return { setup, formTypeId: template.formTypeId };
  }

  /** Requestor = submitter (actorId at instantiate). Used for RM skip + on-demand RM access elsewhere. */
  private async loadRequestorManagers(tx: Tx, requestorProfileId: string) {
    const profile = await tx.userProfile.findFirst({
      where: { id: requestorProfileId, isActive: true },
      select: { primaryManagerId: true, secondaryManagerId: true },
    });
    return {
      primaryManagerId: profile?.primaryManagerId ?? null,
      secondaryManagerId: profile?.secondaryManagerId ?? null,
    };
  }

  private toLevelInputs(
    levels: Array<{
      id: string;
      levelOrder: number;
      roleId: string | null;
      approverType: string;
      businessLogicEnabled: boolean;
      conditionMatch: string;
      delegationApproval: boolean;
      delegationApproverId: string | null;
      isActive: boolean;
      workflowBusinessConditions: Array<{
        formTemplateFieldId: string;
        operatorType: string;
        fieldValueText: string | null;
        fieldDateValue: Date | null;
        fieldValueFrom: number | null;
        fieldValueTo: number | null;
        fieldDateFrom: Date | null;
        fieldDateTo: Date | null;
        isActive: boolean;
      }>;
      workflowLevelOptions: {
        slaEnabled: boolean;
        slaDuration: number | null;
        slaUnit: string | null;
        slaAutoApprove: boolean;
        slaEscalateToManager: boolean;
        groupApprovalResolution: string;
        approveCommentsRequired: boolean;
        approveQuestionnairePopup: boolean;
        approveQuestionnaireFormTemplateId: string | null;
        approvalNotificationToRequester: boolean;
        approvalNotificationToNextApprover: boolean;
        esignEnabled: boolean;
        witnessEsignRequired: boolean;
        rejectCommentsRequired: boolean;
        rejectQuestionnairePopup: boolean;
        rejectQuestionnaireFormTemplateId: string | null;
        referbackCommentsRequired: boolean;
        referbackReinitiateFlow: string | null;
      } | null;
    }>,
  ): WorkflowLevelInput[] {
    return levels.map((level) => ({
      id: level.id,
      levelOrder: level.levelOrder,
      roleId: level.roleId,
      approverType: level.approverType,
      businessLogicEnabled: level.businessLogicEnabled,
      conditionMatch: level.conditionMatch,
      delegationApproval: level.delegationApproval,
      delegationApproverId: level.delegationApproverId,
      isActive: level.isActive,
      conditions: level.workflowBusinessConditions.map((c) => ({
        formTemplateFieldId: c.formTemplateFieldId,
        operatorType: c.operatorType,
        fieldValueText: c.fieldValueText,
        fieldDateValue: c.fieldDateValue,
        fieldValueFrom: c.fieldValueFrom,
        fieldValueTo: c.fieldValueTo,
        fieldDateFrom: c.fieldDateFrom,
        fieldDateTo: c.fieldDateTo,
        isActive: c.isActive,
      })),
      options: level.workflowLevelOptions
        ? {
            slaEnabled: level.workflowLevelOptions.slaEnabled,
            slaDuration: level.workflowLevelOptions.slaDuration,
            slaUnit: level.workflowLevelOptions.slaUnit,
            slaAutoApprove: level.workflowLevelOptions.slaAutoApprove,
            slaEscalateToManager:
              level.workflowLevelOptions.slaEscalateToManager,
            groupApprovalResolution:
              level.workflowLevelOptions.groupApprovalResolution,
            approveCommentsRequired:
              level.workflowLevelOptions.approveCommentsRequired,
            approveQuestionnairePopup:
              level.workflowLevelOptions.approveQuestionnairePopup,
            approveQuestionnaireFormTemplateId:
              level.workflowLevelOptions.approveQuestionnaireFormTemplateId,
            approvalNotificationToRequester:
              level.workflowLevelOptions.approvalNotificationToRequester,
            approvalNotificationToNextApprover:
              level.workflowLevelOptions.approvalNotificationToNextApprover,
            esignEnabled: level.workflowLevelOptions.esignEnabled,
            witnessEsignRequired:
              level.workflowLevelOptions.witnessEsignRequired,
            rejectCommentsRequired:
              level.workflowLevelOptions.rejectCommentsRequired,
            rejectQuestionnairePopup:
              level.workflowLevelOptions.rejectQuestionnairePopup,
            rejectQuestionnaireFormTemplateId:
              level.workflowLevelOptions.rejectQuestionnaireFormTemplateId,
            referbackCommentsRequired:
              level.workflowLevelOptions.referbackCommentsRequired,
            referbackReinitiateFlow:
              level.workflowLevelOptions.referbackReinitiateFlow,
          }
        : null,
    }));
  }

  private toFieldValues(
    fields: Array<{ id: string; fieldKey: string | null; type: string | null }>,
    payload: Record<string, unknown>,
  ): FormFieldValue[] {
    const values: FormFieldValue[] = [];
    for (const field of fields) {
      const key = field.fieldKey?.trim() || field.id;
      const raw = payload[key] !== undefined ? payload[key] : payload[field.id];
      if (raw === undefined) continue;

      const entry: FormFieldValue = {
        fieldId: field.id,
        fieldKey: field.fieldKey,
      };

      if (typeof raw === 'boolean') {
        entry.valueBool = raw;
        entry.valueText = raw ? 'true' : 'false';
      } else if (typeof raw === 'number') {
        entry.valueNum = raw;
        entry.valueText = String(raw);
      } else if (raw && typeof raw === 'object' && 'amount' in raw) {
        const amount = Number((raw as { amount: unknown }).amount);
        if (Number.isFinite(amount)) {
          entry.valueNum = amount;
          entry.valueText = String(amount);
        }
      } else if (
        raw &&
        typeof raw === 'object' &&
        !Array.isArray(raw) &&
        'code' in raw
      ) {
        // Department/vendor lookups store { id, code } — never String(object).
        const code = String((raw as { code: unknown }).code ?? '').trim();
        if (code) entry.valueText = code;
      } else if (typeof raw === 'string') {
        entry.valueText = raw;
        const asNum = Number(raw);
        if (raw.trim() !== '' && Number.isFinite(asNum)) {
          entry.valueNum = asNum;
        }
        if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
          entry.valueDate = raw.slice(0, 10);
        }
      } else if (raw != null) {
        entry.valueText = String(raw);
      }

      values.push(entry);
    }
    return values;
  }
}
