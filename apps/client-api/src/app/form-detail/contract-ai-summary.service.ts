import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import { CONTRACT_REPOSITORY_STATUS } from '../contract-management/common/contract-status.js';
import { parseAttachmentIds } from '../documents/parse-attachment-ids.js';
import { DocumentProcessingQueue } from '../documents/document-processing.queue.js';
import { ATTACHMENT_KIND } from '../form-submissions/file-attachments.helper.js';
import {
  buildFallbackAttachmentBrief,
  buildFallbackPurpose,
  buildRiskAlerts,
  type ContractFacts,
} from './contract-ai-summary-copy.js';
import type {
  FormDetailAiSummaryDto,
  MsaDocumentItemDto,
  SupportingDocumentItemDto,
} from './dto/form-detail-ai-summary.dto.js';
import { supportingDocumentNotice, isDuplicateDocumentError } from './supporting-document-notice.js';
import type { FormDetailForAiSummary } from './dto/get-form-detail.response.dto.js';

/** PDF name from presigned URL — strip ?X-Amz-… query (not part of the filename). */
function msaFileNameFromUrl(url: string): string {
  const segment = url.split('/').pop()?.trim() ?? url.trim();
  return segment.split('?')[0]?.trim() || segment;
}

/** Slim AI summary embedded in GET /form-detail/:id */
export type ContractAiSummaryResult = FormDetailAiSummaryDto;

export type PendingApproverWait = {
  roleName: string;
  waitingMs: number;
};

export type { ContractFacts } from './contract-ai-summary-copy.js';

const cache = new Map<string, ContractAiSummaryResult>();

@Injectable()
export class ContractAiSummaryService {
  constructor(
    private readonly db: PrismaService,
    private readonly documentProcessingQueue: DocumentProcessingQueue,
  ) {}

  async summarize(
    detail: FormDetailForAiSummary,
    opts?: { pendingWait?: PendingApproverWait | null },
  ): Promise<ContractAiSummaryResult> {
    const cacheKey = `${detail.id}:${detail.updatedAt}:${new Date().toISOString().slice(0, 13)}`;
    const cached = cache.get(cacheKey);
    const supportingDocuments = await this.loadSupportingDocuments(
      detail.id,
      detail.formTemplateId,
    );
    const msaDocument = await this.loadMsaDocument(detail);
    void this.documentProcessingQueue.enqueueMissingForSubmission(detail.id);
    if (cached) {
      return { ...cached, supportingDocuments, msaDocument };
    }

    const facts = buildContractFacts(detail);
    const pendingWait =
      opts && 'pendingWait' in opts
        ? (opts.pendingWait ?? null)
        : await this.loadPendingApproverWait(detail.id);
    const renewalInProgress = await this.hasPendingRenewal(detail.id);
    const purpose = buildFallbackPurpose(facts);
    const findings = buildRiskAlerts(facts, pendingWait, renewalInProgress);
    const attachmentBrief = buildFallbackAttachmentBrief(facts);

    const result: ContractAiSummaryResult = {
      purpose,
      attachmentBrief,
      findings,
      generatedAt: new Date().toISOString(),
      supportingDocuments,
      msaDocument,
    };
    cache.set(cacheKey, { ...result, supportingDocuments: null, msaDocument: null });
    return result;
  }

  /** Mandatory MSA — preview URL + filename; not passed through ai-worker summarization. */
  private async loadMsaDocument(
    detail: FormDetailForAiSummary,
  ): Promise<MsaDocumentItemDto | null> {
    const previewUrl = detail.attachments.msaDocumentUrl?.trim() || null;
    const files = detail.attachments.files ?? [];
    const generated = files.find((f) => f.kind === ATTACHMENT_KIND.msaGenerated);
    const uploaded = files.find(
      (f) => f.kind === ATTACHMENT_KIND.msa || f.fieldKey === 'msa_document',
    );
    const fromDetail = generated ?? uploaded;
    const source = generated ? 'generated' : 'uploaded';
    const fileUrl = previewUrl ?? fromDetail?.downloadUrl?.trim() ?? null;

    if (fileUrl || fromDetail) {
      const fileName = fileUrl
        ? msaFileNameFromUrl(fileUrl)
        : fromDetail?.originalFileName?.trim() || null;
      if (fileName || fileUrl) {
        return {
          fileName,
          previewUrl: fileUrl,
          source: fromDetail ? source : 'generated',
        };
      }
    }

    const submission = await this.db.formSubmission.findFirst({
      where: { id: detail.id, isActive: true },
      select: { msaAttachmentId: true, msaGeneratedAttachmentId: true },
    });
    const attachmentId =
      submission?.msaGeneratedAttachmentId ?? submission?.msaAttachmentId;
    if (!attachmentId) return null;

    const row = await this.db.fileAttachments.findFirst({
      where: { id: attachmentId, isActive: true },
      select: { originalFileName: true, kind: true, fileKey: true },
    });
    if (!row) return null;
    return {
      fileName: row.originalFileName?.trim() || null,
      previewUrl: null,
      source: row.kind === ATTACHMENT_KIND.msaGenerated ? 'generated' : 'uploaded',
    };
  }

  /**
   * File-field uploads for this submission, with summary from ai.documents
   * joined on fileAttachmentId.
   */
  private async loadSupportingDocuments(
    submissionId: string,
    formTemplateId?: string,
  ): Promise<SupportingDocumentItemDto[] | null> {
    let templateId = formTemplateId?.trim() || null;
    if (!templateId) {
      const submission = await this.db.formSubmission.findFirst({
        where: { id: submissionId, isActive: true },
        select: { formTemplateId: true },
      });
      templateId = submission?.formTemplateId ?? null;
    }
    if (!templateId) return null;

    const fileFields = await this.db.formField.findMany({
      where: {
        formTemplateId: templateId,
        type: 'file',
        isActive: true,
      },
      select: { id: true },
    });
    if (fileFields.length === 0) return null;

    const responses = await this.db.formSubmissionResponse.findMany({
      where: {
        submissionId,
        fieldId: { in: fileFields.map((f) => f.id) },
      },
      select: { valueText: true, valueAttachmentId: true },
    });
    const attachmentIds = [
      ...new Set(
        responses.flatMap((r) =>
          parseAttachmentIds(r.valueText, r.valueAttachmentId),
        ),
      ),
    ];
    if (attachmentIds.length === 0) return null;

    const rows = await this.db.fileAttachments.findMany({
      where: {
        id: { in: attachmentIds },
        sourceType: 'form_submission',
        sourceId: submissionId,
        kind: ATTACHMENT_KIND.field,
        isActive: true,
      },
      select: {
        id: true,
        originalFileName: true,
        sizeInBytes: true,
        documents: {
          select: {
            summary: true,
            status: true,
            processingError: true,
            checksumSha256: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    if (rows.length === 0) return null;

    const checksumsToResolve = [
      ...new Set(
        rows
          .map((row) => row.documents?.checksumSha256)
          .filter(
            (checksum): checksum is string =>
              Boolean(checksum?.trim()) &&
              rows.some(
                (r) =>
                  r.documents?.checksumSha256 === checksum &&
                  !r.documents?.summary?.trim() &&
                  isDuplicateDocumentError(r.documents?.processingError),
              ),
          ),
      ),
    ];

    const canonicalSummaryByChecksum = new Map<string, string>();
    if (checksumsToResolve.length > 0) {
      const canonicalRows = await this.db.documents.findMany({
        where: {
          checksumSha256: { in: checksumsToResolve },
          status: 'completed',
          isActive: true,
          isDeleted: false,
          summary: { not: null },
        },
        select: { checksumSha256: true, summary: true },
        orderBy: { processedAt: 'desc' },
      });
      for (const row of canonicalRows) {
        const checksum = row.checksumSha256?.trim();
        const summary = row.summary?.trim();
        if (checksum && summary && !canonicalSummaryByChecksum.has(checksum)) {
          canonicalSummaryByChecksum.set(checksum, summary);
        }
      }
    }

    const fileMatchKeys = rows
      .filter((row) => {
        const doc = row.documents;
        if (!doc || doc.summary?.trim()) return false;
        if (!isDuplicateDocumentError(doc.processingError)) return false;
        if (
          doc.checksumSha256?.trim() &&
          canonicalSummaryByChecksum.has(doc.checksumSha256.trim())
        ) {
          return false;
        }
        return Boolean(row.originalFileName?.trim() && row.sizeInBytes != null);
      })
      .map((row) => ({
        fileName: row.originalFileName!.trim(),
        sizeInBytes: row.sizeInBytes!,
      }));

    const canonicalSummaryByFileMatch = new Map<string, string>();
    if (fileMatchKeys.length > 0) {
      const uniqueNames = [...new Set(fileMatchKeys.map((f) => f.fileName))];
      const canonicalRows = await this.db.documents.findMany({
        where: {
          status: 'completed',
          isActive: true,
          isDeleted: false,
          summary: { not: null },
          fileAttachments: {
            originalFileName: { in: uniqueNames },
            isActive: true,
          },
        },
        select: {
          summary: true,
          processedAt: true,
          fileAttachments: {
            select: { originalFileName: true, sizeInBytes: true },
          },
        },
        orderBy: { processedAt: 'desc' },
      });
      for (const canonical of canonicalRows) {
        const attachment = canonical.fileAttachments;
        const fileName = attachment.originalFileName?.trim();
        const size = attachment.sizeInBytes;
        const summary = canonical.summary?.trim();
        if (!fileName || size == null || !summary) continue;
        const key = `${fileName}:${size.toString()}`;
        if (!canonicalSummaryByFileMatch.has(key)) {
          canonicalSummaryByFileMatch.set(key, summary);
        }
      }
    }

    return rows.map((row) => {
      const status = row.documents?.status ?? 'pending';
      let summary = row.documents?.summary?.trim() || null;
      const rawError = row.documents?.processingError ?? null;
      const checksum = row.documents?.checksumSha256?.trim() || null;

      if (
        !summary &&
        isDuplicateDocumentError(rawError) &&
        checksum &&
        canonicalSummaryByChecksum.has(checksum)
      ) {
        summary = canonicalSummaryByChecksum.get(checksum) ?? null;
      }

      if (!summary && isDuplicateDocumentError(rawError)) {
        const fileName = row.originalFileName?.trim();
        if (fileName && row.sizeInBytes != null) {
          summary =
            canonicalSummaryByFileMatch.get(
              `${fileName}:${row.sizeInBytes.toString()}`,
            ) ?? null;
        }
      }

      const notice = supportingDocumentNotice({
        status,
        summary,
        processingError: rawError,
      });
      const hideDuplicateError =
        Boolean(summary) && isDuplicateDocumentError(rawError);

      return {
        fileAttachmentId: row.id,
        fileName: row.originalFileName?.trim() || 'file',
        summary,
        status,
        processingError: notice && !hideDuplicateError ? rawError : null,
      };
    });
  }

  private async loadPendingApproverWait(
    submissionId: string,
  ): Promise<PendingApproverWait | null> {
    const row = await this.db.submissionApprovals.findFirst({
      where: {
        submissionId,
        isActive: true,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      },
      orderBy: { levelOrder: 'asc' },
      select: {
        updatedAt: true,
        levelOrder: true,
        roles: { select: { name: true } },
        workflowLevels: {
          select: {
            approverType: true,
            roles: { select: { name: true } },
          },
        },
      },
    });
    if (!row) return null;
    const roleName =
      row.roles?.name?.trim() ||
      row.workflowLevels.roles?.name?.trim() ||
      (row.workflowLevels.approverType === 'reporting_manager'
        ? 'Reporting Manager'
        : `Level ${row.levelOrder}`);
    return {
      roleName,
      waitingMs: Date.now() - row.updatedAt.getTime(),
    };
  }

  private async hasPendingRenewal(submissionId: string): Promise<boolean> {
    const repo = await this.db.contractDetails.findFirst({
      where: { submissionRefId: submissionId, isActive: true },
      select: { id: true },
    });
    if (!repo) return false;
    const linked = await this.db.linkedContractDetails.findFirst({
      where: {
        contractDetailId: repo.id,
        isActive: true,
        status: {
          in: [
            CONTRACT_REPOSITORY_STATUS.UPCOMING,
            CONTRACT_REPOSITORY_STATUS.RENEWAL,
          ],
        },
      },
      select: { id: true },
    });
    if (linked) return true;
    const child = await this.db.formSubmission.findFirst({
      where: {
        parentContractId: repo.id,
        isActive: true,
        status: { not: FORM_SUBMISSION_STATUS.REJECTED },
      },
      select: { id: true },
    });
    return Boolean(child);
  }
}

// --- facts / findings (kept in this file on purpose — no extra modules) ---

/** @internal exported for self-check */
export function buildContractFacts(
  detail: FormDetailForAiSummary,
): ContractFacts {
  const { details } = detail;
  const files = detail.attachments.files ?? [];
  const hasGenerated = files.some((f) => f.kind === 'msa_generated');
  const hasUploadedMsa = files.some(
    (f) => f.kind === 'msa' || f.fieldKey === 'msa_document',
  );
  const signedDocumentExists = Boolean(
    detail.attachments.signedDocumentUrl ||
      files.some((f) => f.kind === 'signed'),
  );
  const supporting = files.filter((f) => f.kind === 'field');
  const levels = detail.workflowPreview?.levels ?? [];
  const pendingApprovals = levels.filter(
    (l) => l.status === SUBMISSION_APPROVAL_STATUS.PENDING,
  ).length;
  const approvedLevels = levels.filter(
    (l) => l.status === SUBMISSION_APPROVAL_STATUS.APPROVED,
  ).length;
  const counterpartyRequired = asYes(
    detailValue(details, 'counterparty_signature_required'),
  );

  return {
    title: detail.title,
    status: detail.status,
    requestorName: detail.summary.requestorName,
    vendorName: detail.summary.vendorName,
    departmentName: detail.summary.departmentName,
    contractValue: detail.summary.contractValue,
    contractStartDate: detail.summary.contractStartDate,
    contractEndDate: detail.summary.contractEndDate,
    expiresInDays: daysFromToday(detail.summary.contractEndDate),
    daysUntilStart: daysFromToday(detail.summary.contractStartDate),
    counterpartySignatureRequired: counterpartyRequired,
    counterpartySignatureCompleted: !counterpartyRequired
      ? true
      : signedDocumentExists ||
        detail.status === 'executed' ||
        detail.status === 'completed',
    signatureMethod: resolveSignatureMethod(details),
    workflowCompleted:
      levels.length > 0 &&
      pendingApprovals === 0 &&
      approvedLevels === levels.length,
    pendingApprovals,
    totalLevels: levels.length,
    approvedLevels,
    msaExists:
      hasGenerated ||
      hasUploadedMsa ||
      Boolean(detail.attachments.msaDocumentUrl),
    msaSource: hasGenerated
      ? 'generated'
      : hasUploadedMsa
        ? 'uploaded'
        : 'none',
    signedDocumentExists,
    uploadedFileCount: supporting.length,
    supportingFileNames: supporting
      .map((f) => f.originalFileName)
      .filter((n): n is string => Boolean(n?.trim()))
      .slice(0, 5),
    description: pickDescription(details),
  };
}

export { buildFallbackPurpose, buildRiskAlerts } from './contract-ai-summary-copy.js';

export function buildMsaNote(facts: ContractFacts): string | null {
  if (facts.msaSource === 'generated') {
    return 'MSA document was generated by the system.';
  }
  if (facts.msaSource === 'uploaded' || facts.msaExists) {
    return 'MSA document is available.';
  }
  return null;
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function detailValue(
  details: FormDetailForAiSummary['details'],
  fieldKey: string,
): unknown {
  return details.find((d) => d.fieldKey === fieldKey)?.value;
}

function detailDisplay(
  details: FormDetailForAiSummary['details'],
  fieldKey: string,
): string | null {
  const row = details.find((d) => d.fieldKey === fieldKey);
  const text = row?.displayValue?.trim() || String(row?.value ?? '').trim();
  return text || null;
}

function asYes(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    return v === 'yes' || v === 'true' || v === '1';
  }
  return false;
}

function daysFromToday(isoDate: string | null): number | null {
  if (!isoDate) return null;
  const end = Date.parse(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(end)) return null;
  const today = new Date();
  const startUtc = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  return Math.round((end - startUtc) / 86_400_000);
}

function pickDescription(
  details: FormDetailForAiSummary['details'],
): string | null {
  const rich = details
    .filter((d) => d.type === 'richtext')
    .map((d) => htmlToPlainText(String(d.displayValue || d.value || '')))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const text = rich[0] ?? null;
  if (!text) return null;
  return text.length > 1500 ? `${text.slice(0, 1500)}…` : text;
}

function resolveSignatureMethod(
  details: FormDetailForAiSummary['details'],
): ContractFacts['signatureMethod'] {
  const raw = detailDisplay(details, 'signature_method')?.toLowerCase();
  if (!raw) {
    return asYes(detailValue(details, 'counterparty_signature_required'))
      ? null
      : 'none';
  }
  if (
    raw.includes('digital') ||
    raw.includes('online') ||
    raw.includes('esign')
  ) {
    return 'digital';
  }
  if (
    raw.includes('offline') ||
    raw.includes('manual') ||
    raw.includes('wet')
  ) {
    return 'offline';
  }
  return null;
}
