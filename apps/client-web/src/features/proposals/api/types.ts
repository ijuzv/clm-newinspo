export type ProposalStatus =
  | 'draft'
  | 'submitted'
  | 'open'
  | 'pending approval'
  | 'under review'
  | 'shortlisted'
  | 'rejected'
  | 'selected'
  | 'withdrawn'
  | 'declined'
  | string;

export type ProposalHistoryItem = {
  sourceId: string;
  rfpSubmissionId: string;
  status: string | null;
  actionType: 'INSERT' | 'UPDATE';
  userName: string | null;
  userEmail: string | null;
  updatedAt: string;
  historyAt: string;
  Vendor: string | null;
  invitationAt: string | null;
  viewedAt: string | null;
  respondedAt: string | null;
  declinedAt: string | null;
  expiredAt: string | null;
  declineReason: string | null;
  closedAt: string | null;
};

export type ProposalRfpOption = {
  id: string;
  rfpName: string | null;
  rfpNumber: string | null;
  rfpStatus: string | null;
  rfpCategory?: string | null;
  departmentName?: string | null;
  createdByName?: string | null;
  submissionStartDate: string | null;
  submissionDeadline: string | null;
  evaluationStartDate?: string | null;
  proposalTemplateId?: string | null;
  existingProposalId?: string | null;
  proposalStatus?: string | null;
  invitationStatus?: string | null;
  declineReason?: string | null;
  canDecline?: boolean;
  canEdit?: boolean;
  canWithdraw?: boolean;
  canAskVendorClarification?: boolean;
};

export type VendorRfpOpenResponse = {
  rfpSubmissionId: string;
  rfpName: string | null;
  rfpNumber: string | null;
  rfpStatus: string | null;
  submissionStartDate: string | null;
  submissionDeadline: string | null;
  evaluationStartDate?: string | null;
  proposalTemplateId: string | null;
  existingProposalId: string | null;
  invitationStatus: string | null;
  canDecline: boolean;
  canEdit: boolean;
  canWithdraw: boolean;
  canAskVendorClarification: boolean;
  editable: boolean;
};

export type ProposalRow = {
  id: string;
  proposalCode: string | null;
  rfpSubmissionId: string | null;
  vendorId: string | null;
  proposalDate: string | null;
  currency: string | null;
  proposalSummary: string | null;
  proposedSolution: string | null;
  proposalAmount: number | string;
  declaration: boolean | null;
  vendorRepresentativeName: string | null;
  vendorRepresentativeEmail: string | null;
  status: ProposalStatus | null;
  showPricingCriteria?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  rfpSubmissions?: {
    rfpName: string | null;
    rfpNumber: string | null;
    rfpStatus: string | null;
    rfpCategory?: string | null;
    description?: string | null;
    scopeOfWork?: string | null;
    departmentName?: string | null;
    createdByName?: string | null;
    departments?: { name: string | null } | null;
    userProfiles_rfpSubmissions_createdByTouserProfiles?: {
      firstName: string | null;
      lastName: string | null;
    } | null;
    submissionStartDate: string | null;
    submissionDeadline: string | null;
    evaluationStartDate?: string | null;
    proposalTemplateId?: string | null;
  } | null;
  organisations?: {
    organisationName: string;
    organisationCode: string;
  } | null;
};

export type ProposalDocument = {
  id: string;
  kind: string;
  fieldKey: string | null;
  originalFileName: string | null;
  downloadUrl: string | null;
};

export type ProposalWorkflowStep = {
  kind: 'proposal' | 'evaluation' | 'award';
  id: string;
  label: string;
  status: 'pending' | 'in_progress' | 'completed' | 'rejected';
  levelOrder: number | null;
  isFinalApprover?: boolean;
};

export type ProposalDetail = ProposalRow & {
  proposalTemplateId: string | null;
  rfpTemplateId?: string | null;
  payload: Record<string, unknown>;
  rfpPayload?: Record<string, unknown>;
  showPricingCriteria?: boolean;
  editable: boolean;
  invitationStatus?: string | null;
  declineReason?: string | null;
  withdrawReason?: string | null;
  canDecline?: boolean;
  canEdit?: boolean;
  canWithdraw?: boolean;
  canAskVendorClarification?: boolean;
  documents?: ProposalDocument[];
  /** RFP form file attachments (with download URLs) for the overview Attachments card. */
  rfpAttachments?: ProposalDocument[];
  workflow?: { steps: ProposalWorkflowStep[] };
  proposalSubmissionResponses: Array<{
    fieldId: string;
    valueText: string | null;
    valueNum: number | null;
    valueBool: boolean | null;
    valueDate: string | null;
    valueTs: string | null;
  }>;
};

/** Present only when the list was requested with `page`. */
export type ProposalListPage = {
  total?: number;
  page?: number;
  pageSize?: number;
};

export type ProposalListParams = {
  page: number;
  pageSize: number;
  status?: string;
  search?: string;
};

export type ProposalListResponse = ProposalListPage & {
  isVendor: boolean;
  /** Present for internal lists — options for the RFP filter. */
  rfps?: ProposalRfpOption[];
  proposals: ProposalRow[];
};

/** Subset of GET `/api/ask-ai/proposals` rows used by the Ask AI context picker. */
export type AskAiProposalSearchRow = {
  proposalSubmissionId: string;
  proposalCode: string | null;
  rfpNumber: string | null;
  rfpName: string | null;
  vendorName: string | null;
};

export type AskAiProposalSearchResponse = {
  totalSubmissions: number;
  items: AskAiProposalSearchRow[];
};

export type ProposalSaveStatus = 'draft' | 'submit';

export type SaveProposalBody = {
  status: ProposalSaveStatus;
  payload: Record<string, unknown>;
  showPricingCriteria?: boolean;
};

export type CreateProposalBody = {
  rfpSubmissionId: string;
  status?: ProposalSaveStatus;
  payload?: Record<string, unknown>;
  showPricingCriteria?: boolean;
};
