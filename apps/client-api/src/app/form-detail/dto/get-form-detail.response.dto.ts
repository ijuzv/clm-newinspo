import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FormDetailAiSummaryDto } from './form-detail-ai-summary.dto.js';

const SAMPLE_FORM_ID = '019f7135-2e57-7630-8cd7-af4f355204c2';
const SAMPLE_TEMPLATE_ID = '019f7135-2e57-7630-8cd7-af4f355204c4';
const SAMPLE_VENDOR_ID = '019f7135-2e57-7630-8cd7-af4f355204c7';
const SAMPLE_APPROVAL_ID = '019f7135-2e57-7630-8cd7-af4f355204c3';

export class FormDetailActionsDto {
  @ApiProperty({ example: true })
  isApprover: boolean;

  @ApiProperty({ example: true })
  isRejection: boolean;

  @ApiProperty({ example: true })
  isReferBack: boolean;

  @ApiProperty({ example: false })
  isEsignRequired: boolean;

  @ApiProperty({ example: false })
  isWitnessRequired: boolean;

  @ApiProperty({ example: true })
  isApproveComments: boolean;

  @ApiProperty({ example: false })
  isApproveQuestionnaire: boolean;

  @ApiProperty({ nullable: true, example: null })
  approveQuestionnaireId: string | null;

  @ApiProperty({ example: true })
  isRejectComments: boolean;

  @ApiProperty({ example: false })
  isRejectQuestionnaire: boolean;

  @ApiProperty({ nullable: true, example: null })
  rejectQuestionnaireId: string | null;

  @ApiProperty({ example: true })
  isReferBackComments: boolean;

  @ApiProperty({ example: false })
  isEdit: boolean;

  @ApiProperty({ example: false })
  isResendEsign: boolean;

  @ApiProperty({ example: false })
  isRestartWorkflow: boolean;

  /** Admin-only: finish the current live level without quorum / e-sign / comments. */
  @ApiProperty({ example: false })
  isCompleteStep: boolean;

  @ApiProperty({
    nullable: true,
    format: 'uuid',
    example: SAMPLE_APPROVAL_ID,
  })
  currentApprovalId: string | null;

  /** 1..N runtime step for this submission (matches workflowPreview.levelOrder). */
  @ApiProperty({ nullable: true, example: 1 })
  currentLevelOrder: number | null;

  /** Workflow template slot — DocuSeal / integrations only. */
  @ApiProperty({ nullable: true, example: 1 })
  currentSetupLevelOrder: number | null;

  @ApiProperty({
    nullable: true,
    enum: ['anyone', 'everyone', 'majority'],
    example: 'anyone',
  })
  groupApprovalResolution: 'anyone' | 'everyone' | 'majority' | null;

  /** My Request: download MSA PDF when an MSA attachment exists. */
  @ApiProperty({ example: true })
  msaDocument: boolean;

  /** My Request: upload signed PDF (manual/offline counterparty, status completed). */
  @ApiProperty({ example: false })
  msaUpload: boolean;

  /** My Request: requestor can retrigger online counterparty signing. */
  @ApiProperty({ example: false })
  counterPartyRetrigger: boolean;
}

export class FormDetailSummaryDto {
  @ApiProperty({ nullable: true, example: 'Jane Doe' })
  requestorName: string | null;

  @ApiProperty({ nullable: true, example: 'jane.doe@example.com' })
  requestorEmail: string | null;

  @ApiProperty({ nullable: true, example: 'Facilities' })
  departmentName: string | null;

  @ApiProperty({ nullable: true, example: 'FAC' })
  departmentCode: string | null;

  @ApiProperty({ nullable: true, example: 'Acme Supplies' })
  vendorName: string | null;

  @ApiProperty({ nullable: true, example: 'VND-1001' })
  vendorCode: string | null;

  @ApiProperty({ nullable: true, example: '2026-01-01' })
  contractStartDate: string | null;

  @ApiProperty({ nullable: true, example: '2026-12-31' })
  contractEndDate: string | null;

  @ApiProperty({ nullable: true, example: '125000' })
  contractValue: string | null;
}

export class FormDetailFieldDto {
  @ApiProperty({ example: 'contractTitle' })
  fieldKey: string;

  @ApiProperty({ nullable: true, example: 'Contract Title' })
  label: string | null;

  @ApiProperty({ nullable: true, example: 'text' })
  type: string | null;

  /** Lookup fields: resolved entity name when lookupOptionRef is set. */
  @ApiProperty({ example: 'Facilities MSA 2026' })
  value: unknown;

  @ApiProperty({ example: 'Facilities MSA 2026' })
  displayValue: string;
}

export class FormDetailHeaderFieldDto {
  @ApiProperty({ format: 'uuid', example: SAMPLE_TEMPLATE_ID })
  id: string;

  @ApiProperty({ example: 'header' })
  type: string;

  @ApiProperty({ nullable: true, example: 'Contract details' })
  label: string | null;

  @ApiProperty({ nullable: true, example: null })
  subtitle: string | null;

  @ApiProperty({ nullable: true, example: null })
  bannerVariant: string | null;
}

export class FormDetailAttachmentFileDto {
  @ApiProperty({ format: 'uuid', example: SAMPLE_APPROVAL_ID })
  id: string;

  @ApiProperty({ example: 'supporting' })
  kind: string;

  @ApiProperty({ nullable: true, example: 'supportingDoc' })
  fieldKey: string | null;

  @ApiProperty({ nullable: true, example: 'scope.pdf' })
  originalFileName: string | null;

  @ApiProperty({ nullable: true, example: 'https://example.com/scope.pdf' })
  downloadUrl: string | null;
}

export class FormDetailAttachmentsDto {
  @ApiProperty({ nullable: true, example: 'https://example.com/msa.pdf' })
  msaDocumentUrl: string | null;

  @ApiProperty({ nullable: true, example: null })
  signedDocumentUrl: string | null;

  @ApiPropertyOptional({ type: [FormDetailAttachmentFileDto] })
  files?: FormDetailAttachmentFileDto[];
}

export class FormDetailActivityDto {
  @ApiProperty({ example: SAMPLE_APPROVAL_ID })
  id: string;

  @ApiProperty({ example: 'approved' })
  type: string;

  @ApiProperty({ example: 'Approved' })
  label: string;

  @ApiProperty({ example: '2026-08-17T07:30:00.000Z' })
  at: string;

  @ApiProperty({ nullable: true, example: 'Jane Doe' })
  actorName: string | null;

  @ApiProperty({ nullable: true, example: 'Requestor' })
  actorRole: string | null;

  @ApiProperty({ nullable: true, example: 'Facilities' })
  actorDepartment: string | null;

  @ApiProperty({ nullable: true, example: 'Looks good.' })
  comments: string | null;
}

export class FormDetailQuestionnaireFieldDto {
  @ApiProperty({ nullable: true, example: 'q1' })
  fieldKey: string | null;

  @ApiProperty({ nullable: true, example: 'Conflict of interest?' })
  label: string | null;

  @ApiProperty({ nullable: true, example: 'text' })
  type: string | null;

  @ApiProperty({ example: 'No' })
  value: unknown;

  @ApiProperty({ example: 'No' })
  displayValue: string;
}

export class FormDetailQuestionnaireDto {
  @ApiProperty({ format: 'uuid', example: SAMPLE_APPROVAL_ID })
  approvalId: string;

  @ApiProperty({ example: 'approved' })
  approvalStatus: string;

  /** Runtime step 1..N for this submission. */
  @ApiProperty({ nullable: true, example: 1 })
  levelOrder: number | null;

  /** Template workflowLevels.levelOrder setup slot. */
  @ApiProperty({ nullable: true, example: 1 })
  setupLevelOrder: number | null;

  @ApiProperty({ nullable: true, format: 'uuid', example: SAMPLE_TEMPLATE_ID })
  formTemplateId: string | null;

  @ApiProperty({ type: [FormDetailQuestionnaireFieldDto] })
  fields: FormDetailQuestionnaireFieldDto[];
}

export class FormDetailWorkflowLevelDto {
  @ApiProperty({ format: 'uuid', example: SAMPLE_APPROVAL_ID })
  id: string;

  /** Runtime step 1..N for this submission (UI). */
  @ApiProperty({ example: 1 })
  levelOrder: number;

  /** Template workflowLevels.levelOrder setup slot (DocuSeal / integrations). */
  @ApiProperty({ example: 1 })
  setupLevelOrder: number;

  @ApiProperty({ nullable: true, example: 'Legal' })
  roleName: string | null;

  @ApiProperty({ example: 'role' })
  approverType: string;

  @ApiProperty({ example: 'pending' })
  status: string;
}

export class FormDetailWorkflowPreviewDto {
  @ApiProperty({ format: 'uuid', example: SAMPLE_TEMPLATE_ID })
  id: string;

  @ApiProperty({ example: 'Standard MSA workflow' })
  name: string;

  @ApiProperty({ type: [FormDetailWorkflowLevelDto] })
  levels: FormDetailWorkflowLevelDto[];
}

export class FormDetailRfpOverviewDto {
  @ApiProperty({ format: 'uuid' })
  rfpSubmissionId!: string;

  @ApiProperty({ nullable: true, example: 'RFP-2026-001' })
  rfpNumber!: string | null;

  @ApiProperty({ nullable: true, example: 'Office supplies RFP' })
  rfpName!: string | null;

  @ApiProperty({ nullable: true, example: 'awarded' })
  status!: string | null;

  @ApiProperty({ nullable: true })
  description!: string | null;

  @ApiProperty({ nullable: true, example: 'Jane Doe' })
  requesterName!: string | null;

  @ApiProperty({ nullable: true, example: 'Facilities' })
  departmentName!: string | null;

  @ApiProperty({ nullable: true, example: 'FAC' })
  departmentCode!: string | null;

  @ApiProperty({ nullable: true, example: '50000' })
  maximumBudget!: string | null;

  @ApiProperty({ nullable: true, example: 'USD' })
  currency!: string | null;

  @ApiProperty({ nullable: true, example: '2026-06-30' })
  submissionDeadline!: string | null;

  @ApiProperty({ nullable: true, example: 'Acme Supplies' })
  awardedVendorName!: string | null;

  @ApiProperty({ nullable: true, example: 'VND-1001' })
  awardedVendorCode!: string | null;
}

export class FormDetailResponseDto {
  @ApiProperty({ format: 'uuid', example: SAMPLE_FORM_ID })
  id: string;

  @ApiProperty({ format: 'uuid', example: SAMPLE_TEMPLATE_ID })
  formTemplateId: string;

  @ApiProperty({ format: 'uuid', example: SAMPLE_VENDOR_ID })
  vendorId: string;

  @ApiProperty({ example: 'in_progress' })
  status: string;

  @ApiProperty({ example: true })
  isActive: boolean;

  @ApiProperty({ example: '2026-08-01T09:00:00.000Z' })
  createdAt: string;

  @ApiProperty({ example: '2026-08-17T07:30:00.000Z' })
  updatedAt: string;

  /** Display name (first + last); not the profile id. */
  @ApiProperty({ nullable: true, example: 'Jane Doe' })
  createdBy: string | null;

  /** Display name (first + last); not the profile id. */
  @ApiProperty({ nullable: true, example: 'Jane Doe' })
  updatedBy: string | null;

  /** Temporary: full submission id until product number format exists. */
  @ApiProperty({ example: SAMPLE_FORM_ID })
  reference: string;

  @ApiProperty({ example: 'Facilities MSA 2026' })
  title: string;

  /** Form template title — used with `title` for "Contract Name / Template Name". */
  @ApiPropertyOptional({ example: 'Legal Services Agreement' })
  formTemplateTitle?: string | null;

  @ApiProperty({ type: FormDetailSummaryDto })
  summary: FormDetailSummaryDto;

  @ApiProperty({ type: [FormDetailFieldDto] })
  details: FormDetailFieldDto[];

  @ApiProperty({ type: [FormDetailHeaderFieldDto] })
  headerFields: FormDetailHeaderFieldDto[];

  @ApiProperty({ type: FormDetailAttachmentsDto })
  attachments: FormDetailAttachmentsDto;

  @ApiProperty({ type: [FormDetailActivityDto] })
  activity: FormDetailActivityDto[];

  @ApiProperty({ type: [FormDetailQuestionnaireDto] })
  questionnaires: FormDetailQuestionnaireDto[];

  @ApiProperty({ nullable: true, type: FormDetailWorkflowPreviewDto })
  workflowPreview: FormDetailWorkflowPreviewDto | null;

  @ApiProperty({ type: FormDetailActionsDto })
  actions: FormDetailActionsDto;

  @ApiProperty({ type: FormDetailAiSummaryDto })
  aiSummary: FormDetailAiSummaryDto;

  @ApiPropertyOptional({ nullable: true, format: 'uuid' })
  rfpSubmissionId?: string | null;

  @ApiPropertyOptional({ nullable: true, type: FormDetailRfpOverviewDto })
  rfpOverview?: FormDetailRfpOverviewDto | null;
}

/** Contract detail without `aiSummary` — input to summarize before the field is attached. */
export type FormDetailForAiSummary = Omit<FormDetailResponseDto, 'aiSummary'>;
