import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma, PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { allocateModuleCode } from '../configurations/configurations.service.js';
import {
  assemblePayloadFromResponses,
  mapPayloadToResponseRows,
  type FieldForMapping,
  type ResponseCreateRow,
} from '../form-submissions/form-submissions.value.mapper.js';
import {
  assertOwnedFileKey,
  getObjectBytes,
} from '../common/s3-presign.helper.js';
import {
  ATTACHMENT_KIND,
  ATTACHMENT_SOURCE_FORM_SUBMISSION,
  mapAttachmentsWithDownloadUrls,
  planAttachmentReuse,
} from '../form-submissions/file-attachments.helper.js';
import {
  CreateProposalRequestDto,
  SaveProposalRequestDto,
} from './dto/proposals.dto.js';
import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from '../rfp/rfp-status.js';
import {
  PROPOSAL_STATUS,
  type ProposalStatus,
} from '../proposal-evaluation/proposal-evaluation.constants.js';
import { canVendorResubmitAfterClarification } from '../proposal-evaluation/proposal-status.helpers.js';
import { VENDOR_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { buildProposalDeclinedNotificationContext } from '../welcome-notifications/build-proposal-declined-notification-context.js';
import { buildProposalWithdrawnNotificationContext } from '../welcome-notifications/build-proposal-withdrawn-notification-context.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { DocumentProcessingQueue } from '../documents/document-processing.queue.js';
import {
  canAskVendorClarification,
  canDeclineInvitation,
  canEditProposal,
  canMarkInvitationViewed,
  canWithdrawProposal,
  isOpenForProposalActions,
} from './vendor-invitation.helpers.js';
import { collectPayloadFiles } from './proposal-payload-files.js';
import { mapProposalSubmissionColumns } from './proposal-submission.mapper.js';
import { buildProposalWorkflowSteps } from './proposal-workflow-steps.js';
import { markProposalEvaluationWithdrawn } from '../proposal-evaluation/evaluation-level-sync.js';
import {
  createProposalAttachmentsArchive,
  proposalAttachmentsZipFileName,
  type ProposalAttachmentZipEntry,
} from './proposal-attachments-zip.js';
import { toUtcDateOnly } from '../common/dates/utc-date-only.js';
import {
  internalProposalSearchWhere,
  matchesProposalSearch,
  pageSlice,
  vendorProposalRows,
  type ProposalListPaging,
} from './proposal-list-page.js';

type ActorScope = {
  actorId: string;
  isVendor: boolean;
  vendorOrganisationId: string | null;
};

type ProposalAttachmentZipFile = {
  sourceFolder: string;
  categoryName: string | null;
  fileName: string | null;
  fileKey: string;
};

const PROPOSAL_RFP_LIST_STATUSES = [
  RFP_STATUS.OPEN,
  RFP_STATUS.CLOSED,
  RFP_STATUS.UNDER_EVALUATION,
  RFP_STATUS.AWARDED,
] as const;

function parseDateOnly(input?: string | null): Date | null {
  const value = input?.trim();
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(`Invalid date: ${input}`);
  }
  return parsed;
}

function parseSaveStatus(
  status?: string | null,
): typeof PROPOSAL_STATUS.DRAFT | typeof PROPOSAL_STATUS.SUBMITTED {
  const value = status?.trim().toLowerCase() || PROPOSAL_STATUS.DRAFT;
  if (value === PROPOSAL_STATUS.DRAFT) return PROPOSAL_STATUS.DRAFT;
  if (value === 'submit' || value === PROPOSAL_STATUS.SUBMITTED) {
    return PROPOSAL_STATUS.SUBMITTED;
  }
  throw new BadRequestException('status must be draft or submit');
}

@Injectable()
export class ProposalsService {
  private readonly logger = new Logger(ProposalsService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly documentProcessing: DocumentProcessingQueue,
  ) {}

  private async resolveActorScope(actorId: string): Promise<ActorScope> {
    const organisation = await this.db.organisations.findFirst({
      where: { linkedUserProfileId: actorId, isActive: true },
      select: { id: true },
    });
    return {
      actorId,
      isVendor: Boolean(organisation),
      vendorOrganisationId: organisation?.id ?? null,
    };
  }

  private async assertVendorScope(actorId: string): Promise<ActorScope> {
    const scope = await this.resolveActorScope(actorId);
    if (!scope.isVendor || !scope.vendorOrganisationId) {
      throw new ForbiddenException('Only vendor users can modify proposals.');
    }
    return scope;
  }

  private async markInvitationViewed(
    db: PrismaService | Prisma.TransactionClient,
    rfpSubmissionId: string,
    vendorId: string,
    actorId: string,
  ): Promise<boolean> {
    const now = new Date();
    const updated = await db.rfpVendorInvitations.updateMany({
      where: {
        rfpSubmissionId,
        vendorId,
        isActive: true,
        status: RFP_VENDOR_INVITATION_STATUS.INVITED,
      },
      data: {
        status: RFP_VENDOR_INVITATION_STATUS.VIEWED,
        viewedAt: now,
        updatedBy: actorId,
        updatedAt: now,
      },
    });
    return updated.count > 0;
  }

  private assertInvitationAllowsSubmission(
    status: string | null | undefined,
  ): void {
    const value = status?.trim().toLowerCase() ?? '';
    if (value === RFP_VENDOR_INVITATION_STATUS.DECLINED) {
      throw new ForbiddenException('You declined this RFP invitation.');
    }
    if (value === RFP_VENDOR_INVITATION_STATUS.EXPIRED) {
      throw new ForbiddenException('This RFP invitation has expired.');
    }
  }

  private invitationFlags(
    invitation: { status: string | null } | null | undefined,
    rfp: {
      rfpStatus: string | null;
      submissionStartDate: Date | null;
      submissionDeadline: Date | null;
      evaluationStartDate: Date | null;
    } | null,
    proposalStatus?: string | null,
  ) {
    return {
      invitationStatus: invitation?.status ?? null,
      canDecline: canDeclineInvitation(rfp, proposalStatus),
      canEdit: canEditProposal(proposalStatus, rfp),
      canWithdraw: canWithdrawProposal(proposalStatus, rfp),
      canAskVendorClarification: canAskVendorClarification(rfp, proposalStatus),
    };
  }

  private async loadExistingProposalId(
    vendorId: string,
    rfpSubmissionId: string,
  ): Promise<string | null> {
    const row = await this.db.proposalSubmissions.findFirst({
      where: { isActive: true, vendorId, rfpSubmissionId },
      select: { id: true },
    });
    return row?.id ?? null;
  }

  private ensureOpenAndEditableWindow(rfp: {
    rfpStatus: string | null;
    submissionDeadline: Date | null;
    submissionStartDate: Date | null;
  }): void {
    if (!isOpenForProposalActions(rfp)) {
      throw new BadRequestException(
        'RFP is not open for proposal submissions.',
      );
    }
  }

  private async loadTemplateFields(
    db: PrismaService | Prisma.TransactionClient,
    formTemplateId: string,
    requirePublished = true,
    expectedFormType: 'proposals' | 'rfp' = 'proposals',
  ): Promise<FieldForMapping[]> {
    const template = await db.formTemplate.findFirst({
      where: {
        id: formTemplateId,
        ...(requirePublished ? { isActive: true } : {}),
      },
      select: {
        id: true,
        status: true,
        formType: { select: { code: true } },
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
    if (template.formType?.code !== expectedFormType) {
      throw new BadRequestException(
        expectedFormType === 'rfp'
          ? 'Form template is not an RFP form'
          : 'Form template is not a proposal form',
      );
    }
    if (requirePublished && template.status !== 'published') {
      throw new BadRequestException('Form template is not published');
    }
    return template.fields;
  }

  private async resolvePublishedProposalTemplateId(
    db: PrismaService | Prisma.TransactionClient,
  ): Promise<string> {
    const template = await db.formTemplate.findFirst({
      where: {
        isActive: true,
        status: 'published',
        formType: { code: 'proposals' },
      },
      select: { id: true },
      orderBy: { updatedAt: 'desc' },
    });
    if (!template) {
      throw new BadRequestException(
        'Publish a proposal form template before creating a proposal.',
      );
    }
    return template.id;
  }

  private async persistMappedResponses(
    tx: Prisma.TransactionClient,
    proposalSubmissionId: string,
    actorId: string,
    rows: ResponseCreateRow[],
  ): Promise<void> {
    await tx.proposalSubmissionResponses.deleteMany({
      where: { proposalSubmissionId },
    });
    if (rows.length === 0) return;
    const now = new Date();
    await tx.proposalSubmissionResponses.createMany({
      data: rows.map((row) => ({
        proposalSubmissionId,
        fieldId: row.fieldId,
        optionValueRef: row.optionValueRef ?? null,
        lookupOptionRef: row.lookupOptionRef ?? null,
        valueText: row.valueText ?? null,
        valueNum: row.valueNum ?? null,
        valueBool: row.valueBool ?? null,
        valueDate: row.valueDate ?? null,
        valueTs: row.valueTs ?? null,
        dateFrom: row.dateFrom ?? null,
        dateTo: row.dateTo ?? null,
        dialCode: row.dialCode ?? null,
        phoneNumber: row.phoneNumber ?? null,
        currencyCode: row.currencyCode ?? null,
        valueAttachmentId: row.valueAttachmentId ?? null,
        createdBy: actorId,
        updatedBy: actorId,
        createdAt: now,
        updatedAt: now,
      })),
    });
  }

  private async persistPayload(
    tx: Prisma.TransactionClient,
    proposalSubmissionId: string,
    proposalTemplateId: string,
    actorId: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    if (
      payload == null ||
      typeof payload !== 'object' ||
      Array.isArray(payload)
    ) {
      throw new BadRequestException('payload must be an object');
    }
    // Bound RFP proposalTemplateId may be inactive after a newer form is published.
    const fields = await this.loadTemplateFields(
      tx,
      proposalTemplateId,
      false,
    );
    const rows = mapPayloadToResponseRows(fields, payload, actorId);
    await this.persistMappedResponses(tx, proposalSubmissionId, actorId, rows);
    const idsByKey = await this.replaceProposalDocuments(
      tx,
      proposalSubmissionId,
      fields,
      payload,
      actorId,
    );
    await this.linkProposalFileResponses(
      tx,
      proposalSubmissionId,
      fields,
      idsByKey,
      actorId,
    );
  }

  private async replaceProposalDocuments(
    tx: Prisma.TransactionClient,
    proposalSubmissionId: string,
    fields: FieldForMapping[],
    payload: Record<string, unknown>,
    actorId: string,
  ): Promise<Map<string, string[]>> {
    const files = collectPayloadFiles(fields, payload);
    const idsByKey = new Map<string, string[]>();
    const now = new Date();

    await tx.proposalDocuments.deleteMany({
      where: { proposalSubmissionId },
    });

    const writes = files.map((file) => ({
      kind: ATTACHMENT_KIND.field,
      fieldKey: file.fieldKey,
      fileKey: assertOwnedFileKey(file.fileKey),
      originalFileName: file.originalFileName,
      fileType: file.contentType,
      sizeInBytes: file.sizeBytes,
    }));

    const existing = await tx.fileAttachments.findMany({
      where: {
        sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
        sourceId: proposalSubmissionId,
        kind: ATTACHMENT_KIND.field,
        isActive: true,
      },
      select: { id: true, kind: true, fieldKey: true, fileKey: true },
    });

    const { ordered, deactivateIds } = planAttachmentReuse(existing, writes);

    if (deactivateIds.length) {
      await tx.fileAttachments.updateMany({
        where: { id: { in: deactivateIds } },
        data: { isActive: false, updatedBy: actorId, updatedAt: now },
      });
    }

    for (const step of ordered) {
      let attachmentId: string;
      if (step.action === 'reuse') {
        attachmentId = step.id;
      } else {
        const inserted = await tx.fileAttachments.create({
          data: {
            sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
            sourceId: proposalSubmissionId,
            kind: ATTACHMENT_KIND.field,
            fieldKey: step.row.fieldKey,
            fileKey: step.row.fileKey,
            originalFileName: step.row.originalFileName,
            fileType: step.row.fileType,
            sizeInBytes:
              step.row.sizeInBytes == null
                ? null
                : BigInt(Math.trunc(Number(step.row.sizeInBytes))),
            createdBy: actorId,
            updatedBy: actorId,
          },
          select: { id: true },
        });
        attachmentId = inserted.id;
      }

      const fieldKey = step.row.fieldKey;
      const list = idsByKey.get(fieldKey) ?? [];
      list.push(attachmentId);
      idsByKey.set(fieldKey, list);

      await tx.proposalDocuments.create({
        data: {
          proposalSubmissionId,
          documentName: (
            step.row.originalFileName ||
            fieldKey ||
            'document'
          ).slice(0, 255),
          documentType: fieldKey.slice(0, 50),
          fileId: attachmentId,
          uploadedBy: actorId,
          createdBy: actorId,
          updatedBy: actorId,
        },
      });
    }
    return idsByKey;
  }

  private async linkProposalFileResponses(
    tx: Prisma.TransactionClient,
    proposalSubmissionId: string,
    fields: FieldForMapping[],
    idsByKey: Map<string, string[]>,
    actorId: string,
  ): Promise<void> {
    if (!idsByKey.size) return;
    const now = new Date();
    for (const field of fields) {
      if (field.type !== 'file') continue;
      const key = field.fieldKey?.trim() || field.id;
      const ids = idsByKey.get(key);
      if (!ids?.length) continue;
      await tx.proposalSubmissionResponses.updateMany({
        where: { proposalSubmissionId, fieldId: field.id },
        data: {
          valueAttachmentId: ids[0],
          valueText: JSON.stringify(ids),
          updatedBy: actorId,
          updatedAt: now,
        },
      });
    }
  }

  private async loadProposalDocuments(proposalId: string) {
    const docs = await this.db.proposalDocuments.findMany({
      where: { proposalSubmissionId: proposalId, isActive: true },
      orderBy: { uploadedAt: 'asc' },
      select: {
        id: true,
        documentName: true,
        documentType: true,
        fileAttachments: {
          select: {
            id: true,
            kind: true,
            fieldKey: true,
            fileKey: true,
            originalFileName: true,
            fileType: true,
            sizeInBytes: true,
          },
        },
      },
    });
    const withUrls = await mapAttachmentsWithDownloadUrls(
      docs.map((d) => ({
        id: d.fileAttachments.id,
        kind: d.fileAttachments.kind,
        fieldKey: d.fileAttachments.fieldKey,
        fileKey: d.fileAttachments.fileKey,
        originalFileName: d.fileAttachments.originalFileName ?? d.documentName,
        fileType: d.fileAttachments.fileType,
        sizeInBytes: d.fileAttachments.sizeInBytes,
      })),
    );
    return {
      attachments: withUrls,
      documents: withUrls.map((a, i) => ({
        id: docs[i]!.id,
        kind: a.kind,
        fieldKey: a.fieldKey ?? docs[i]!.documentType,
        originalFileName: a.originalFileName ?? docs[i]!.documentName,
        downloadUrl: a.downloadUrl,
      })),
    };
  }

  private async loadRfpFormAttachments(rfpSubmissionId: string | null) {
    if (!rfpSubmissionId) {
      return { attachments: [], rfpAttachments: [] };
    }
    const docs = await this.db.rfpDocuments.findMany({
      where: { rfpSubmissionId, isActive: true },
      orderBy: { displayOrder: 'asc' },
      select: {
        documentName: true,
        documentType: true,
        fileAttachments: {
          select: {
            id: true,
            kind: true,
            fieldKey: true,
            fileKey: true,
            originalFileName: true,
            fileType: true,
            sizeInBytes: true,
          },
        },
      },
    });
    const rows = docs.map((d) => ({
      id: d.fileAttachments.id,
      kind: d.fileAttachments.kind,
      fieldKey: d.fileAttachments.fieldKey ?? d.documentType,
      fileKey: d.fileAttachments.fileKey,
      originalFileName:
        d.fileAttachments.originalFileName?.trim() || d.documentName,
      fileType: d.fileAttachments.fileType,
      sizeInBytes: d.fileAttachments.sizeInBytes,
    }));
    const attachments = await mapAttachmentsWithDownloadUrls(rows);
    return {
      attachments,
      rfpAttachments: attachments.map((a) => ({
        id: a.id,
        kind: a.kind,
        fieldKey: a.fieldKey,
        originalFileName: a.originalFileName,
        downloadUrl: a.downloadUrl,
      })),
    };
  }

  private async loadProposalAttachmentZipFiles(proposal: {
    id: string;
    rfpSubmissionId: string | null;
    vendorId: string | null;
  }): Promise<ProposalAttachmentZipFile[]> {
    const files: ProposalAttachmentZipFile[] = [];
    const [
      rfpDocs,
      proposalDocs,
      vendorClarificationDocs,
      proposalClarificationDocs,
    ] = await Promise.all([
      proposal.rfpSubmissionId
        ? this.db.rfpDocuments.findMany({
            where: {
              rfpSubmissionId: proposal.rfpSubmissionId,
              isActive: true,
            },
            orderBy: { displayOrder: 'asc' },
            select: {
              documentName: true,
              documentType: true,
              fileAttachments: {
                select: {
                  originalFileName: true,
                  fileKey: true,
                },
              },
            },
          })
        : Promise.resolve([]),
      this.db.proposalDocuments.findMany({
        where: {
          proposalSubmissionId: proposal.id,
          isActive: true,
        },
        orderBy: { uploadedAt: 'asc' },
        select: {
          documentName: true,
          documentType: true,
          fileAttachments: {
            select: {
              originalFileName: true,
              fileKey: true,
            },
          },
        },
      }),
      proposal.rfpSubmissionId
        ? this.db.rfpVendorQuestionDocuments.findMany({
            where: {
              isActive: true,
              rfpVendorQuestions: {
                rfpSubmissionId: proposal.rfpSubmissionId,
                ...(proposal.vendorId ? { vendorId: proposal.vendorId } : {}),
                isActive: true,
              },
            },
            orderBy: { uploadedAt: 'asc' },
            include: {
              fileAttachments: {
                select: {
                  originalFileName: true,
                  fileKey: true,
                },
              },
              documentCategories: {
                select: { name: true },
              },
            },
          })
        : Promise.resolve([]),
      this.db.proposalClarificationDocuments.findMany({
        where: {
          isActive: true,
          proposalClarifications: {
            proposalSubmissionId: proposal.id,
          },
        },
        orderBy: { uploadedAt: 'asc' },
        include: {
          fileAttachments: {
            select: {
              originalFileName: true,
              fileKey: true,
            },
          },
          documentCategories: {
            select: { name: true },
          },
        },
      }),
    ]);

    for (const doc of rfpDocs) {
      files.push({
        sourceFolder: 'RFP Documents',
        categoryName: doc.documentType,
        fileName: doc.fileAttachments.originalFileName ?? doc.documentName,
        fileKey: doc.fileAttachments.fileKey,
      });
    }
    for (const doc of proposalDocs) {
      files.push({
        sourceFolder: 'Proposal Documents',
        categoryName: doc.documentType,
        fileName: doc.fileAttachments.originalFileName ?? doc.documentName,
        fileKey: doc.fileAttachments.fileKey,
      });
    }
    for (const doc of [
      ...vendorClarificationDocs,
      ...proposalClarificationDocs,
    ]) {
      files.push({
        sourceFolder: 'Clarification Documents',
        categoryName: doc.documentCategories?.name ?? null,
        fileName: doc.fileAttachments.originalFileName,
        fileKey: doc.fileAttachments.fileKey,
      });
    }
    return files.filter((file) => Boolean(file.fileKey?.trim()));
  }

  async createAttachmentsZip(actorId: string, id: string) {
    const scope = await this.resolveActorScope(actorId);
    const proposal = await this.db.proposalSubmissions.findFirst({
      where: {
        id,
        isActive: true,
        ...(scope.isVendor ? { vendorId: scope.vendorOrganisationId! } : {}),
      },
      select: {
        id: true,
        proposalCode: true,
        rfpSubmissionId: true,
        vendorId: true,
      },
    });
    if (!proposal) {
      throw new NotFoundException('Proposal not found');
    }

    const files = await this.loadProposalAttachmentZipFiles(proposal);
    if (!files.length) {
      throw new NotFoundException('No proposal attachments found');
    }

    const entries: ProposalAttachmentZipEntry[] = await Promise.all(
      files.map(async (file) => ({
        sourceFolder: file.sourceFolder,
        categoryName: file.categoryName,
        fileName: file.fileName,
        body: await getObjectBytes(file.fileKey),
      })),
    );

    return {
      fileName: proposalAttachmentsZipFileName({
        proposalCode: proposal.proposalCode,
        proposalId: proposal.id,
      }),
      stream: createProposalAttachmentsArchive(entries),
    };
  }

  private getPricingCriteriaToggle(
    dto: SaveProposalRequestDto,
  ): boolean | undefined {
    if (typeof dto.showPricingCriteria === 'boolean') {
      return dto.showPricingCriteria;
    }
    const raw = dto.payload?.include_pricing_criteria;
    if (raw === true || raw === 'true') return true;
    if (raw === false || raw === 'false') return false;
    return undefined;
  }

  private async upsertResponses(
    tx: Prisma.TransactionClient,
    proposalSubmissionId: string,
    proposalTemplateId: string,
    actorId: string,
    dto: Pick<SaveProposalRequestDto, 'payload' | 'responses'>,
  ): Promise<void> {
    if (dto.payload !== undefined) {
      await this.persistPayload(
        tx,
        proposalSubmissionId,
        proposalTemplateId,
        actorId,
        dto.payload,
      );
      return;
    }
    const responses = dto.responses;
    if (!responses) return;
    if (!Array.isArray(responses)) {
      throw new BadRequestException('responses must be an array');
    }
    if (responses.length === 0) {
      await tx.proposalSubmissionResponses.deleteMany({
        where: { proposalSubmissionId },
      });
      return;
    }

    const fieldIds = [
      ...new Set(responses.map((row) => row.fieldId?.trim())),
    ].filter((id): id is string => Boolean(id));
    const validFields = await tx.formField.findMany({
      where: {
        id: { in: fieldIds },
        formTemplateId: proposalTemplateId,
        isActive: true,
      },
      select: { id: true },
    });
    const validSet = new Set(validFields.map((item) => item.id));
    const invalid = fieldIds.filter((id) => !validSet.has(id));
    if (invalid.length > 0) {
      throw new BadRequestException(
        `Invalid field ids for proposal template: ${invalid.join(', ')}`,
      );
    }

    await tx.proposalSubmissionResponses.deleteMany({
      where: { proposalSubmissionId },
    });

    const now = new Date();
    await tx.proposalSubmissionResponses.createMany({
      data: responses.map((row) => ({
        proposalSubmissionId,
        fieldId: row.fieldId,
        optionValueRef: row.optionValueRef ?? null,
        valueText: row.valueText ?? null,
        valueNum: row.valueNum ?? null,
        valueBool: row.valueBool ?? null,
        valueDate: parseDateOnly(row.valueDate),
        valueTs: row.valueTs ? new Date(row.valueTs) : null,
        dateFrom: parseDateOnly(row.dateFrom),
        dateTo: parseDateOnly(row.dateTo),
        dialCode: row.dialCode ?? null,
        phoneNumber: row.phoneNumber ?? null,
        currencyCode: row.currencyCode ?? null,
        valueAttachmentId: row.valueAttachmentId ?? null,
        lookupOptionRef: row.lookupOptionRef ?? null,
        createdBy: actorId,
        updatedBy: actorId,
        createdAt: now,
        updatedAt: now,
      })),
    });
  }

  async listRfpsForInternal() {
    return this.db.rfpSubmissions.findMany({
      where: {
        isActive: true,
        rfpStatus: { in: [...PROPOSAL_RFP_LIST_STATUSES] },
      },
      select: {
        id: true,
        rfpName: true,
        rfpNumber: true,
        rfpStatus: true,
        submissionStartDate: true,
        submissionDeadline: true,
        proposalTemplateId: true,
      },
      orderBy: [{ submissionStartDate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  /** List/dashboard columns only — omit large text (proposedSolution / withdrawReason). */
  private static readonly PROPOSAL_LIST_SELECT = {
    id: true,
    proposalCode: true,
    rfpSubmissionId: true,
    vendorId: true,
    proposalDate: true,
    currency: true,
    proposalSummary: true,
    proposalAmount: true,
    vendorRepresentativeName: true,
    vendorRepresentativeEmail: true,
    status: true,
    showPricingCriteria: true,
    submittedDate: true,
    withdrawDate: true,
    declinedDate: true,
    createdAt: true,
    updatedAt: true,
    organisations: {
      select: {
        organisationName: true,
        organisationCode: true,
      },
    },
  } as const;

  async list(
    actorId: string,
    rfpSubmissionId?: string,
    invitedOnly = false,
    paging: ProposalListPaging | null = null,
  ) {
    const scope = await this.resolveActorScope(actorId);
    const selectedRfpId = rfpSubmissionId?.trim() || null;
    const pageMeta = (total: number) =>
      paging ? { total, page: paging.page, pageSize: paging.pageSize } : {};

    if (invitedOnly && !scope.isVendor) {
      return {
        isVendor: false,
        rfps: [],
        proposals: [],
        ...pageMeta(0),
      };
    }

    if (!scope.isVendor) {
      const knownStatus = (Object.values(PROPOSAL_STATUS) as string[]).includes(
        paging?.status ?? '',
      );
      // Draft/open are vendor-only — internals never list or filter those stubs.
      const statusWhere: Prisma.proposalSubmissionsWhereInput = paging?.status
        ? knownStatus &&
          paging.status !== PROPOSAL_STATUS.DRAFT &&
          paging.status !== PROPOSAL_STATUS.OPEN
          ? { status: paging.status as ProposalStatus }
          : { id: { in: [] } }
        : {
            status: {
              notIn: [PROPOSAL_STATUS.OPEN, PROPOSAL_STATUS.DRAFT],
            },
          };
      const where: Prisma.proposalSubmissionsWhereInput = {
        isActive: true,
        ...(selectedRfpId ? { rfpSubmissionId: selectedRfpId } : {}),
        ...statusWhere,
        ...(paging?.search
          ? { AND: [internalProposalSearchWhere(paging.search)] }
          : {}),
      };
      const [rfps, total, proposals] = await Promise.all([
        this.listRfpsForInternal(),
        paging ? this.db.proposalSubmissions.count({ where }) : Promise.resolve(0),
        this.db.proposalSubmissions.findMany({
          where,
          ...(paging
            ? { skip: (paging.page - 1) * paging.pageSize, take: paging.pageSize }
            : {}),
          select: {
            ...ProposalsService.PROPOSAL_LIST_SELECT,
            rfpSubmissions: {
              select: {
                rfpName: true,
                rfpNumber: true,
                rfpStatus: true,
                rfpCategory: true,
                submissionStartDate: true,
                submissionDeadline: true,
                departments: { select: { name: true } },
                userProfiles_rfpSubmissions_createdByTouserProfiles: {
                  select: { firstName: true, lastName: true },
                },
              },
            },
          },
          orderBy: [{ updatedAt: 'desc' }],
        }),
      ]);
      return {
        isVendor: false,
        rfps,
        ...pageMeta(total),
        proposals: proposals.map((row) => ({
          ...row,
          rfpSubmissions: row.rfpSubmissions
            ? {
                ...row.rfpSubmissions,
                departmentName: row.rfpSubmissions.departments?.name ?? null,
                createdByName:
                  `${row.rfpSubmissions.userProfiles_rfpSubmissions_createdByTouserProfiles?.firstName ?? ''} ${row.rfpSubmissions.userProfiles_rfpSubmissions_createdByTouserProfiles?.lastName ?? ''}`.trim() ||
                  null,
              }
            : null,
        })),
      };
    }

    const vendorRfps = await this.db.rfpVendorInvitations.findMany({
      where: {
        vendorId: scope.vendorOrganisationId!,
        isActive: true,
        rfpSubmissions: {
          isActive: true,
          rfpStatus: { in: [...PROPOSAL_RFP_LIST_STATUSES] },
        },
      },
      select: {
        status: true,
        declineReason: true,
        rfpSubmissionId: true,
        rfpSubmissions: {
          select: {
            id: true,
            rfpName: true,
            rfpNumber: true,
            rfpStatus: true,
            rfpCategory: true,
            submissionStartDate: true,
            submissionDeadline: true,
            evaluationStartDate: true,
            proposalTemplateId: true,
            departments: { select: { name: true } },
            userProfiles_rfpSubmissions_createdByTouserProfiles: {
              select: { firstName: true, lastName: true },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });
    // One query for all vendor proposals — filter for selected RFP in memory
    // so invitation existingProposalId flags stay correct across RFPs.
    const allVendorProposals = await this.db.proposalSubmissions.findMany({
      where: {
        isActive: true,
        vendorId: scope.vendorOrganisationId!,
      },
      select: {
        ...ProposalsService.PROPOSAL_LIST_SELECT,
        rfpSubmissions: {
          select: {
            rfpName: true,
            rfpNumber: true,
            rfpStatus: true,
            submissionStartDate: true,
            submissionDeadline: true,
            evaluationStartDate: true,
            proposalTemplateId: true,
          },
        },
      },
      orderBy: [{ updatedAt: 'desc' }],
    });

    const existingByRfp = new Map(
      allVendorProposals
        .filter((row) => Boolean(row.rfpSubmissionId))
        .map(
          (row) =>
            [row.rfpSubmissionId!, { id: row.id, status: row.status }] as const,
        ),
    );

    const rfps = vendorRfps.map((row) => {
        const existing = existingByRfp.get(row.rfpSubmissions.id);
        const flags = this.invitationFlags(
          row,
          row.rfpSubmissions,
          existing?.status,
        );
        const created =
          row.rfpSubmissions
            .userProfiles_rfpSubmissions_createdByTouserProfiles;
        return {
          id: row.rfpSubmissions.id,
          rfpName: row.rfpSubmissions.rfpName,
          rfpNumber: row.rfpSubmissions.rfpNumber,
          rfpStatus: row.rfpSubmissions.rfpStatus,
          rfpCategory: row.rfpSubmissions.rfpCategory,
          departmentName: row.rfpSubmissions.departments?.name ?? null,
          createdByName:
            `${created?.firstName ?? ''} ${created?.lastName ?? ''}`.trim() ||
            null,
          submissionStartDate: row.rfpSubmissions.submissionStartDate,
          submissionDeadline: row.rfpSubmissions.submissionDeadline,
          evaluationStartDate: row.rfpSubmissions.evaluationStartDate,
          proposalTemplateId: row.rfpSubmissions.proposalTemplateId,
          existingProposalId: existing?.id ?? null,
          proposalStatus: existing?.status ?? null,
          declineReason: row.declineReason ?? null,
          ...flags,
        };
      });

    if (paging) {
      // ponytail: vendor rows merge invitations with proposals, so they page in memory;
      // fine for one vendor's invitations, move to SQL if a vendor ever has thousands.
      const rows = vendorProposalRows(rfps, allVendorProposals, selectedRfpId);
      const filtered = rows.filter(
        (row) =>
          (!paging.status || row.status === paging.status) &&
          (!paging.search || matchesProposalSearch(row, paging.search)),
      );
      return {
        isVendor: true,
        proposals: pageSlice(filtered, paging),
        ...pageMeta(filtered.length),
      };
    }

    return {
      isVendor: true,
      proposals: selectedRfpId
        ? allVendorProposals.filter((row) => row.rfpSubmissionId === selectedRfpId)
        : allVendorProposals,
    };
  }

  async openVendorRfp(actorId: string, rfpSubmissionId: string) {
    const scope = await this.assertVendorScope(actorId);
    const rfpId = rfpSubmissionId.trim();
    if (!rfpId) {
      throw new BadRequestException('rfpSubmissionId is required');
    }

    const invitation = await this.db.rfpVendorInvitations.findFirst({
      where: {
        rfpSubmissionId: rfpId,
        vendorId: scope.vendorOrganisationId!,
        isActive: true,
        rfpSubmissions: { isActive: true },
      },
      select: {
        status: true,
        rfpSubmissions: {
          select: {
            id: true,
            rfpName: true,
            rfpNumber: true,
            rfpStatus: true,
            submissionStartDate: true,
            submissionDeadline: true,
            evaluationStartDate: true,
            proposalTemplateId: true,
          },
        },
      },
    });
    if (!invitation?.rfpSubmissions) {
      throw new NotFoundException('RFP invitation not found');
    }

    if (canMarkInvitationViewed(invitation.status)) {
      await this.markInvitationViewed(
        this.db,
        rfpId,
        scope.vendorOrganisationId!,
        actorId,
      );
      invitation.status = RFP_VENDOR_INVITATION_STATUS.VIEWED;
    }

    const rfp = invitation.rfpSubmissions;
    const existingProposalId = await this.loadExistingProposalId(
      scope.vendorOrganisationId!,
      rfpId,
    );
    const existing = existingProposalId
      ? await this.db.proposalSubmissions.findFirst({
          where: { id: existingProposalId },
          select: { status: true },
        })
      : null;
    const flags = this.invitationFlags(invitation, rfp, existing?.status);

    return {
      rfpSubmissionId: rfp.id,
      rfpName: rfp.rfpName,
      rfpNumber: rfp.rfpNumber,
      rfpStatus: rfp.rfpStatus,
      submissionStartDate: rfp.submissionStartDate,
      submissionDeadline: rfp.submissionDeadline,
      evaluationStartDate: rfp.evaluationStartDate,
      proposalTemplateId: rfp.proposalTemplateId,
      existingProposalId,
      editable: flags.canEdit,
      ...flags,
    };
  }

  async declineInvitation(
    actorId: string,
    rfpSubmissionId: string,
    reason: string,
  ) {
    const scope = await this.assertVendorScope(actorId);
    const rfpId = rfpSubmissionId.trim();
    const declineReason = reason?.trim();
    if (!rfpId) {
      throw new BadRequestException('rfpSubmissionId is required');
    }
    if (!declineReason) {
      throw new BadRequestException('reason is required');
    }

    const invitation = await this.db.rfpVendorInvitations.findFirst({
      where: {
        rfpSubmissionId: rfpId,
        vendorId: scope.vendorOrganisationId!,
        isActive: true,
      },
      select: {
        id: true,
        status: true,
        organisations: {
          select: {
            organisationName: true,
            organisationCode: true,
          },
        },
        rfpSubmissions: {
          select: {
            id: true,
            rfpName: true,
            rfpNumber: true,
            rfpStatus: true,
            submissionStartDate: true,
            submissionDeadline: true,
            createdBy: true,
          },
        },
      },
    });
    if (!invitation?.rfpSubmissions) {
      throw new NotFoundException('RFP invitation not found');
    }
    const proposal = await this.db.proposalSubmissions.findFirst({
      where: {
        isActive: true,
        rfpSubmissionId: rfpId,
        vendorId: scope.vendorOrganisationId!,
      },
      select: { id: true, status: true },
    });
    if (!canDeclineInvitation(invitation.rfpSubmissions, proposal?.status)) {
      throw new BadRequestException('This RFP invitation cannot be declined.');
    }

    const now = new Date();
    await this.db.$transaction(async (tx) => {
      await tx.rfpVendorInvitations.update({
        where: { id: invitation.id },
        data: {
          status: RFP_VENDOR_INVITATION_STATUS.DECLINED,
          declinedAt: now,
          declineReason,
          updatedBy: actorId,
          updatedAt: now,
        },
      });
      if (proposal?.id) {
        await tx.proposalSubmissions.update({
          where: { id: proposal.id },
          data: {
            status: 'declined',
            declinedDate: toUtcDateOnly(now),
            updatedBy: actorId,
            updatedAt: now,
          },
        });
      }
    });

    await this.emitProposalDeclinedNotification(
      invitation.rfpSubmissions,
      invitation.organisations.organisationName,
      declineReason,
    );

    return {
      rfpSubmissionId: rfpId,
      invitationStatus: RFP_VENDOR_INVITATION_STATUS.DECLINED,
      proposalStatus: proposal?.id ? 'declined' : null,
      canDecline: false,
      declineReason,
      declinedAt: now,
    };
  }

  private async emitProposalDeclinedNotification(
    rfp: {
      id: string;
      rfpName: string | null;
      rfpNumber: string | null;
      submissionDeadline: Date | null;
      createdBy: string | null;
    },
    vendorName: string,
    declineReason: string,
  ): Promise<void> {
    const creator = rfp.createdBy
      ? await this.db.userProfile.findFirst({
          where: { id: rfp.createdBy, isActive: true },
          select: { email: true, firstName: true, lastName: true },
        })
      : null;
    const recipientEmail = creator?.email?.trim() ?? '';
    if (!recipientEmail) return;

    const recipientName =
      `${creator?.firstName ?? ''} ${creator?.lastName ?? ''}`.trim() ||
      recipientEmail;
    await emitWelcomeNotification(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      {
        templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.PROPOSAL_DECLINED,
        recipientEmails: [recipientEmail],
        context: buildProposalDeclinedNotificationContext({
          recipientName,
          vendorName,
          rfpName: rfp.rfpName ?? rfp.rfpNumber ?? 'RFP',
          rfpNumber: rfp.rfpNumber,
          declineReason,
          submissionDeadline: rfp.submissionDeadline,
        }),
        idempotencyKey: `proposal-declined:${rfp.id}:${vendorName}:${declineReason.slice(0, 32)}`,
      },
    );
  }

  private async emitProposalWithdrawnNotification(
    rfp: {
      id: string;
      rfpName: string | null;
      rfpNumber: string | null;
      createdBy: string | null;
    },
    vendorName: string,
    withdrawReason: string,
  ): Promise<void> {
    const creator = rfp.createdBy
      ? await this.db.userProfile.findFirst({
          where: { id: rfp.createdBy, isActive: true },
          select: { email: true, firstName: true, lastName: true },
        })
      : null;
    const recipientEmail = creator?.email?.trim() ?? '';
    if (!recipientEmail) return;

    const recipientName =
      `${creator?.firstName ?? ''} ${creator?.lastName ?? ''}`.trim() ||
      recipientEmail;

    await emitWelcomeNotification(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      {
        templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.PROPOSAL_WITHDRAWN,
        recipientEmails: [recipientEmail],
        context: buildProposalWithdrawnNotificationContext({
          recipientName,
          vendorName,
          rfpName: rfp.rfpName ?? rfp.rfpNumber ?? 'RFP',
          rfpNumber: rfp.rfpNumber,
          withdrawReason,
        }),
        idempotencyKey: `proposal-withdrawn:${rfp.id}:${vendorName}:${withdrawReason.slice(0, 32)}`,
      },
    );
  }

  async getById(actorId: string, id: string) {
    const scope = await this.resolveActorScope(actorId);
    const proposal = await this.db.proposalSubmissions.findFirst({
      where: {
        id,
        isActive: true,
        ...(scope.isVendor ? { vendorId: scope.vendorOrganisationId! } : {}),
      },
      include: {
        organisations: {
          select: {
            organisationName: true,
            organisationCode: true,
          },
        },
        rfpSubmissions: {
          select: {
            rfpName: true,
            rfpNumber: true,
            rfpStatus: true,
            rfpCategory: true,
            rfpTemplateId: true,
            description: true,
            scopeOfWork: true,
            submissionStartDate: true,
            submissionDeadline: true,
            evaluationStartDate: true,
            proposalTemplateId: true,
            departments: { select: { name: true } },
            userProfiles_rfpSubmissions_createdByTouserProfiles: {
              select: { firstName: true, lastName: true },
            },
            rfpSubmissionResponses: true,
            rfpEvaluationCriteria: {
              where: { isActive: true },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        proposalSubmissionResponses: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!proposal) {
      throw new NotFoundException('Proposal not found');
    }

    let invitationFlags = {
      invitationStatus: null as string | null,
      canDecline: false,
      canEdit: false,
      canWithdraw: false,
    };
    let declineReason: string | null = null;
    if (proposal.rfpSubmissionId && proposal.vendorId) {
      const invitation = await this.db.rfpVendorInvitations.findFirst({
        where: {
          rfpSubmissionId: proposal.rfpSubmissionId,
          vendorId: proposal.vendorId,
          isActive: true,
        },
        select: { status: true, declineReason: true },
      });
      declineReason = invitation?.declineReason ?? null;
      if (
        scope.isVendor &&
        invitation &&
        canMarkInvitationViewed(invitation.status)
      ) {
        await this.markInvitationViewed(
          this.db,
          proposal.rfpSubmissionId,
          scope.vendorOrganisationId!,
          actorId,
        );
        invitation.status = RFP_VENDOR_INVITATION_STATUS.VIEWED;
      }
      if (scope.isVendor) {
        invitationFlags = this.invitationFlags(
          invitation,
          proposal.rfpSubmissions,
          proposal.status,
        );
      }
    }

    const proposalTemplateId =
      proposal.rfpSubmissions?.proposalTemplateId ?? null;
    const rfpTemplateId = proposal.rfpSubmissions?.rfpTemplateId ?? null;
    const { attachments: proposalAttachments, documents } =
      await this.loadProposalDocuments(proposal.id);
    const { attachments: rfpFileAttachments, rfpAttachments } =
      await this.loadRfpFormAttachments(proposal.rfpSubmissionId);
    let payload: Record<string, unknown> = {};
    let rfpPayload: Record<string, unknown> = {};
    if (proposalTemplateId) {
      try {
        const fields = await this.loadTemplateFields(
          this.db,
          proposalTemplateId,
          false,
        );
        payload = assemblePayloadFromResponses(
          fields,
          proposal.proposalSubmissionResponses,
          proposalAttachments,
        );
      } catch (error) {
        if (
          !(error instanceof NotFoundException) &&
          !(error instanceof BadRequestException)
        ) {
          throw error;
        }
      }
    }
    if (rfpTemplateId && proposal.rfpSubmissions?.rfpSubmissionResponses) {
      try {
        const fields = await this.loadTemplateFields(
          this.db,
          rfpTemplateId,
          false,
          'rfp',
        );
        rfpPayload = assemblePayloadFromResponses(
          fields,
          proposal.rfpSubmissions.rfpSubmissionResponses,
          rfpFileAttachments,
        );
        if (
          proposal.rfpSubmissions.evaluationStartDate &&
          (rfpPayload.vendor_question_deadline == null ||
            rfpPayload.vendor_question_deadline === '')
        ) {
          rfpPayload.vendor_question_deadline =
            proposal.rfpSubmissions.evaluationStartDate instanceof Date
              ? proposal.rfpSubmissions.evaluationStartDate
                  .toISOString()
                  .slice(0, 10)
              : String(proposal.rfpSubmissions.evaluationStartDate).slice(
                  0,
                  10,
                );
        }
        const criteria = proposal.rfpSubmissions.rfpEvaluationCriteria ?? [];
        if (criteria.length) {
          rfpPayload.evaluation_criteria = {
            rows: criteria.map((c) => ({
              id: c.id,
              criteria: c.criteriaName ?? '',
              description: c.description ?? '',
              weight: c.weight ?? '',
              score: c.maximumScore ?? '',
            })),
          };
        }
      } catch (error) {
        if (
          !(error instanceof NotFoundException) &&
          !(error instanceof BadRequestException)
        ) {
          throw error;
        }
      }
    }

    const workflow = await this.loadProposalWorkflow(
      proposal.rfpSubmissionId,
      proposal.id,
      proposal.status,
    );

    return {
      ...proposal,
      proposalTemplateId,
      rfpTemplateId,
      payload,
      rfpPayload,
      rfpAttachments,
      documents,
      workflow,
      declineReason,
      rfpSubmissions: proposal.rfpSubmissions
        ? {
            rfpName: proposal.rfpSubmissions.rfpName,
            rfpNumber: proposal.rfpSubmissions.rfpNumber,
            rfpStatus: proposal.rfpSubmissions.rfpStatus,
            rfpCategory: proposal.rfpSubmissions.rfpCategory,
            description: proposal.rfpSubmissions.description,
            scopeOfWork: proposal.rfpSubmissions.scopeOfWork,
            submissionStartDate: proposal.rfpSubmissions.submissionStartDate,
            submissionDeadline: proposal.rfpSubmissions.submissionDeadline,
            evaluationStartDate: proposal.rfpSubmissions.evaluationStartDate,
            proposalTemplateId: proposal.rfpSubmissions.proposalTemplateId,
            departments: proposal.rfpSubmissions.departments,
            userProfiles_rfpSubmissions_createdByTouserProfiles:
              proposal.rfpSubmissions
                .userProfiles_rfpSubmissions_createdByTouserProfiles,
            departmentName: proposal.rfpSubmissions.departments?.name ?? null,
            createdByName:
              `${proposal.rfpSubmissions.userProfiles_rfpSubmissions_createdByTouserProfiles?.firstName ?? ''} ${proposal.rfpSubmissions.userProfiles_rfpSubmissions_createdByTouserProfiles?.lastName ?? ''}`.trim() ||
              null,
          }
        : null,
      editable: invitationFlags.canEdit,
      ...invitationFlags,
    };
  }

  async create(actorId: string, dto: CreateProposalRequestDto) {
    const scope = await this.assertVendorScope(actorId);
    const rfpId = dto.rfpSubmissionId?.trim();
    if (!rfpId) {
      throw new BadRequestException('rfpSubmissionId is required');
    }

    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: {
        id: true,
        rfpStatus: true,
        submissionStartDate: true,
        submissionDeadline: true,
        proposalTemplateId: true,
      },
    });
    if (!rfp) {
      throw new NotFoundException('RFP not found');
    }
    if (!rfp.proposalTemplateId) {
      const templateId = await this.resolvePublishedProposalTemplateId(this.db);
      await this.db.rfpSubmissions.update({
        where: { id: rfp.id },
        data: { proposalTemplateId: templateId, updatedAt: new Date() },
      });
      rfp.proposalTemplateId = templateId;
    }
    this.ensureOpenAndEditableWindow(rfp);

    const invitation = await this.db.rfpVendorInvitations.findFirst({
      where: {
        rfpSubmissionId: rfp.id,
        vendorId: scope.vendorOrganisationId!,
        isActive: true,
      },
      select: { status: true },
    });
    if (!invitation) {
      throw new ForbiddenException('Vendor is not invited for this RFP.');
    }
    this.assertInvitationAllowsSubmission(invitation.status);

    const existing = await this.db.proposalSubmissions.findFirst({
      where: {
        isActive: true,
        rfpSubmissionId: rfp.id,
        vendorId: scope.vendorOrganisationId!,
      },
      select: { id: true },
    });
    if (existing) {
      return this.updateProposal(
        actorId,
        existing.id,
        dto,
        parseSaveStatus(dto.status),
      );
    }

    const status = parseSaveStatus(dto.status);
    const saved = await this.db.$transaction(async (tx) => {
      if (canMarkInvitationViewed(invitation.status)) {
        await this.markInvitationViewed(
          tx,
          rfp.id,
          scope.vendorOrganisationId!,
          actorId,
        );
      }
      const columns = mapProposalSubmissionColumns(dto);
      const showPricingCriteria = this.getPricingCriteriaToggle(dto);
      const created = await tx.proposalSubmissions.create({
        data: {
          rfpSubmissionId: rfp.id,
          vendorId: scope.vendorOrganisationId!,
          status,
          proposalDate: columns.proposalDate ?? toUtcDateOnly(new Date()),
          currency: columns.currency,
          proposalSummary: columns.proposalSummary,
          proposedSolution: columns.proposedSolution,
          ...(columns.proposalAmount !== undefined
            ? { proposalAmount: columns.proposalAmount }
            : {}),
          declaration: columns.declaration ?? undefined,
          vendorRepresentativeName: columns.vendorRepresentativeName,
          vendorRepresentativeEmail: columns.vendorRepresentativeEmail,
          ...(showPricingCriteria !== undefined ? { showPricingCriteria } : {}),
          ...(status === 'submitted'
            ? { submittedDate: toUtcDateOnly(new Date()) }
            : {}),
          createdBy: actorId,
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });
      await this.upsertResponses(
        tx,
        created.id,
        rfp.proposalTemplateId!,
        actorId,
        dto,
      );
      if (status === 'submitted') {
        await this.markInvitationResponded(
          tx,
          rfp.id,
          scope.vendorOrganisationId!,
          actorId,
        );
      }
      return created;
    });

    if (status === 'submitted') {
      await this.queueSubmittedAssessment(saved.id, rfp.id);
    }
    return this.getById(actorId, saved.id);
  }

  private async updateProposal(
    actorId: string,
    id: string,
    dto: SaveProposalRequestDto,
    status: 'draft' | 'submitted',
  ) {
    const scope = await this.assertVendorScope(actorId);
    const proposal = await this.db.proposalSubmissions.findFirst({
      where: {
        id,
        isActive: true,
        vendorId: scope.vendorOrganisationId!,
      },
      include: {
        rfpSubmissions: {
          select: {
            id: true,
            rfpStatus: true,
            submissionStartDate: true,
            submissionDeadline: true,
            evaluationStartDate: true,
            proposalTemplateId: true,
          },
        },
      },
    });
    if (!proposal) {
      throw new NotFoundException('Proposal not found');
    }
    if (
      !proposal.rfpSubmissions ||
      !proposal.rfpSubmissions.proposalTemplateId
    ) {
      throw new BadRequestException(
        'Proposal template is not configured for this RFP.',
      );
    }
    if (!proposal.rfpSubmissionId) {
      throw new BadRequestException('Proposal is missing RFP link.');
    }

    const invitation = await this.db.rfpVendorInvitations.findFirst({
      where: {
        rfpSubmissionId: proposal.rfpSubmissionId,
        vendorId: scope.vendorOrganisationId!,
        isActive: true,
      },
      select: { status: true },
    });
    this.assertInvitationAllowsSubmission(invitation?.status);
    if (!canEditProposal(proposal.status, proposal.rfpSubmissions)) {
      throw new ForbiddenException('This proposal cannot be edited.');
    }

    this.ensureOpenAndEditableWindow(proposal.rfpSubmissions);
    const templateId = proposal.rfpSubmissions.proposalTemplateId;
    const rfpSubmissionId = proposal.rfpSubmissionId;

    const columns = mapProposalSubmissionColumns(dto);
    const saved = await this.db.$transaction(async (tx) => {
      const updated = await tx.proposalSubmissions.update({
        where: { id: proposal.id },
        data: {
          status,
          ...(columns.proposalDate !== undefined
            ? { proposalDate: columns.proposalDate }
            : {}),
          ...(columns.currency !== undefined
            ? { currency: columns.currency }
            : {}),
          ...(columns.proposalSummary !== undefined
            ? { proposalSummary: columns.proposalSummary }
            : {}),
          ...(columns.proposedSolution !== undefined
            ? { proposedSolution: columns.proposedSolution }
            : {}),
          ...(columns.proposalAmount !== undefined
            ? { proposalAmount: columns.proposalAmount }
            : {}),
          ...(columns.declaration !== undefined
            ? { declaration: columns.declaration }
            : {}),
          ...(columns.vendorRepresentativeName !== undefined
            ? { vendorRepresentativeName: columns.vendorRepresentativeName }
            : {}),
          ...(columns.vendorRepresentativeEmail !== undefined
            ? { vendorRepresentativeEmail: columns.vendorRepresentativeEmail }
            : {}),
          ...(status === 'submitted' && !proposal.proposalCode
            ? { proposalCode: await allocateModuleCode(tx, 'proposals') }
            : {}),
          ...(this.getPricingCriteriaToggle(dto) !== undefined
            ? { showPricingCriteria: this.getPricingCriteriaToggle(dto) }
            : {}),
          ...(status === 'submitted'
            ? { submittedDate: toUtcDateOnly(new Date()) }
            : {}),
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });
      await this.upsertResponses(tx, proposal.id, templateId, actorId, dto);

      if (status === 'submitted') {
        await this.markInvitationResponded(
          tx,
          rfpSubmissionId,
          scope.vendorOrganisationId!,
          actorId,
        );
      }
      return updated;
    });
    if (status === 'submitted') {
      await this.queueSubmittedAssessment(saved.id, rfpSubmissionId);
    }
    return this.getById(actorId, saved.id);
  }

  async withdraw(actorId: string, id: string, reason: string) {
    const scope = await this.assertVendorScope(actorId);
    const withdrawReason = reason?.trim();
    if (!withdrawReason) {
      throw new BadRequestException('reason is required');
    }
    const proposal = await this.db.proposalSubmissions.findFirst({
      where: {
        id,
        isActive: true,
        vendorId: scope.vendorOrganisationId!,
      },
      include: {
        rfpSubmissions: {
          select: {
            id: true,
            rfpStatus: true,
            rfpName: true,
            rfpNumber: true,
            submissionStartDate: true,
            submissionDeadline: true,
            createdBy: true,
          },
        },
        organisations: {
          select: {
            organisationName: true,
          },
        },
      },
    });
    if (!proposal) {
      throw new NotFoundException('Proposal not found');
    }
    if (!canWithdrawProposal(proposal.status, proposal.rfpSubmissions)) {
      throw new BadRequestException('This proposal cannot be withdrawn.');
    }
    const now = new Date();
    await this.db.$transaction(async (tx) => {
      await tx.proposalSubmissions.update({
        where: { id: proposal.id },
        data: {
          status: 'withdrawn',
          withdrawReason,
          withdrawDate: toUtcDateOnly(now),
          updatedBy: actorId,
          updatedAt: now,
        },
      });
      if (proposal.rfpSubmissionId) {
        await markProposalEvaluationWithdrawn(tx, {
          rfpSubmissionId: proposal.rfpSubmissionId,
          proposalSubmissionId: proposal.id,
          actorId,
          now,
        });
      }
    });

    if (proposal.rfpSubmissions) {
      await this.emitProposalWithdrawnNotification(
        proposal.rfpSubmissions,
        proposal.organisations?.organisationName ?? 'Vendor',
        withdrawReason,
      );
    }

    return this.getById(actorId, proposal.id);
  }

  private async markInvitationResponded(
    tx: Prisma.TransactionClient,
    rfpSubmissionId: string,
    vendorId: string,
    actorId: string,
  ): Promise<void> {
    await tx.rfpVendorInvitations.updateMany({
      where: {
        rfpSubmissionId,
        vendorId,
        isActive: true,
      },
      data: {
        status: RFP_VENDOR_INVITATION_STATUS.RESPONDED,
        respondedAt: new Date(),
        updatedBy: actorId,
        updatedAt: new Date(),
      },
    });
  }

  save(actorId: string, id: string, dto: SaveProposalRequestDto) {
    return this.updateProposal(actorId, id, dto, parseSaveStatus(dto.status));
  }

  async resubmit(actorId: string, id: string, dto: SaveProposalRequestDto) {
    console.log('[DEBUG] resubmit called for proposal:', id);
    const scope = await this.assertVendorScope(actorId);

    const proposal = await this.db.proposalSubmissions.findFirst({
      where: {
        id,
        isActive: true,
        vendorId: scope.vendorOrganisationId!,
      },
      include: {
        rfpSubmissions: {
          select: {
            id: true,
            rfpStatus: true,
            submissionStartDate: true,
            submissionDeadline: true,
            evaluationStartDate: true,
            proposalTemplateId: true,
          },
        },
      },
    });

    if (!proposal) {
      throw new NotFoundException('Proposal not found');
    }

    // Allow resubmit for need_clarification, or under_review after batch clarification respond.
    const proposalStatus = proposal.status?.trim().toLowerCase() ?? '';
    const clarificationCount = await this.db.proposalClarifications.count({
      where: { proposalSubmissionId: proposal.id },
    });
    if (
      !canVendorResubmitAfterClarification({
        proposalStatus,
        rfpStatus: proposal.rfpSubmissions?.rfpStatus,
        hasProposalClarifications: clarificationCount > 0,
      })
    ) {
      throw new ForbiddenException(
        'This proposal is not in need of clarification and cannot be resubmitted.',
      );
    }

    const templateId = proposal.rfpSubmissions?.proposalTemplateId;

    const columns = mapProposalSubmissionColumns(dto);
    const saved = await this.db.$transaction(async (tx) => {
      const updated = await tx.proposalSubmissions.update({
        where: { id: proposal.id },
        data: {
          status: PROPOSAL_STATUS.UNDER_REVIEW,
          ...(columns.proposalDate !== undefined
            ? { proposalDate: columns.proposalDate }
            : {}),
          ...(columns.currency !== undefined
            ? { currency: columns.currency }
            : {}),
          ...(columns.proposalSummary !== undefined
            ? { proposalSummary: columns.proposalSummary }
            : {}),
          ...(columns.proposedSolution !== undefined
            ? { proposedSolution: columns.proposedSolution }
            : {}),
          ...(columns.proposalAmount !== undefined
            ? { proposalAmount: columns.proposalAmount }
            : {}),
          ...(columns.declaration !== undefined
            ? { declaration: columns.declaration }
            : {}),
          ...(columns.vendorRepresentativeName !== undefined
            ? { vendorRepresentativeName: columns.vendorRepresentativeName }
            : {}),
          ...(columns.vendorRepresentativeEmail !== undefined
            ? { vendorRepresentativeEmail: columns.vendorRepresentativeEmail }
            : {}),
          ...(this.getPricingCriteriaToggle(dto) !== undefined
            ? { showPricingCriteria: this.getPricingCriteriaToggle(dto) }
            : {}),
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });
      if (templateId) {
        await this.upsertResponses(tx, proposal.id, templateId, actorId, dto);
      }
      return updated;
    });

    if (proposal.rfpSubmissionId) {
      await this.queueSubmittedAssessment(saved.id, proposal.rfpSubmissionId);
    }
    return this.getById(actorId, saved.id);
  }

  private async queueSubmittedAssessment(
    proposalId: string,
    rfpId: string,
  ): Promise<void> {
    console.log('[ai-report] queue', { proposalId, rfpId });
    try {
      const runId = randomUUID();
      const existing = await this.db.proposalAssessments.findUnique({
        where: { proposalSubmissionId: proposalId },
        select: { id: true },
      });
      if (existing) {
        await this.db.proposalComplianceFindings.deleteMany({
          where: { assessmentId: existing.id },
        });
        await this.db.proposalCriterionScores.deleteMany({
          where: { assessmentId: existing.id },
        });
        await this.db.proposalAssessments.update({
          where: { id: existing.id },
          data: {
            rfpSubmissionId: rfpId,
            runId,
            status: 'pending',
            modelId: null,
            error: null,
            updatedAt: new Date(),
          },
        });
      } else {
        await this.db.proposalAssessments.create({
          data: {
            proposalSubmissionId: proposalId,
            rfpSubmissionId: rfpId,
            runId,
            status: 'pending',
          },
        });
      }
      const docs = await this.db.proposalDocuments.findMany({
        where: { proposalSubmissionId: proposalId, isActive: true },
        select: {
          fileAttachments: {
            select: {
              id: true,
              fileKey: true,
              originalFileName: true,
              fileType: true,
              isActive: true,
            },
          },
        },
      });
      const files = docs.flatMap((doc) => {
        const file = doc.fileAttachments;
        if (!file?.isActive) return [];
        return [
          {
            fileAttachmentId: file.id,
            fileKey: file.fileKey,
            originalFileName: file.originalFileName,
            fileType: file.fileType,
          },
        ];
      });
      await this.documentProcessing.enqueueFiles(proposalId, files);
      const queued = await this.documentProcessing.enqueueProposalAssessment({
        proposalId,
        rfpId,
        runId,
      });
      console.log('[ai-report] queued', { proposalId, rfpId, runId, queued });
      if (!queued) {
        await this.db.proposalAssessments.updateMany({
          where: { proposalSubmissionId: proposalId, runId },
          data: {
            status: 'failed',
            error: 'Document queue is not configured',
            updatedAt: new Date(),
          },
        });
      }
    } catch (err) {
      console.warn('[ai-report] queue failed', proposalId, err);
      this.logger.warn(
        `Proposal assessment was not queued for ${proposalId}: ${
          err instanceof Error ? err.message : err
        }`,
      );
    }
  }

  async markProposalAsViewed(actorId: string, proposalId: string) {
    const proposal = await this.db.proposalSubmissions.findFirst({
      where: { id: proposalId, isActive: true },
      select: {
        id: true,
        rfpSubmissionId: true,
        vendorId: true,
      },
    });

    if (!proposal) {
      throw new NotFoundException('Proposal not found');
    }

    if (!proposal.vendorId || !proposal.rfpSubmissionId) {
      return {
        success: true,
        message: 'Proposal marked (no invitation to update)',
      };
    }

    const now = new Date();
    await this.db.rfpVendorInvitations.updateMany({
      where: {
        rfpSubmissionId: proposal.rfpSubmissionId,
        vendorId: proposal.vendorId,
        isActive: true,
        status: RFP_VENDOR_INVITATION_STATUS.INVITED,
      },
      data: {
        status: RFP_VENDOR_INVITATION_STATUS.VIEWED,
        viewedAt: now,
        updatedBy: actorId,
        updatedAt: now,
      },
    });

    return { success: true, message: 'Proposal marked as viewed' };
  }

  private async loadProposalWorkflow(
    rfpSubmissionId: string | null,
    proposalId: string,
    proposalStatus: string | null,
  ) {
    if (!rfpSubmissionId) return { steps: [] };
    const [approvals, evaluationRows] = await Promise.all([
      this.db.submissionApprovals.findMany({
        where: {
          rfpSubmissionId,
          isActive: true,
          OR: [
            { isProposalEvaluation: true },
            { formTypes: { code: { in: ['proposals', 'evaluation'] } } },
          ],
        },
        select: {
          id: true,
          levelOrder: true,
          approvalStatus: true,
          isFinalApprover: true,
          isProposalEvaluation: true,
          formTypes: { select: { code: true } },
        },
        orderBy: { levelOrder: 'asc' },
      }),
      this.db.proposalEvaluationApproval.findMany({
        where: { proposalSubmissionId: proposalId, isActive: true },
        select: { submissionApprovalId: true, status: true },
      }),
    ]);
    return {
      steps: buildProposalWorkflowSteps({
        proposalStatus,
        approvals: approvals.map((a) => ({
          id: a.id,
          levelOrder: a.levelOrder,
          approvalStatus: a.approvalStatus,
          isFinalApprover: a.isFinalApprover,
          isProposalEvaluation: a.isProposalEvaluation,
          formTypeCode: a.formTypes?.code ?? null,
        })),
        evaluationRows,
      }),
    };
  }

  async getHistory(actorId: string, proposalId: string) {
    const proposal = await this.db.proposalSubmissions.findFirst({
      where: { id: proposalId, isActive: true },
      select: { rfpSubmissionId: true, vendorId: true },
    });

    if (!proposal || !proposal.vendorId || !proposal.rfpSubmissionId) {
      throw new NotFoundException('Proposal not found');
    }

    const invitation = await this.db.rfpVendorInvitations.findFirst({
      where: {
        rfpSubmissionId: proposal.rfpSubmissionId,
        vendorId: proposal.vendorId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!invitation) {
      throw new NotFoundException('Vendor invitation not found');
    }

    const history = await this.db.$queryRaw<Record<string, unknown>[]>(
      Prisma.sql`
        SELECT * FROM forms.get_rfp_vendor_invitation_audit_history(${invitation.id}::uuid)
        ORDER BY "historyAt" DESC
      `,
    );

    return history;
  }
}
