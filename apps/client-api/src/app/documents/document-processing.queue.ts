import { Injectable, Logger } from '@nestjs/common';
import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { PrismaService } from '@clm/client-database';
import { ATTACHMENT_KIND } from '../form-submissions/file-attachments.helper.js';
import {
  buildPerFileProcessingMessages,
  isProcessableFile,
  type DocumentProcessingMessage,
  type QueueFileRecord,
} from './processable-file-types.js';
import { parseAttachmentIds } from './parse-attachment-ids.js';

@Injectable()
export class DocumentProcessingQueue {
  private readonly logger = new Logger(DocumentProcessingQueue.name);
  private client: SQSClient | null = null;

  constructor(private readonly db: PrismaService) {}

  private queueUrl(): string | null {
    return process.env.DOC_PROCESSOR_QUEUE_URL?.trim() || null;
  }

  private getClient(): SQSClient {
    if (!this.client) {
      this.client = new SQSClient({
        region:
          process.env.AWS_REGION ??
          process.env.SCHEDULER_REGION ??
          'ap-southeast-2',
      });
    }
    return this.client;
  }

  /** RFP and proposal attachments. Same message shape as contract files. */
  async enqueueFiles(ownerId: string, files: QueueFileRecord[]): Promise<void> {
    if (files.length === 0) return;
    const url = this.queueUrl();
    if (!url) {
      this.logger.debug(
        `DOC_PROCESSOR_QUEUE_URL unset — skip enqueue for ${ownerId}`,
      );
      return;
    }
    await this.sendBodies(url, buildPerFileProcessingMessages(ownerId, files));
  }

  /** Returns false when the document queue is not configured or the send fails. */
  async enqueueProposalAssessment(input: {
    proposalId: string;
    rfpId: string;
    runId: string;
  }): Promise<boolean> {
    const url = this.queueUrl();
    if (!url) {
      this.logger.debug(
        `DOC_PROCESSOR_QUEUE_URL unset — skip assessment for ${input.proposalId}`,
      );
      return false;
    }
    try {
      await this.getClient().send(
        new SendMessageCommand({
          QueueUrl: url,
          MessageBody: JSON.stringify({
            kind: 'proposal_assessment',
            proposalId: input.proposalId,
            rfpId: input.rfpId,
            runId: input.runId,
            attempt: 0,
          }),
        }),
      );
      return true;
    } catch (err) {
      this.logger.warn(
        `Failed to enqueue proposal assessment ${input.proposalId}: ${
          err instanceof Error ? err.message : err
        }`,
      );
      return false;
    }
  }

  async enqueueRfpDocuments(rfpId: string): Promise<void> {
    const docs = await this.db.rfpDocuments.findMany({
      where: { rfpSubmissionId: rfpId, isActive: true },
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
    await this.enqueueFiles(rfpId, files);
  }

  async enqueueForSubmission(submissionId: string): Promise<void> {
    const files = await this.resolveFieldUploadFiles(submissionId);
    if (files.length === 0) return;

    const url = this.queueUrl();
    if (!url) {
      this.logger.debug(
        `DOC_PROCESSOR_QUEUE_URL unset — skip enqueue for ${submissionId}`,
      );
      return;
    }

    await this.sendBodies(url, buildPerFileProcessingMessages(submissionId, files));
  }

  private async sendBodies(
    url: string,
    bodies: DocumentProcessingMessage[],
  ): Promise<void> {
    for (const body of bodies) {
      const fileId = body.files[0]?.fileAttachmentId ?? '?';
      try {
        await this.getClient().send(
          new SendMessageCommand({
            QueueUrl: url,
            MessageBody: JSON.stringify(body),
          }),
        );
      } catch (err) {
        this.logger.warn(
          `Failed to enqueue document processing for ${body.submissionId} file ${fileId}: ${
            err instanceof Error ? err.message : err
          }`,
        );
      }
    }
  }

  /** Re-queue attachments with no ai.documents row or stale processing (>15 min). */
  async enqueueMissingForSubmission(submissionId: string): Promise<void> {
    const files = await this.resolveFieldUploadFiles(submissionId);
    if (files.length === 0) return;

    const rows = await this.db.fileAttachments.findMany({
      where: {
        id: { in: files.map((f) => f.fileAttachmentId) },
        isActive: true,
      },
      select: {
        id: true,
        documents: {
          select: { id: true, status: true, updatedAt: true },
        },
      },
    });

    const staleMs = 15 * 60 * 1000;
    const outstanding = files.filter((file) => {
      const doc = rows.find((row) => row.id === file.fileAttachmentId)?.documents;
      if (!doc) return true;
      if (doc.status !== 'processing' && doc.status !== 'chunk_ready') return false;
      return Date.now() - doc.updatedAt.getTime() > staleMs;
    });
    if (outstanding.length === 0) return;

    const url = this.queueUrl();
    if (!url) return;

    for (const body of buildPerFileProcessingMessages(submissionId, outstanding)) {
      const fileId = body.files[0]?.fileAttachmentId ?? '?';
      try {
        await this.getClient().send(
          new SendMessageCommand({
            QueueUrl: url,
            MessageBody: JSON.stringify(body),
          }),
        );
      } catch (err) {
        this.logger.warn(
          `Failed to enqueue missing document ${fileId} for ${submissionId}: ${
            err instanceof Error ? err.message : err
          }`,
        );
      }
    }
  }

  /**
   * All active form file-field attachments for the submission.
   * Unsupported types are included so the worker can mark them failed with a clear message.
   */
  async resolveFieldUploadFiles(
    submissionId: string,
  ): Promise<QueueFileRecord[]> {
    const submission = await this.db.formSubmission.findFirst({
      where: { id: submissionId, isActive: true },
      select: { formTemplateId: true },
    });
    if (!submission) return [];

    const fileFields = await this.db.formField.findMany({
      where: {
        formTemplateId: submission.formTemplateId,
        type: 'file',
        isActive: true,
      },
      select: { id: true },
    });
    if (fileFields.length === 0) return [];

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
    if (attachmentIds.length === 0) return [];

    const attachments = await this.db.fileAttachments.findMany({
      where: {
        id: { in: attachmentIds },
        sourceType: 'form_submission',
        sourceId: submissionId,
        kind: ATTACHMENT_KIND.field,
        isActive: true,
      },
      select: {
        id: true,
        fileKey: true,
        originalFileName: true,
        fileType: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    return attachments.map((a) => ({
      fileAttachmentId: a.id,
      fileKey: a.fileKey,
      originalFileName: a.originalFileName,
      fileType: a.fileType,
    }));
  }

  /** @deprecated Use {@link resolveFieldUploadFiles} — worker handles unsupported types. */
  async resolveProcessableFieldFiles(
    submissionId: string,
  ): Promise<QueueFileRecord[]> {
    const files = await this.resolveFieldUploadFiles(submissionId);
    return files.filter((a) =>
      isProcessableFile(a.fileType, a.originalFileName),
    );
  }
}
