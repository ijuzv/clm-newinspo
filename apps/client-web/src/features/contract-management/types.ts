export type FormSubmissionSummary = {
  requestorName: string | null;
  requestorEmail: string | null;
  departmentName: string | null;
  departmentCode: string | null;
  vendorName: string | null;
  vendorCode: string | null;
  contractStartDate: string | null;
  contractEndDate: string | null;
  contractValue: string | null;
};

export type FormSubmissionDetailField = {
  fieldKey: string;
  label: string | null;
  type: string | null;
  value: unknown;
  displayValue: string;
};

export type FormSubmissionHeaderField = {
  id: string;
  type: string;
  label: string | null;
  subtitle: string | null;
  bannerVariant: string | null;
};

export type FormSubmissionAttachments = {
  msaDocumentUrl: string | null;
  signedDocumentUrl: string | null;
  files?: Array<{
    id: string;
    kind: string;
    fieldKey: string | null;
    originalFileName: string | null;
    downloadUrl: string | null;
  }>;
};

export type FormSubmissionActivityItem = {
  id: string;
  type: string;
  label: string;
  at: string;
  actorName: string | null;
  actorRole: string | null;
  actorDepartment: string | null;
  comments?: string | null;
};

export type FormSubmissionQuestionnaire = {
  approvalId: string;
  approvalStatus: string;
  levelOrder: number | null;
  setupLevelOrder?: number | null;
  formTemplateId: string | null;
  fields: Array<{
    fieldKey: string | null;
    label: string | null;
    type: string | null;
    value: unknown;
    displayValue: string;
  }>;
};

/** Standalone questionnaire GET response (approve/decline modal). */
export type GetQuestionnairePayloadResult = {
  formTemplateId: string;
  title: string;
  schema: unknown;
  payload: Record<string, unknown>;
  fields: Array<{
    fieldKey: string | null;
    label: string | null;
    type: string | null;
    value: unknown;
    displayValue: string;
  }>;
};

export type FormSubmissionWorkflowPreview = {
  id: string;
  name: string;
  levels: Array<{
    id: string;
    levelOrder: number;
    setupLevelOrder?: number;
    roleName: string | null;
    approverType: string;
    status: string;
  }>;
};

export type FormSubmissionActions = {
  isApprover: boolean;
  isRejection: boolean;
  isReferBack: boolean;
  isEsignRequired: boolean;
  isWitnessRequired: boolean;
  isApproveComments: boolean;
  isApproveQuestionnaire: boolean;
  approveQuestionnaireId: string | null;
  isRejectComments: boolean;
  isRejectQuestionnaire: boolean;
  rejectQuestionnaireId: string | null;
  isReferBackComments: boolean;
  /** From form-detail API — prefer over draft status heuristics. */
  isEdit?: boolean;
  /** @deprecated Prefer isResendEsign / isRestartWorkflow. */
  retrigger?: boolean;
  isResendEsign?: boolean;
  isRestartWorkflow?: boolean;
  /** Admin-only: finish the current live level without quorum / e-sign. */
  isCompleteStep?: boolean;
  currentApprovalId?: string | null;
  currentLevelOrder?: number | null;
  currentSetupLevelOrder?: number | null;
  groupApprovalResolution?: 'anyone' | 'everyone' | 'majority' | null;
  msaDocument?: boolean;
  msaUpload?: boolean;
  counterPartyRetrigger?: boolean;
};

export type FormDetailAiSummary = {
  purpose: string;
  attachmentBrief: string;
  findings: ContractAiFinding[];
  generatedAt: string;
  supportingDocuments: SupportingDocumentItem[] | null;
};

export type FormDetailRfpOverview = {
  rfpSubmissionId: string;
  rfpNumber: string | null;
  rfpName: string | null;
  status: string | null;
  description: string | null;
  requesterName: string | null;
  departmentName: string | null;
  departmentCode: string | null;
  maximumBudget: string | null;
  currency: string | null;
  submissionDeadline: string | null;
  awardedVendorName: string | null;
  awardedVendorCode: string | null;
};

export type GetFormSubmissionResult = {
  id: string;
  formTemplateId: string;
  vendorId: string;
  status: string;
  isActive: boolean;
  /** Optional until detail API returns it; draft status also enables Edit. */
  isEditable?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  reference: string;
  title: string;
  /** Form template title for "Contract Name / Template Name" overview. */
  formTemplateTitle?: string | null;
  summary: FormSubmissionSummary;
  details: FormSubmissionDetailField[];
  headerFields: FormSubmissionHeaderField[];
  attachments: FormSubmissionAttachments;
  activity: FormSubmissionActivityItem[];
  questionnaires: FormSubmissionQuestionnaire[];
  workflowPreview: FormSubmissionWorkflowPreview | null;
  actions: FormSubmissionActions;
  aiSummary: FormDetailAiSummary;
  rfpSubmissionId?: string | null;
  rfpOverview?: FormDetailRfpOverview | null;
};

export type ContractAiFindingSeverity = 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export type ContractAiFinding = {
  code: string;
  severity: ContractAiFindingSeverity;
  category: string;
  message: string;
  params?: Record<string, string | number>;
};

/** @deprecated Use FormDetailAiSummary from GET /form-detail/:id */
export type ContractAiSummaryResult = FormDetailAiSummary;

export type SupportingDocumentItem = {
  fileAttachmentId: string;
  fileName: string;
  summary: string | null;
  status: string | null;
  processingError?: string | null;
};
