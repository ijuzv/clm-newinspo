import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** ponytail: docs-only sample ids; swap with a live form id in try-it-out */
const SAMPLE_FORM_ID = '019f7135-2e57-7630-8cd7-af4f355204c2';

export class EsignRecoveryActionRequestDto {
  @ApiProperty({
    format: 'uuid',
    example: SAMPLE_FORM_ID,
    description: 'Active form submission id.',
  })
  formId: string;
}

export class EsignRecoveryActionResponseDto {
  @ApiProperty({ enum: [true], example: true })
  ok: true;

  @ApiProperty({ format: 'uuid', example: SAMPLE_FORM_ID })
  formId: string;

  @ApiProperty({
    example: 'Signing link resent',
    description: 'Action result message from the service.',
  })
  message: string;

  @ApiPropertyOptional({
    example: 'in_progress',
    description: 'Returned only by restart workflow when status changes.',
  })
  formStatus?: string;
}
