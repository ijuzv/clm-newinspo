import { ApiProperty } from '@nestjs/swagger';

export class RfpClarificationVendorDto {
  id!: string | null;
  name!: string | null;
}

export class RfpClarificationMessageDto {
  senderType!: 'VENDOR' | 'RFP_OWNER';
  senderName!: string;
  message!: string;
  createdAt!: string | null;
}

export class ClarificationDocumentDto {
  id!: string;
  fileName!: string | null;
  fileType!: string | null;
  downloadUrl!: string | null;
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  description?: string | null;
  direction?: string | null;
}

/** @deprecated use ClarificationDocumentDto */
export type AttachmentDto = ClarificationDocumentDto;

export class ClarificationDocumentInputDto {
  @ApiProperty({
    example: 'local/Submissions/RFPClarifications/uuid-filename.pdf',
  })
  fileKey!: string;

  @ApiProperty({ example: 'spec.pdf', required: false })
  originalFileName?: string;

  @ApiProperty({ example: 'application/pdf', required: false })
  fileType?: string;

  @ApiProperty({ example: 102400, required: false })
  sizeInBytes?: number;

  @ApiProperty({ example: 'uuid-of-document-category', required: false })
  categoryId?: string;

  @ApiProperty({ example: 'SSO scope details', required: false })
  description?: string;
}

export class RfpClarificationListItemDto {
  clarificationId!: string;
  vendor!: RfpClarificationVendorDto;
  subject!: string;
  status!: string;
  createdAt!: string | null;
  updatedAt!: string | null;
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  messages?: RfpClarificationMessageDto[];
  documents?: ClarificationDocumentDto[];
}

export class ListRfpClarificationsResponseDto {
  items!: RfpClarificationListItemDto[];
}

export class RespondRfpClarificationRequestDto {
  @ApiProperty({ example: 'Is Azure AD SSO mandatory?' })
  message!: string;

  @ApiProperty({ example: 'SSO Requirements', required: false })
  subject?: string;

  @ApiProperty({ type: [ClarificationDocumentInputDto], required: false })
  documents?: ClarificationDocumentInputDto[];

  /** @deprecated prefer documents[] */
  @ApiProperty({
    example: 'local/Submissions/RFPClarifications/uuid-filename.pdf',
    required: false,
  })
  fileKey?: string;

  /** @deprecated prefer documents[] */
  @ApiProperty({ example: 'spec.pdf', required: false })
  originalFileName?: string;

  /** @deprecated prefer documents[] */
  @ApiProperty({ example: 'application/pdf', required: false })
  fileType?: string;

  /** @deprecated prefer documents[] */
  @ApiProperty({ example: 102400, required: false })
  sizeInBytes?: number;

  /** Required when raising a clarification; ignored on reply. */
  @ApiProperty({ example: 'uuid-of-document-category' })
  categoryId?: string;

  /** @deprecated prefer documents[] */
  @ApiProperty({ required: false })
  description?: string;
}

/** Same body as respond — vendor ask. */
export type RaiseRfpClarificationRequestDto = RespondRfpClarificationRequestDto;

export type RespondRfpClarificationResponseDto = {
  success: true;
  clarificationId: string;
  status: string;
  respondedAt: string;
};

export class ProposalClarificationListItemDto {
  clarificationId!: string;
  vendor!: RfpClarificationVendorDto;
  subject!: string;
  closedAt!: string | null;
  status!: string;
  createdAt!: string | null;
  updatedAt!: string | null;
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  messages!: Array<{
    senderType: 'APPROVER' | 'VENDOR';
    senderName: string;
    message: string;
    createdAt: string | null;
  }>;
  documents?: ClarificationDocumentDto[];
}

export class ListProposalClarificationsResponseDto {
  items!: ProposalClarificationListItemDto[];
}

export class RespondProposalClarificationBatchRequestDto {
  @ApiProperty({
    type: 'array',
    items: {
      type: 'object',
      properties: {
        clarificationId: { type: 'string', example: 'uuid' },
        vendorResponse: { type: 'string', example: 'Answer to clarification' },
        documents: { type: 'array' },
      },
    },
  })
  clarifications!: Array<{
    clarificationId: string;
    vendorResponse: string;
    documents?: ClarificationDocumentInputDto[];
  }>;
}

export type RespondProposalClarificationBatchResultDto = {
  clarificationId: string;
  success: boolean;
  status: string;
  respondedAt: string;
  error?: string;
};

export type RespondProposalClarificationsBatchResponseDto = {
  success: boolean;
  message?: string;
  results: RespondProposalClarificationBatchResultDto[];
};
