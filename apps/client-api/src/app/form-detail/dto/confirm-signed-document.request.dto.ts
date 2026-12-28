import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Request body for `POST /form-detail/:id/confirm-signed-document`. */
export class ConfirmSignedDocumentRequestDto {
  /** S3 key from presign-upload (folder `Signed`). */
  @ApiProperty({
    example: 'Signed/019f7135-2e57-7630-8cd7-af4f355204c2/signed.pdf',
  })
  fileKey!: string;

  @ApiPropertyOptional({ example: 'signed-msa.pdf' })
  originalFileName?: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  contentType?: string;

  @ApiPropertyOptional({ example: 245760 })
  sizeBytes?: number;
}

export class ConfirmSignedDocumentResponseDto {
  @ApiProperty({ enum: [true], example: true })
  ok: true;

  @ApiProperty({
    format: 'uuid',
    example: '019f7135-2e57-7630-8cd7-af4f355204c6',
  })
  signedAttachmentId: string;

  @ApiProperty({ example: 'executed' })
  status: string;
}
