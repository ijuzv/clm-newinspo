import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { EsignSignedPdfArchivePort } from '@clm/esign';
import { storeSignedPdfOnSubmission } from '../form-submissions/file-attachments.helper.js';

/**
 * Archives each completed DocuSeal signer PDF to S3 via formSubmissions.signedAttachmentId.
 */
@Injectable()
export class EsignSignedPdfArchiveAdapter
  implements EsignSignedPdfArchivePort
{
  private readonly logger = new Logger(EsignSignedPdfArchiveAdapter.name);

  constructor(private readonly prisma: PrismaService) {}

  async archive(input: {
    contractSubmissionId: string;
    pdf: Buffer;
    fileName: string;
  }): Promise<void> {
    const form = await this.prisma.formSubmission.findUnique({
      where: { id: input.contractSubmissionId },
      select: { createdBy: true, updatedBy: true },
    });
    if (!form) {
      this.logger.warn(
        `signed PDF archive skipped — form ${input.contractSubmissionId} not found`,
      );
      return;
    }

    const actorId = form.updatedBy ?? form.createdBy;

    await storeSignedPdfOnSubmission({
      prisma: this.prisma,
      submissionId: input.contractSubmissionId,
      pdf: input.pdf,
      fileName: input.fileName,
      actorId,
    });
  }
}
