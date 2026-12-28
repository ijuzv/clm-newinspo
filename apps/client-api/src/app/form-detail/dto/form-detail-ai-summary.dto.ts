import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContractAiSummaryFindingDto } from './contract-ai-summary.response.dto.js';

export class SupportingDocumentItemDto {
  @ApiProperty({ format: 'uuid' })
  fileAttachmentId: string;

  @ApiProperty({ example: 'annex.pdf' })
  fileName: string;

  @ApiPropertyOptional({ nullable: true })
  summary: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'completed' })
  status: string | null;

  @ApiPropertyOptional({ nullable: true })
  processingError: string | null;
}

export class MsaDocumentItemDto {
  @ApiPropertyOptional({ nullable: true, example: '047cc74c-msa-generated.pdf' })
  fileName: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Presigned preview/download URL (same as contract detail attachments).',
  })
  previewUrl: string | null;

  @ApiProperty({ enum: ['uploaded', 'generated', 'none'], example: 'generated' })
  source: 'uploaded' | 'generated' | 'none';
}

/** Embedded in GET /form-detail/:id as `aiSummary`. */
export class FormDetailAiSummaryDto {
  @ApiProperty({
    example:
      'Facilities MSA is created under Operations department, Acme for USD 125000 is effective from January 1, 2026, to December 31, 2026.',
  })
  purpose: string;

  @ApiProperty({
    example: 'Generated MSA is available; signed copy is not yet uploaded.',
  })
  attachmentBrief: string;

  @ApiProperty({ type: [ContractAiSummaryFindingDto] })
  findings: ContractAiSummaryFindingDto[];

  @ApiProperty({ example: '2026-08-17T07:30:00.000Z' })
  generatedAt: string;

  @ApiPropertyOptional({
    type: [SupportingDocumentItemDto],
    nullable: true,
  })
  supportingDocuments: SupportingDocumentItemDto[] | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Mandatory MSA upload/generation — filename only, not AI-summarized.',
  })
  msaDocument: MsaDocumentItemDto | null;
}
