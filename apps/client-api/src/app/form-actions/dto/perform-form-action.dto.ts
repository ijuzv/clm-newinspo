import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  FORM_ACTION_VALUES,
  type FormActionType,
} from '../constants/actions.js';

/** ponytail: docs-only sample ids; swap in a live form id for try-it-out */
const SAMPLE_FORM_ID = '019f7135-2e57-7630-8cd7-af4f355204c2';
const SAMPLE_APPROVAL_ID = '019f7135-2e57-7630-8cd7-af4f355204c3';
const SAMPLE_TEMPLATE_ID = '019f7135-2e57-7630-8cd7-af4f355204c4';
const SAMPLE_FIELD_ID = '019f7135-2e57-7630-8cd7-af4f355204c5';

export class QuestionnaireAnswerDto {
  @ApiProperty({ format: 'uuid', example: SAMPLE_TEMPLATE_ID })
  formTemplateId: string;

  @ApiProperty({ format: 'uuid', example: SAMPLE_FIELD_ID })
  fieldId: string;

  /** Raw answer — mapped into valueText / valueNum / valueBool. */
  @ApiProperty({ example: 'Yes' })
  value: unknown;

  @ApiPropertyOptional({ nullable: true, example: null })
  optionValueRef?: string | null;
}

/**
 * POST /api/form-actions body.
 *
 * @remarks
 * - `formId` required; BE resolves current pending (or esign-initiated for completeStep) approval dynamically.
 * - comments / questionnaire / witness required only when the pending-row snapshot says so.
 * - `completeStep` is admin-only; comments optional (defaults to "Completed by admin").
 */
export class PerformFormActionRequestDto {
  @ApiProperty({ enum: FORM_ACTION_VALUES, example: 'approve' })
  action: FormActionType;

  @ApiProperty({ format: 'uuid', example: SAMPLE_FORM_ID })
  formId: string;

  @ApiPropertyOptional({
    nullable: true,
    example: 'Looks good, approved.',
  })
  comments?: string | null;

  @ApiPropertyOptional({ nullable: true, example: null })
  witnessName?: string | null;

  @ApiPropertyOptional({ nullable: true, example: null })
  witnessEmail?: string | null;

  @ApiPropertyOptional({ type: [QuestionnaireAnswerDto] })
  questionnaire?: QuestionnaireAnswerDto[];
}

export class PerformFormActionResponseDto {
  @ApiProperty({ enum: [true], example: true })
  ok: true;

  @ApiProperty({ enum: FORM_ACTION_VALUES, example: 'approve' })
  action: FormActionType;

  @ApiProperty({ format: 'uuid', example: SAMPLE_FORM_ID })
  formId: string;

  @ApiProperty({ example: 'in_progress' })
  formStatus: string;

  /** Resolved by BE (current pending approval id). */
  @ApiProperty({ format: 'uuid', example: SAMPLE_APPROVAL_ID })
  currentApprovalId: string;

  @ApiProperty({ example: 'approved' })
  levelStatus: string;

  /** True when level completed and next was opened (or form finished / esign stubbed). */
  @ApiProperty({ example: true })
  levelCompleted: boolean;

  @ApiProperty({ example: 'Approved successfully' })
  message: string;

  /**
   * Everyone/majority + e-sign: subset row id to use as envelope `levelKey`
   * for this voter's envelope.
   */
  @ApiPropertyOptional({ nullable: true, example: null })
  subsetId?: string | null;
  /** Magic-link URL when approve started an e-sign envelope. */
  @ApiPropertyOptional({ nullable: true, example: null })
  signUrl?: string | null;
};
