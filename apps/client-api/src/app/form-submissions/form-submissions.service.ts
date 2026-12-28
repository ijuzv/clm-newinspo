import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  REFERBACK_REINITIATE_FLOW,
  type FormSubmissionStatus,
} from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { EsignNestService } from '@clm/esign';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import { counterpartySignTypeFromSignatureFormat } from '../common/counterparty-sign.constants.js';
import { CONTRACT_REPOSITORY_STATUS } from '../contract-management/common/contract-status.js';
import { WorkflowInstantiationService } from '../workflow-engine/workflow-instantiation.service.js';
import { WorkflowNotificationService } from '../workflow-notifications/workflow-notification.service.js';
import { DocumentProcessingQueue } from '../documents/document-processing.queue.js';
import { ScheduledJobsService } from '../scheduled-jobs/scheduled-jobs.service.js';
import {
  DeleteFormSubmissionResponseDto,
  GetFormSubmissionResponseDto,
  FormSubmissionResponseItemDto,
  ListFormSubmissionFormFieldDto,
  ListFormSubmissionItemResponseDto,
  ListFormSubmissionsRequestDto,
  ListFormSubmissionsResponseDto,
  type SaveFormSubmissionRequestDto,
  SaveFormSubmissionResponseDto,
  PresignUploadRequestDto,
  PresignUploadResponseDto,
  RfpContractContextResponseDto,
} from './dto/index.js';
import {
  isContractDetailTabType,
  LIST_VIEW_FUNCTION,
  resolveListViewFunction,
  type ListViewFunctionName,
} from '../form-detail/constants/tab-types.js';
import {
  assemblePayloadFromResponses,
  mapPayloadToResponseRows,
  mergeReferbackPayload,
  type FieldForMapping,
} from './form-submissions.value.mapper.js';
import { allocateFormSubmissionsCode } from './allocate-form-submissions-code.js';
import { applyReferbackResubmit } from './refer-back-resubmit/apply-referback-resubmit.js';
import type { ApplyReferbackResubmitResult } from './refer-back-resubmit/apply-referback-resubmit.js';
import { createPresignedUploadUrl } from '../common/s3-presign.helper.js';
import {
  mapAttachmentsWithDownloadUrls,
  persistFormSubmissionAttachmentsAndMaybeGenerateMsa,
} from './file-attachments.helper.js';
import {
  applyRfpContractRules,
  getRfpContractContextOrThrow,
} from './rfp-contract-context.js';

type Tx = Prisma.TransactionClient;

/**
 * Form submission persistence: list, draft, submit, update (draft/review), get, soft-delete.
 *
 * Uses Prisma against `forms.formSubmissions` and `forms.formSubmissionResponses`.
 * Submit also starts the workflow instantiation engine (segment 1).
 */
@Injectable()
export class FormSubmissionsService {
  constructor(
    private readonly db: PrismaService,
    private readonly workflowInstantiation: WorkflowInstantiationService,
    private readonly workflowNotifications: WorkflowNotificationService,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly scheduledJobActionSync: ScheduledJobsService,
    private readonly documentProcessingQueue: DocumentProcessingQueue,
    private readonly esign: EsignNestService,
  ) {}

  async presignUpload(
    dto: PresignUploadRequestDto,
  ): Promise<PresignUploadResponseDto> {
    const folder = dto.folder?.trim();
    if (!folder) {
      throw new BadRequestException('folder is required');
    }
    const result = await createPresignedUploadUrl({
      filename: dto.filename,
      contentType: dto.contentType,
      folder,
      pdfOnly: dto.pdfOnly === true || folder === 'MSADocument',
    });
    return {
      uploadUrl: result.uploadUrl,
      fileKey: result.fileKey,
    };
  }

  /**
   * Lists submissions via the reports view function for `tabType`.
   * Email always comes from the session; never from the query string.
   */
  async list(
    query: ListFormSubmissionsRequestDto,
    session: UserSession,
  ): Promise<ListFormSubmissionsResponseDto> {
    if (!isContractDetailTabType(query.tabType)) {
      throw new BadRequestException(
        'tabType is required and must be a valid contract tab component code',
      );
    }
    const tabType = query.tabType;

    const email = session.user.email?.trim();
    if (!email) {
      throw new BadRequestException('Session email is required');
    }

    await this.assertTabPermission(session, tabType);

    const DEFAULT_LIMIT = 10;
    const DEFAULT_OFFSET = 1;
    const MAX_LIMIT = 100;

    const limit = parseListInt(query.limit, DEFAULT_LIMIT);
    const offset = parseListInt(query.offset, DEFAULT_OFFSET);
    if (limit < 1 || limit > MAX_LIMIT) {
      throw new BadRequestException(`limit must be between 1 and ${MAX_LIMIT}`);
    }
    if (offset < 1) {
      throw new BadRequestException('offset must be >= 1');
    }
    const sqlOffset = offset - 1;

    // Department filter only when explicitly requested — session dept was over-filtering My Request.
    const departmentName = optionalTrim(query.departmentName);

    const viewFn = resolveListViewFunction(tabType);
    const budgetMin = optionalDecimal(query.budgetMin);
    const budgetMax = optionalDecimal(query.budgetMax);
    if (
      budgetMin != null &&
      budgetMax != null &&
      Number(budgetMin) > Number(budgetMax)
    ) {
      throw new BadRequestException('budgetMin cannot be greater than budgetMax');
    }

    const contractStartDate = optionalDate(query.contractStartDate);
    const contractEndDate = optionalDate(query.contractEndDate);
    if (
      contractStartDate &&
      contractEndDate &&
      contractStartDate > contractEndDate
    ) {
      throw new BadRequestException(
        'contractStartDate cannot be after contractEndDate',
      );
    }

    const rows = await this.queryListView(viewFn, {
      email,
      formTemplateId: optionalUuid(query.formTemplateId),
      formTemplateVersion: optionalInt(query.formTemplateVersion),
      contractStartDate,
      contractEndDate,
      budgetCurrency: optionalTrim(query.budgetCurrency),
      budgetValue: optionalDecimal(query.budgetValue),
      budgetMin,
      budgetMax,
      organisationName: optionalTrim(query.organisationName),
      departmentName,
      limit,
      sqlOffset,
    });

    const total = rows[0]?._total ?? 0;
    const items = rows.map((row) => this.toListItemDto(row));
    await this.attachContractNames(items);

    return {
      items,
      total,
      limit,
      offset,
    };
  }

  /** ponytail: list views omit contractName — batch-fill from formSubmissions. */
  private async attachContractNames(
    items: ListFormSubmissionItemResponseDto[],
  ): Promise<void> {
    if (!items.length) return;
    const rows = await this.db.formSubmission.findMany({
      where: { id: { in: items.map((i) => i.submissionId) } },
      select: { id: true, contractName: true },
    });
    const byId = new Map(
      rows.map((r) => [r.id, r.contractName?.trim() || null] as const),
    );
    for (const item of items) {
      item.contractName = byId.get(item.submissionId) ?? null;
    }
  }

  /**
   * Creates a new submission with status `draft`.
   */
  async createDraft(
    dto: SaveFormSubmissionRequestDto,
    session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    return this.createSubmission(
      dto,
      session,
      FORM_SUBMISSION_STATUS.DRAFT,
      'Draft saved',
      false,
    );
  }

  /**
   * Creates a new submission with status `submitted`, then instantiates workflow.
   */
  async submit(
    dto: SaveFormSubmissionRequestDto,
    session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    const saved = await this.createSubmission(
      dto,
      session,
      FORM_SUBMISSION_STATUS.SUBMITTED,
      'Form submitted',
      true,
    );
    await this.workflowNotifications.notifyFirstPendingApprovers(saved.id);
    this.scheduledJobActionSync.afterWorkflowStart(saved.id);
    void this.documentProcessingQueue.enqueueForSubmission(saved.id);
    return saved;
  }

  /**
   * Submits an existing draft: updates payload/meta, sets status to `submitted`,
   * then instantiates workflow. Does not create a new row.
   */
  async submitDraft(
    id: string,
    dto: SaveFormSubmissionRequestDto,
    session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    this.validateSaveRequest(dto);
    const actorId = await this.resolveActorId(session);

    const saved = await this.db.$transaction(async (tx) => {
      const submission = await tx.formSubmission.findFirst({
        where: { id, isActive: true },
        select: {
          id: true,
          formTemplateId: true,
          status: true,
          departmentId: true,
          formSubmissionsCode: true,
          rfpSubmissionId: true,
        },
      });

      if (!submission) {
        throw new NotFoundException('Form submission not found');
      }

      if (submission.status !== FORM_SUBMISSION_STATUS.DRAFT) {
        throw new BadRequestException(
          'Only draft submissions can be submitted via this endpoint',
        );
      }

      if (
        dto.formTemplateId &&
        dto.formTemplateId !== submission.formTemplateId
      ) {
        throw new BadRequestException(
          'formTemplateId does not match this submission',
        );
      }

      const fields = await this.loadTemplateFields(
        tx,
        submission.formTemplateId,
        false,
      );
      await applyRfpContractRules(tx, dto, {
        isSubmit: true,
        existingRfpSubmissionId: submission.rfpSubmissionId,
        excludeSubmissionId: id,
      });
      await this.replaceResponses(tx, id, dto.payload, fields, actorId);

      const vendorId = await this.resolveVendorId(tx, dto.vendorCode, true);
      const departmentId =
        (await this.resolveDepartmentIdByCode(tx, dto.departmentCode)) ??
        submission.departmentId ??
        (await this.resolveActorDepartmentId(actorId));

      const formSubmissionsCode =
        submission.formSubmissionsCode ??
        (await allocateFormSubmissionsCode(tx));

      await tx.formSubmission.update({
        where: { id },
        data: {
          status: FORM_SUBMISSION_STATUS.SUBMITTED,
          vendorId,
          departmentId,
          formSubmissionsCode,
          updatedBy: actorId,
          updatedAt: new Date(),
          ...(dto.rfpSubmissionId ? { rfpSubmissionId: dto.rfpSubmissionId } : {}),
          ...this.resolveSubmissionMeta(dto),
        },
      });

      await this.persistAttachmentsAndMaybeGenerateMsa(
        tx,
        id,
        dto,
        fields,
        actorId,
        true,
      );

      await this.workflowInstantiation.instantiate(tx, {
        submissionId: id,
        formTemplateId: submission.formTemplateId,
        actorId,
        departmentId,
        payload: dto.payload,
      });

      const refreshed = await tx.formSubmission.findFirstOrThrow({
        where: { id },
        select: {
          id: true,
          formTemplateId: true,
          vendorId: true,
          status: true,
        },
      });

      return this.toSaveResponse(refreshed, 'Form submitted');
    });

    await this.workflowNotifications.notifyFirstPendingApprovers(saved.id);
    this.scheduledJobActionSync.afterWorkflowStart(saved.id);
    void this.documentProcessingQueue.enqueueForSubmission(saved.id);
    return saved;
  }

  /**
   * Amend resubmit: reuse executed submission. Deactivates approvals, updates
   * payload, re-instantiates workflow as submitted, then sets root contract
   * to `amended` (linked rows unchanged until promote/execute).
   */
  async submitAmend(
    id: string,
    dto: SaveFormSubmissionRequestDto,
    session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    this.validateSaveRequest(dto);
    const actorId = await this.resolveActorId(session);
    const { permissions, isAdmin } =
      await this.actorPermissions.resolveForProfile(actorId);
    if (
      !isAdmin &&
      !permissions.includes(PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB)
    ) {
      throw new ForbiddenException(
        'Amend is only available from Team Contracts.',
      );
    }

    const saved = await this.db.$transaction(async (tx) => {
      const submission = await tx.formSubmission.findFirst({
        where: { id, isActive: true },
        select: {
          id: true,
          formTemplateId: true,
          status: true,
          departmentId: true,
          formSubmissionsCode: true,
          rfpSubmissionId: true,
        },
      });
      if (!submission) {
        throw new NotFoundException('Form submission not found');
      }

      const parent = await tx.contractDetails.findFirst({
        where: {
          submissionRefId: id,
          isActive: true,
          status: {
            in: [
              CONTRACT_REPOSITORY_STATUS.ACTIVE,
              CONTRACT_REPOSITORY_STATUS.AMENDED,
            ],
          },
        },
        select: { id: true, status: true },
      });
      if (!parent) {
        throw new BadRequestException(
          'Amend submit is only allowed for an active or amended repository contract',
        );
      }

      const now = new Date();

      await tx.submissionApprovalsSubset.updateMany({
        where: { submissionId: id, isActive: true },
        data: {
          isActive: false,
          updatedBy: actorId,
          updatedAt: now,
        },
      });

      await tx.submissionApprovals.updateMany({
        where: { submissionId: id, isActive: true },
        data: {
          isActive: false,
          updatedBy: actorId,
          updatedAt: now,
        },
      });

      const fields = await this.loadTemplateFields(
        tx,
        submission.formTemplateId,
        false,
      );
      await applyRfpContractRules(tx, dto, {
        isSubmit: true,
        existingRfpSubmissionId: submission.rfpSubmissionId,
        excludeSubmissionId: id,
      });
      await this.replaceResponses(tx, id, dto.payload, fields, actorId);

      const vendorId = await this.resolveVendorId(tx, dto.vendorCode, true);
      const departmentId =
        (await this.resolveDepartmentIdByCode(tx, dto.departmentCode)) ??
        submission.departmentId ??
        (await this.resolveActorDepartmentId(actorId));

      await tx.formSubmission.update({
        where: { id },
        data: {
          status: FORM_SUBMISSION_STATUS.SUBMITTED,
          vendorId,
          departmentId,
          updatedBy: actorId,
          updatedAt: now,
          ...this.resolveSubmissionMeta(dto),
        },
      });

      await this.persistAttachmentsAndMaybeGenerateMsa(
        tx,
        id,
        dto,
        fields,
        actorId,
        true,
      );

      await this.workflowInstantiation.instantiate(tx, {
        submissionId: id,
        formTemplateId: submission.formTemplateId,
        actorId,
        departmentId,
        payload: dto.payload,
      });

      // Flip root only (not linked) — linked updates on promote after execute.
      if (parent.status !== CONTRACT_REPOSITORY_STATUS.AMENDED) {
        await tx.contractDetails.update({
          where: { id: parent.id },
          data: {
            status: CONTRACT_REPOSITORY_STATUS.AMENDED,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
      }

      const refreshed = await tx.formSubmission.findFirstOrThrow({
        where: { id },
        select: {
          id: true,
          formTemplateId: true,
          vendorId: true,
          status: true,
        },
      });

      return this.toSaveResponse(refreshed, 'Amendment submitted');
    });

    await this.workflowNotifications.notifyFirstPendingApprovers(saved.id);
    void this.documentProcessingQueue.enqueueForSubmission(saved.id);
    return saved;
  }

  /**
   * Updates an existing draft submission payload.
   * Allowed only when status is `draft`.
   */
  async updateDraft(
    id: string,
    dto: SaveFormSubmissionRequestDto,
    session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    return this.updateSubmissionPayload(
      id,
      dto,
      session,
      FORM_SUBMISSION_STATUS.DRAFT,
      'Draft updated',
    );
  }

  /**
   * Updates a referred-back submission.
   * Allowed only when status is `referback`.
   * Payload: only fields with `businessLogic !== true` are written;
   * businessLogic fields keep existing response values.
   * Parent columns use the same meta mapping as draft save.
   * Does not re-instantiate workflow.
   */
  async updateInReferback(
    id: string,
    dto: SaveFormSubmissionRequestDto,
    session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    this.validateSaveRequest(dto);
    const actorId = await this.resolveActorId(session);

    let referbackResult: ApplyReferbackResubmitResult | null = null;

    const saved = await this.db.$transaction(async (tx) => {
      const submission = await tx.formSubmission.findFirst({
        where: { id, isActive: true },
        select: {
          id: true,
          formTemplateId: true,
          vendorId: true,
          status: true,
          responses: true,
          rfpSubmissionId: true,
        },
      });

      if (!submission) {
        throw new NotFoundException('Form submission not found');
      }

      if (submission.status !== FORM_SUBMISSION_STATUS.REFERBACK) {
        throw new BadRequestException(
          'Only submissions with status "referback" can be updated via this endpoint',
        );
      }

      if (
        dto.formTemplateId &&
        dto.formTemplateId !== submission.formTemplateId
      ) {
        throw new BadRequestException(
          'formTemplateId does not match this submission',
        );
      }

      const fields = await this.loadTemplateFields(
        tx,
        submission.formTemplateId,
        false,
      );
      await applyRfpContractRules(tx, dto, {
        isSubmit: true,
        existingRfpSubmissionId: submission.rfpSubmissionId,
        excludeSubmissionId: id,
      });
      const existingPayload = assemblePayloadFromResponses(
        fields,
        submission.responses,
      );
      const mergedPayload = mergeReferbackPayload(
        fields,
        dto.payload ?? {},
        existingPayload,
      );
      await this.replaceResponses(tx, id, mergedPayload, fields, actorId);

      referbackResult = await applyReferbackResubmit(tx, {
        submissionId: id,
        actorId,
      });

      const vendorId = dto.vendorCode?.trim()
        ? await this.resolveVendorId(tx, dto.vendorCode, false)
        : undefined;
      const departmentId =
        dto.departmentCode !== undefined
          ? await this.resolveDepartmentIdByCode(tx, dto.departmentCode)
          : undefined;

      const updated = await tx.formSubmission.update({
        where: { id },
        data: {
          status: FORM_SUBMISSION_STATUS.PENDING,
          updatedBy: actorId,
          updatedAt: new Date(),
          ...(vendorId ? { vendorId } : {}),
          ...(departmentId !== undefined ? { departmentId } : {}),
          ...this.resolveSubmissionMeta(dto),
        },
        select: {
          id: true,
          formTemplateId: true,
          vendorId: true,
          status: true,
        },
      });

      await this.persistAttachmentsAndMaybeGenerateMsa(
        tx,
        id,
        dto,
        fields,
        actorId,
        true,
      );

      return this.toSaveResponse(updated, 'Form submission updated');
    });

    if (referbackResult) {
      await this.syncEsignAfterReferbackResubmit(saved.id, referbackResult);
    }

    await this.workflowNotifications.notifyFirstPendingApprovers(saved.id);
    this.scheduledJobActionSync.afterReferbackResubmit(saved.id);
    void this.documentProcessingQueue.enqueueForSubmission(saved.id);
    return saved;
  }

  /** Prefill data for creating a contract from an awarded RFP. */
  async getRfpContractContext(
    rfpId: string,
  ): Promise<RfpContractContextResponseDto> {
    const context = await getRfpContractContextOrThrow(this.db, rfpId);
    const response = new RfpContractContextResponseDto();
    response.rfpSubmissionId = context.rfpSubmissionId;
    response.rfpNumber = context.rfpNumber;
    response.rfpName = context.rfpName;
    response.department = context.department;
    response.vendor = context.vendor;
    response.budgetValue = context.budgetValue;
    response.awardedProposalId = context.awardedProposalId;
    response.existingContractSubmissionId =
      context.existingContractSubmissionId ?? null;
    return response;
  }

  /**
   * Loads one active submission with responses and reassembled payload.
   */
  async getById(id: string): Promise<GetFormSubmissionResponseDto> {
    const submission = await this.db.formSubmission.findFirst({
      where: { id, isActive: true },
      include: {
        responses: true,
        vendor: { select: { organisationCode: true } },
        formTemplate: {
          select: {
            fields: {
              where: { isActive: true },
              select: {
                id: true,
                type: true,
                fieldKey: true,
                label: true,
                currencyCode: true,
                inputOptions: {
                  where: { isActive: true },
                  select: { id: true, optionValue: true },
                },
              },
            },
          },
        },
      },
    });

    if (!submission) {
      throw new NotFoundException('Form submission not found');
    }

    const department = submission.departmentId
      ? await this.db.department.findFirst({
          where: { id: submission.departmentId, isActive: true },
          select: { code: true },
        })
      : null;

    const attachmentRows = await this.db.fileAttachments.findMany({
      where: {
        sourceType: 'form_submission',
        sourceId: submission.id,
        isActive: true,
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        kind: true,
        fieldKey: true,
        fileKey: true,
        originalFileName: true,
        fileType: true,
        sizeInBytes: true,
      },
    });
    const attachments = await mapAttachmentsWithDownloadUrls(attachmentRows);

    const fields = submission.formTemplate.fields as FieldForMapping[];
    const response = new GetFormSubmissionResponseDto();
    response.id = submission.id;
    response.formTemplateId = submission.formTemplateId;
    response.vendorId = submission.vendorId;
    response.status = submission.status;
    response.isActive = submission.isActive;
    response.createdAt = submission.createdAt.toISOString();
    response.updatedAt = submission.updatedAt.toISOString();
    response.createdBy = submission.createdBy;
    response.updatedBy = submission.updatedBy;
    response.vendorCode = submission.vendor.organisationCode;
    response.departmentCode = department?.code ?? null;
    response.requestorName = submission.requestorName;
    response.requestorEmail = submission.requestorEmail;
    response.contractName = submission.contractName;
    response.contractStartDate = this.toDateOnly(submission.contractStartDate);
    response.contractEndDate = this.toDateOnly(submission.contractEndDate);
    response.budgetCurrency = submission.budgetCurrency;
    response.budgetValue = submission.budgetValue?.toString() ?? null;
    response.msaDocumentGenerated = submission.msaDocumentGenerated;
    response.msaAttachmentId = submission.msaAttachmentId;
    response.msaGeneratedAttachmentId = submission.msaGeneratedAttachmentId;
    response.signedAttachmentId = submission.signedAttachmentId;
    // Compat: download URL for the active MSA (upload or generated).
    const msaAtt =
      attachments.find((a) => a.id === submission.msaGeneratedAttachmentId) ??
      attachments.find((a) => a.id === submission.msaAttachmentId) ??
      attachments.find(
        (a) => a.kind === 'msa_generated' || a.kind === 'msa',
      );
    response.msadocumentUrl = msaAtt?.downloadUrl ?? msaAtt?.fileKey ?? null;
    response.counterPartySignRequired = submission.counterPartySignRequired;
    response.counterpartySignType = submission.counterpartySignType;
    response.primaryCounterPartyName = submission.primaryCounterPartyName;
    response.primaryCounterPartyEmail = submission.primaryCounterPartyEmail;
    response.secondaryCounterPartyName = submission.secondaryCounterPartyName;
    response.secondaryCounterPartyEmail = submission.secondaryCounterPartyEmail;
    response.rfpSubmissionId = submission.rfpSubmissionId;
    response.responses = submission.responses.map((r) =>
      this.toResponseItemDto(r),
    );
    response.payload = assemblePayloadFromResponses(
      fields,
      submission.responses,
      attachments,
    );
    response.attachments = attachments;
    return response;
  }

  /**
   * Soft-deletes a submission. Allowed only when status is `draft` or `rejected`.
   */
  async deleteDraftOrRejected(
    id: string,
    session: UserSession,
  ): Promise<DeleteFormSubmissionResponseDto> {
    const existing = await this.findActiveSubmission(id);
    this.assertCanDelete(existing.status);

    const actorId = await this.resolveActorId(session);
    await this.db.formSubmission.update({
      where: { id },
      data: { isActive: false, updatedBy: actorId, updatedAt: new Date() },
    });

    const response = new DeleteFormSubmissionResponseDto();
    response.ok = true;
    response.id = id;
    response.message = 'Form submission deleted';
    return response;
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private async syncEsignAfterReferbackResubmit(
    submissionId: string,
    result: ApplyReferbackResubmitResult,
  ): Promise<void> {
    const hasRun = await this.db.contractSignatures.findFirst({
      where: { workflowRunId: submissionId, isCurrent: true },
      select: { id: true },
    });
    if (!hasRun) return;

    if (result.mode === REFERBACK_REINITIATE_FLOW.RESTART) {
      await this.esign.restartRun(submissionId);
      return;
    }

    if (result.mode === REFERBACK_REINITIATE_FLOW.RESUME) {
      await this.esign.resetReferbackLevelEsign({
        workflowRunId: submissionId,
        workflowLevelId: result.workflowLevelId,
        referBackUserId: result.userId ?? '',
        isGroupLevel: result.isGroupLevel,
      });
    }
  }

  private async createSubmission(
    dto: SaveFormSubmissionRequestDto,
    session: UserSession,
    status: FormSubmissionStatus,
    message: string,
    startWorkflow: boolean,
  ): Promise<SaveFormSubmissionResponseDto> {
    this.validateSaveRequest(dto);
    const actorId = await this.resolveActorId(session);

    return this.db.$transaction(async (tx) => {
      const fields = await this.loadTemplateFields(tx, dto.formTemplateId);
      await applyRfpContractRules(tx, dto, { isSubmit: startWorkflow });
      const vendorId = await this.resolveVendorId(
        tx,
        dto.vendorCode,
        startWorkflow,
      );
      const departmentId =
        (await this.resolveDepartmentIdByCode(tx, dto.departmentCode)) ??
        (await this.resolveActorDepartmentId(actorId));

      const created = await this.createSubmissionWithResponses(
        tx,
        dto,
        fields,
        status,
        actorId,
        vendorId,
        departmentId,
        message,
      );

      await this.persistAttachmentsAndMaybeGenerateMsa(
        tx,
        created.id,
        dto,
        fields,
        actorId,
        startWorkflow,
      );

      if (startWorkflow) {
        await this.workflowInstantiation.instantiate(tx, {
          submissionId: created.id,
          formTemplateId: created.formTemplateId,
          actorId,
          departmentId,
          payload: dto.payload,
        });

        const refreshed = await tx.formSubmission.findFirstOrThrow({
          where: { id: created.id },
          select: {
            id: true,
            formTemplateId: true,
            vendorId: true,
            status: true,
          },
        });
        return this.toSaveResponse(refreshed, message);
      }

      return created;
    });
  }

  private async updateSubmissionPayload(
    id: string,
    dto: SaveFormSubmissionRequestDto,
    session: UserSession,
    requiredStatus: FormSubmissionStatus,
    message: string,
  ): Promise<SaveFormSubmissionResponseDto> {
    this.validateSaveRequest(dto);
    const actorId = await this.resolveActorId(session);

    return this.db.$transaction(async (tx) => {
      const submission = await tx.formSubmission.findFirst({
        where: { id, isActive: true },
        select: {
          id: true,
          formTemplateId: true,
          vendorId: true,
          status: true,
          rfpSubmissionId: true,
        },
      });

      if (!submission) {
        throw new NotFoundException('Form submission not found');
      }

      if (submission.status !== requiredStatus) {
        throw new BadRequestException(
          `Only submissions with status "${requiredStatus}" can be updated via this endpoint`,
        );
      }

      if (
        dto.formTemplateId &&
        dto.formTemplateId !== submission.formTemplateId
      ) {
        throw new BadRequestException(
          'formTemplateId does not match this submission',
        );
      }

      const fields = await this.loadTemplateFields(
        tx,
        submission.formTemplateId,
        false,
      );
      await applyRfpContractRules(tx, dto, {
        isSubmit: false,
        existingRfpSubmissionId: submission.rfpSubmissionId,
        excludeSubmissionId: id,
      });
      await this.replaceResponses(tx, id, dto.payload, fields, actorId);

      const vendorId = dto.vendorCode?.trim()
        ? await this.resolveVendorId(tx, dto.vendorCode, false)
        : undefined;
      const departmentId =
        dto.departmentCode !== undefined
          ? await this.resolveDepartmentIdByCode(tx, dto.departmentCode)
          : undefined;

      const updated = await tx.formSubmission.update({
        where: { id },
        data: {
          updatedBy: actorId,
          updatedAt: new Date(),
          ...(vendorId ? { vendorId } : {}),
          ...(departmentId !== undefined ? { departmentId } : {}),
          ...(dto.rfpSubmissionId ? { rfpSubmissionId: dto.rfpSubmissionId } : {}),
          ...this.resolveSubmissionMeta(dto),
        },
        select: {
          id: true,
          formTemplateId: true,
          vendorId: true,
          status: true,
        },
      });

      await this.persistAttachmentsAndMaybeGenerateMsa(
        tx,
        id,
        dto,
        fields,
        actorId,
        false,
      );

      return this.toSaveResponse(updated, message);
    });
  }

  private async createSubmissionWithResponses(
    tx: Tx,
    dto: SaveFormSubmissionRequestDto,
    fields: FieldForMapping[],
    status: FormSubmissionStatus,
    actorId: string,
    vendorId: string,
    departmentId: string | null,
    message: string,
  ): Promise<SaveFormSubmissionResponseDto> {
    const responseRows = mapPayloadToResponseRows(fields, dto.payload, actorId);

    const formSubmissionsCode =
      status === FORM_SUBMISSION_STATUS.SUBMITTED
        ? await allocateFormSubmissionsCode(tx)
        : null;

    const created = await tx.formSubmission.create({
      data: {
        formTemplateId: dto.formTemplateId,
        vendorId,
        status,
        departmentId,
        formSubmissionsCode,
        createdBy: actorId,
        updatedBy: actorId,
        ...(dto.rfpSubmissionId ? { rfpSubmissionId: dto.rfpSubmissionId } : {}),
        ...this.resolveSubmissionMeta(dto),
        responses: {
          create: responseRows,
        },
      },
      select: {
        id: true,
        formTemplateId: true,
        vendorId: true,
        status: true,
      },
    });

    return this.toSaveResponse(created, message);
  }

  /**
   * Maps contract-form meta from the request onto `formSubmissions` columns.
   * UI `contractValue` → `budgetValue` / `budgetCurrency`;
   * `signatureFormat` digital/manual → counterparty Online/Offline.
   */
  private resolveSubmissionMeta(dto: SaveFormSubmissionRequestDto): {
    requestorName: string | null;
    requestorEmail: string | null;
    contractName: string | null;
    contractStartDate: Date | null;
    contractEndDate: Date | null;
    budgetCurrency: string | null;
    budgetValue: Prisma.Decimal | null;
    msaDocumentGenerated: boolean;
    counterPartySignRequired: boolean;
    counterpartySignType: string | null;
    primaryCounterPartyName: string | null;
    primaryCounterPartyEmail: string | null;
    secondaryCounterPartyName: string | null;
    secondaryCounterPartyEmail: string | null;
    parentContractId?: string;
  } {
    const amount = dto.contractValue?.amount;
    const amountStr =
      amount === undefined || amount === null ? '' : String(amount).trim();
    const budgetValue =
      amountStr === '' || Number.isNaN(Number(amountStr))
        ? null
        : new Prisma.Decimal(amountStr);

    const counterpartySignType = counterpartySignTypeFromSignatureFormat(
      dto.signatureFormat,
    );

    const parentContractId = dto.parentContractId?.trim();
    const contractName = dto.contractName?.trim().slice(0, 100) || null;

    return {
      requestorName: dto.requestorName?.trim() || null,
      requestorEmail: dto.requestorEmail?.trim() || null,
      contractName,
      contractStartDate: dto.contractStartDate
        ? new Date(dto.contractStartDate)
        : null,
      contractEndDate: dto.contractEndDate
        ? new Date(dto.contractEndDate)
        : null,
      budgetCurrency: dto.contractValue?.currency?.trim() || null,
      budgetValue,
      // True when generation requested; attachment FK set after PDF store.
      msaDocumentGenerated: dto.msaDocumentsNeeded === 'yes',
      counterPartySignRequired: dto.signatureFormat != null,
      counterpartySignType,
      primaryCounterPartyName: dto.primaryName?.trim() || null,
      primaryCounterPartyEmail: dto.primaryEmail?.trim() || null,
      secondaryCounterPartyName: dto.secondaryName?.trim() || null,
      secondaryCounterPartyEmail: dto.secondaryEmail?.trim() || null,
      // Only set when provided so draft updates do not clear an existing link.
      ...(parentContractId ? { parentContractId } : {}),
    };
  }

  /**
   * Resolves organisation UUID from code.
   * Required on submit; drafts fall back to the first active organisation.
   */
  private async resolveVendorId(
    tx: Tx,
    vendorCode: string | undefined,
    required: boolean,
  ): Promise<string> {
    const code = vendorCode?.trim();
    if (!code) {
      if (required) {
        throw new BadRequestException('vendorCode is required');
      }
      const fallback = await tx.organisations.findFirst({
        where: { isActive: true },
        orderBy: { organisationName: 'asc' },
        select: { id: true },
      });
      if (!fallback) {
        throw new BadRequestException(
          'No active vendor available to save draft',
        );
      }
      return fallback.id;
    }

    const org = await tx.organisations.findFirst({
      where: { organisationCode: code, isActive: true },
      select: { id: true },
    });
    if (!org) {
      throw new BadRequestException(`Unknown vendor code: ${code}`);
    }
    return org.id;
  }

  /** Resolves department UUID from code; null when omitted. */
  private async resolveDepartmentIdByCode(
    tx: Tx,
    departmentCode: string | undefined,
  ): Promise<string | null> {
    const code = departmentCode?.trim();
    if (!code) return null;

    const dept = await tx.department.findFirst({
      where: { code, isActive: true },
      select: { id: true },
    });
    if (!dept) {
      throw new BadRequestException(`Unknown department code: ${code}`);
    }
    return dept.id;
  }

  private async replaceResponses(
    tx: Tx,
    submissionId: string,
    payload: Record<string, unknown>,
    fields: FieldForMapping[],
    actorId: string,
  ): Promise<void> {
    await tx.formSubmissionResponse.deleteMany({
      where: { submissionId },
    });

    const rows = mapPayloadToResponseRows(fields, payload, actorId);
    if (!rows.length) return;

    await tx.formSubmissionResponse.createMany({
      data: rows.map((row) => ({
        ...row,
        submissionId,
      })),
    });
  }

  private async loadTemplateFields(
    tx: Tx,
    formTemplateId: string,
    requireActive = true,
  ): Promise<FieldForMapping[]> {
    const template = await tx.formTemplate.findFirst({
      where: {
        id: formTemplateId,
        ...(requireActive ? { isActive: true } : {}),
      },
      select: {
        id: true,
        fields: {
          where: { isActive: true },
          select: {
            id: true,
            type: true,
            fieldKey: true,
            label: true,
            currencyCode: true,
            businessLogic: true,
            inputOptions: {
              where: { isActive: true },
              select: { id: true, optionValue: true },
            },
          },
        },
      },
    });

    if (!template) {
      throw new NotFoundException('Form template not found');
    }

    return template.fields;
  }

  /** Persist `fileAttachments`; on submit with MSA needed, also generate the PDF. */
  private async persistAttachmentsAndMaybeGenerateMsa(
    tx: Tx,
    submissionId: string,
    dto: SaveFormSubmissionRequestDto,
    fields: FieldForMapping[],
    actorId: string,
    isSubmit: boolean,
  ): Promise<void> {
    await persistFormSubmissionAttachmentsAndMaybeGenerateMsa({
      tx,
      db: this.db,
      submissionId,
      dto,
      fields,
      actorId,
      isSubmit,
    });
  }

  private async findActiveSubmission(id: string) {
    const submission = await this.db.formSubmission.findFirst({
      where: { id, isActive: true },
      select: { id: true, status: true },
    });
    if (!submission) {
      throw new NotFoundException('Form submission not found');
    }
    return submission;
  }

  private assertCanDelete(status: string): void {
    if (
      status !== FORM_SUBMISSION_STATUS.DRAFT &&
      status !== FORM_SUBMISSION_STATUS.REJECTED
    ) {
      throw new BadRequestException(
        'Only draft or rejected submissions can be deleted',
      );
    }
  }

  private validateSaveRequest(dto: SaveFormSubmissionRequestDto): void {
    if (!dto.formTemplateId?.trim()) {
      throw new BadRequestException('formTemplateId is required');
    }
    if (dto.payload == null || typeof dto.payload !== 'object') {
      throw new BadRequestException('payload is required');
    }
  }

  private resolveActorId(session: UserSession): Promise<string> {
    return resolveActorProfileId(this.db, session);
  }

  private async resolveActorDepartmentId(
    actorId: string,
  ): Promise<string | null> {
    const mapping = await this.db.userMapping.findFirst({
      where: {
        userId: actorId,
        isActive: true,
      },
      orderBy: { effectiveFrom: 'desc' },
      select: { departmentId: true },
    });
    return mapping?.departmentId ?? null;
  }

  private toSaveResponse(
    submission: {
      id: string;
      formTemplateId: string;
      vendorId: string;
      status: string;
    },
    message: string,
  ): SaveFormSubmissionResponseDto {
    const response = new SaveFormSubmissionResponseDto();
    response.id = submission.id;
    response.formTemplateId = submission.formTemplateId;
    response.vendorId = submission.vendorId;
    response.status = submission.status;
    response.message = message;
    return response;
  }

  private async assertTabPermission(
    session: UserSession,
    tabType: string,
  ): Promise<void> {
    const profileId = await resolveActorProfileId(this.db, session);
    const { permissions } =
      await this.actorPermissions.resolveForProfile(profileId);
    if (permissions.includes(tabType)) return;
    throw new ForbiddenException('No permission for this contract tab');
  }

  private toDateOnly(value: Date | null): string | null {
    return value ? value.toISOString().slice(0, 10) : null;
  }

  private async queryListView(
    viewFn: ListViewFunctionName,
    args: {
      email: string;
      formTemplateId: string | null;
      formTemplateVersion: number | null;
      contractStartDate: string | null;
      contractEndDate: string | null;
      budgetCurrency: string | null;
      budgetValue: string | null;
      budgetMin: string | null;
      budgetMax: string | null;
      organisationName: string | null;
      departmentName: string | null;
      limit: number;
      sqlOffset: number;
    },
  ): Promise<MyRequestSummaryRow[]> {
    // Allowlisted function names only. Each function filters and pages itself
    // and returns "_total" on every row of the page.
    const pageNumber = Math.floor(args.sqlOffset / args.limit) + 1;

    switch (viewFn) {
      case LIST_VIEW_FUNCTION.MY_REQUEST_SUMMARY:
        return this.db.$queryRaw<MyRequestSummaryRow[]>`
          SELECT s.*
          FROM reports.get_my_request_submissions_summary_by_email(
            ${args.email}::varchar,
            ${args.formTemplateId}::uuid,
            ${args.formTemplateVersion}::int,
            ${args.contractStartDate}::date,
            ${args.contractEndDate}::date,
            ${args.budgetCurrency}::varchar,
            ${args.budgetValue}::numeric,
            ${args.organisationName}::varchar,
            ${args.departmentName}::varchar,
            ${args.budgetMin}::numeric,
            ${args.budgetMax}::numeric,
            ${pageNumber}::int,
            ${args.limit}::int
          ) s
        `;

      case LIST_VIEW_FUNCTION.PENDING_APPROVAL:
        return this.db.$queryRaw<MyRequestSummaryRow[]>`
          SELECT s.*
          FROM reports.get_pending_approval_submissions_by_email(
            ${args.email}::varchar,
            ${args.formTemplateId}::uuid,
            ${args.formTemplateVersion}::int,
            ${args.contractStartDate}::date,
            ${args.contractEndDate}::date,
            ${args.budgetCurrency}::varchar,
            ${args.budgetValue}::numeric,
            ${args.organisationName}::varchar,
            ${args.departmentName}::varchar,
            ${args.budgetMin}::numeric,
            ${args.budgetMax}::numeric,
            ${pageNumber}::int,
            ${args.limit}::int
          ) s
        `;

      case LIST_VIEW_FUNCTION.TEAM_REQUEST_SUMMARY:
        return this.db.$queryRaw<MyRequestSummaryRow[]>`
          SELECT s.*
          FROM reports.get_team_request_submissions_summary_by_email(
            ${args.email}::varchar,
            ${args.formTemplateId}::uuid,
            ${args.formTemplateVersion}::int,
            ${args.contractStartDate}::date,
            ${args.contractEndDate}::date,
            ${args.budgetCurrency}::varchar,
            ${args.budgetValue}::numeric,
            ${args.organisationName}::varchar,
            ${args.departmentName}::varchar,
            ${args.budgetMin}::numeric,
            ${args.budgetMax}::numeric,
            ${pageNumber}::int,
            ${args.limit}::int
          ) s
        `;

      case LIST_VIEW_FUNCTION.APPROVED_REQUEST_SUMMARY:
        return this.db.$queryRaw<MyRequestSummaryRow[]>`
          SELECT s.*
          FROM reports.get_approved_request_submissions_summary_by_email(
            ${args.email}::varchar,
            ${args.formTemplateId}::uuid,
            ${args.formTemplateVersion}::int,
            ${args.contractStartDate}::date,
            ${args.contractEndDate}::date,
            ${args.budgetCurrency}::varchar,
            ${args.budgetValue}::numeric,
            ${args.organisationName}::varchar,
            ${args.departmentName}::varchar,
            ${args.budgetMin}::numeric,
            ${args.budgetMax}::numeric,
            ${pageNumber}::int,
            ${args.limit}::int
          ) s
        `;

      case LIST_VIEW_FUNCTION.ESIGN_INITIATED:
        return this.db.$queryRaw<MyRequestSummaryRow[]>`
          SELECT s.*
          FROM reports.get_esign_initiated_submissions_summary_by_email(
            ${args.email}::varchar,
            ${args.contractStartDate}::date,
            ${args.contractEndDate}::date,
            ${args.budgetCurrency}::varchar,
            ${args.budgetValue}::numeric,
            ${args.organisationName}::varchar,
            ${args.departmentName}::varchar,
            ${args.budgetMin}::numeric,
            ${args.budgetMax}::numeric,
            ${pageNumber}::int,
            ${args.limit}::int
          ) s
        `;

      default: {
        const _exhaustive: never = viewFn;
        throw new BadRequestException(`Unsupported list view: ${_exhaustive}`);
      }
    }
  }

  private toListItemDto(row: MyRequestSummaryRow): ListFormSubmissionItemResponseDto {
    const item = new ListFormSubmissionItemResponseDto();
    item.submissionId = row.submissionId;
    item.formSubmissionsCode = row.formSubmissionsCode?.trim() || null;
    item.contractName = null;
    item.formTemplateId = row.formTemplateId;
    item.formTemplateTitle = row.formTemplateTitle;
    item.formTemplateCode = row.formTemplateCode;
    item.formTemplateVersion = row.formTemplateVersion;
    item.formTypeId = row.formTypeId;
    item.formTypeName = row.formTypeName;
    item.formTypeCode = row.formTypeCode;
    item.submissionStatus = row.submissionStatus;
    item.vendorId = row.vendorId;
    item.vendorName = row.vendorName;
    item.vendorCode = row.vendorCode;
    item.departmentId = row.departmentId;
    item.departmentName = row.departmentName;
    item.departmentCode = row.departmentCode;
    item.formSubmittedBy = row.formSubmittedBy;
    item.formSubmittedByEmail = row.formSubmittedByEmail;
    item.formSubmittedAt = row.formSubmittedAt
      ? new Date(row.formSubmittedAt).toISOString()
      : null;
    item.contractStartDate = this.toDateOnly(
      row.contractStartDate ? new Date(row.contractStartDate) : null,
    );
    item.contractEndDate = this.toDateOnly(
      row.contractEndDate ? new Date(row.contractEndDate) : null,
    );
    item.budgetCurrency = row.budgetCurrency;
    item.budgetValue =
      row.budgetValue == null ? null : String(row.budgetValue);
    item.fieldCount = Number(row.fieldCount ?? 0);
    item.formTemplateFieldCount = Number(row.formTemplateFieldCount ?? 0);
    item.formFields = normalizeFormFields(row.formFields);
    item.roleName = row.roleName ?? null;
    return item;
  }

  private toResponseItemDto(r: {
    id: string;
    fieldId: string;
    optionValueRef: string | null;
    valueText: string | null;
    valueNum: number | null;
    valueBool: boolean | null;
    valueDate: Date | null;
    valueTs: Date | null;
    dateFrom: Date | null;
    dateTo: Date | null;
    dialCode: string | null;
    phoneNumber: string | null;
    currencyCode: string | null;
    valueAttachmentId?: string | null;
  }): FormSubmissionResponseItemDto {
    const item = new FormSubmissionResponseItemDto();
    item.id = r.id;
    item.fieldId = r.fieldId;
    item.optionValueRef = r.optionValueRef;
    item.valueText = r.valueText;
    item.valueNum = r.valueNum;
    item.valueBool = r.valueBool;
    item.valueDate = this.toDateOnly(r.valueDate);
    item.valueTs = r.valueTs ? r.valueTs.toISOString() : null;
    item.dateFrom = this.toDateOnly(r.dateFrom);
    item.dateTo = this.toDateOnly(r.dateTo);
    item.dialCode = r.dialCode;
    item.phoneNumber = r.phoneNumber;
    item.currencyCode = r.currencyCode;
    item.valueAttachmentId = r.valueAttachmentId ?? null;
    return item;
  }
}

type MyRequestSummaryRow = {
  submissionId: string;
  formSubmissionsCode?: string | null;
  formTemplateId: string;
  formTemplateTitle: string | null;
  formTemplateCode: string | null;
  formTemplateVersion: number | null;
  formTypeId: string | null;
  formTypeName: string | null;
  formTypeCode: string | null;
  submissionStatus: string;
  vendorId: string | null;
  vendorName: string | null;
  vendorCode: string | null;
  departmentId: string | null;
  departmentName: string | null;
  departmentCode: string | null;
  formSubmittedBy: string | null;
  formSubmittedByEmail: string | null;
  formSubmittedAt: Date | string | null;
  contractStartDate: Date | string | null;
  contractEndDate: Date | string | null;
  budgetCurrency: string | null;
  budgetValue: Prisma.Decimal | string | number | null;
  fieldCount: number | bigint;
  formTemplateFieldCount: number | bigint;
  formFields: unknown;
  roleName?: string | null;
  _total: number;
};

function optionalTrim(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function parseListInt(
  value: string | number | undefined,
  fallback: number,
): number {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    throw new BadRequestException('limit and offset must be integers');
  }
  return n;
}

function optionalUuid(value: string | undefined): string | null {
  const trimmed = optionalTrim(value);
  if (!trimmed) return null;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      trimmed,
    )
  ) {
    throw new BadRequestException('formTemplateId must be a UUID');
  }
  return trimmed;
}

function optionalInt(value: string | undefined): number | null {
  const trimmed = optionalTrim(value);
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isInteger(n)) {
    throw new BadRequestException('formTemplateVersion must be an integer');
  }
  return n;
}

function optionalDecimal(value: string | undefined): string | null {
  const trimmed = optionalTrim(value);
  if (!trimmed) return null;
  if (!Number.isFinite(Number(trimmed))) {
    throw new BadRequestException('budgetValue must be a number');
  }
  return trimmed;
}

function optionalDate(value: string | undefined): string | null {
  const trimmed = optionalTrim(value);
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new BadRequestException('Dates must be YYYY-MM-DD');
  }
  return trimmed;
}

function normalizeFormFields(
  value: unknown,
): ListFormSubmissionFormFieldDto[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    const field = new ListFormSubmissionFormFieldDto();
    const row = entry as { fieldName?: unknown; fieldValue?: unknown };
    field.fieldName =
      row.fieldName == null ? null : String(row.fieldName);
    field.fieldValue =
      row.fieldValue == null ? null : String(row.fieldValue);
    return field;
  });
}
