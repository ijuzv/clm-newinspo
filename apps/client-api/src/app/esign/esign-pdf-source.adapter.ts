import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { EsignPdfSourcePort } from '@clm/esign';
import { getObjectBytes } from '../common/s3-presign.helper.js';

@Injectable()
export class EsignPdfSourceAdapter implements EsignPdfSourcePort {
  constructor(private readonly prisma: PrismaService) {}

  async loadPdf(input: {
    contractSubmissionId: string;
    preferSigned: boolean;
  }): Promise<{ buffer: Buffer; fileName: string }> {
    const form = await this.prisma.formSubmission.findUnique({
      where: { id: input.contractSubmissionId },
      select: {
        msaGeneratedAttachmentId: true,
        msaAttachmentId: true,
        signedAttachmentId: true,
      },
    });
    if (!form) {
      throw new BadRequestException('Contract submission not found');
    }

    const attachmentId = input.preferSigned
      ? form.signedAttachmentId
      : (form.msaGeneratedAttachmentId ?? form.msaAttachmentId);

    if (!attachmentId) {
      throw new BadRequestException(
        input.preferSigned
          ? 'Signed PDF is required before the next e-sign envelope can start'
          : 'Original MSA PDF is required before e-sign can start',
      );
    }

    const att = await this.prisma.fileAttachments.findUnique({
      where: { id: attachmentId },
      select: { fileKey: true, originalFileName: true },
    });
    if (!att?.fileKey) {
      throw new BadRequestException('E-sign PDF attachment is missing a file key');
    }

    const buffer = await getObjectBytes(att.fileKey);
    return {
      buffer,
      fileName: att.originalFileName?.trim() || 'contract.pdf',
    };
  }
}
