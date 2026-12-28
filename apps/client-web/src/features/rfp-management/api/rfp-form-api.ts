import { clientFetch, clientFetchBlob } from '../../../lib/query.js';
import type {
  PerformFormActionBody,
  PerformFormActionResult,
} from '../../contract-management/api/form-actions-api.js';
import type { FormSubmissionQuestionnaire } from '../../contract-management/types.js';
import { RFP_TAB_PERMISSIONS } from '../../../lib/permissions/index.js';
import type { RfpListTab } from '../lib/rfp-list-tabs.js';

export function toRfpDetailApiTabType(tabType: RfpListTab | undefined): string {
  if (tabType && RFP_TAB_PERMISSIONS[tabType]) {
    return RFP_TAB_PERMISSIONS[tabType];
  }
  return RFP_TAB_PERMISSIONS.myRequest;
}

export type SaveRfpFormAttachment = {
  fileKey: string;
  fieldKey?: string;
  originalFileName?: string;
  contentType?: string;
  sizeBytes?: number;
};

export type SaveRfpFormBody = {
  formTemplateId: string;
  payload: Record<string, unknown>;
  attachments?: SaveRfpFormAttachment[];
};

export type SaveRfpFormResult = {
  id: string;
  formTemplateId: string;
  status: string;
  message: string;
};

export type GetRfpFormResult = {
  id: string;
  formTemplateId: string;
  rfpName: string | null;
  rfpNumber: string | null;
  status: string;
  isActive: boolean;
  payload: Record<string, unknown>;
  submissionDeadline?: string | null;
  evaluationStartDate?: string | null;
  canExtendDeadline?: boolean;
};

export type RfpDetailField = {
  fieldKey: string;
  label: string | null;
  type: string | null;
  value: unknown;
  displayValue: string;
};

/** Proposal row from GET /rfp/:id/detail (join to invitations via vendorId). */
export type RfpDetailProposal = {
  id: string;
  vendorId: string | null;
  name: string | null;
  logoUrl?: string | null;
  contactPersonName?: string | null;
  email?: string | null;
  proposalAmount: string | null;
  submittedDate: string | null;
  withdrawDate: string | null;
  declinedDate: string | null;
  proposalStatus: string | null;
  clarifications?: { unanswered: number; answered: number };
  canEvaluate: boolean;
  canSelectProposal: boolean;
  /** Show View on any list tab when true. */
  isView?: boolean;
  /** Proposal code when API provides it. */
  proposalNumber?: string | null;
  recommendation?: string | null;
  myScore?: number | null;
  aiScore?: number | null;
  aiScoreStatus?: string | null;
};

/** @deprecated Prefer RfpDetailProposal — kept for older call sites. */
export type RfpDetailVendor = RfpDetailProposal & {
  code?: string | null;
  invitationStatus?: string | null;
};

export type RfpDetailActions = {
  isApprover: boolean;
  isRejection: boolean;
  isReferBack: boolean;
  isCompleteStep: boolean;
  isEdit: boolean;
  isFinalApprover: boolean;
  isApproveComments?: boolean;
  isApproveQuestionnaire?: boolean;
  approveQuestionnaireId?: string | null;
  isRejectComments?: boolean;
  isRejectQuestionnaire?: boolean;
  rejectQuestionnaireId?: string | null;
  isReferBackComments?: boolean;
  canExtendDeadline: boolean;
  canRespondClarification: boolean;
  canEvaluate: boolean;
  canCompleteEvaluation: boolean;
  canSkipEvaluation: boolean;
  canSelectProposal: boolean;
  canAwardProposal: boolean;
  canCancelRfp: boolean;
  canEscalate: boolean;
  hasContractSubmission: boolean;
};

export type EscalateFinalAwardResult = {
  success: true;
};

export type RfpLinkedContractSubmission = {
  id: string;
  reference: string;
  title: string;
  status: string;
  isActive: boolean;
  vendorName: string | null;
  vendorCode: string | null;
  departmentName: string | null;
  departmentCode: string | null;
  contractValue: string | null;
  contractStartDate: string | null;
  contractEndDate: string | null;
  createdAt: string;
  createdBy: string | null;
};

export type RfpDetailCriteria = {
  id: string;
  criteria: string | null;
  description: string | null;
  weight: number | null;
  score: number | null;
};

export type RfpDetailAttachment = {
  id: string;
  kind: string;
  fieldKey: string | null;
  originalFileName: string | null;
  downloadUrl: string | null;
};

export type RfpDetailWorkflowStep = {
  kind: 'rfp_approval' | 'vendors' | 'evaluation' | 'award';
  id: string;
  label: string;
  status: 'pending' | 'in_progress' | 'completed' | 'rejected';
  levelOrder: number | null;
  isFinalApprover?: boolean;
};

export type RfpDetailActivity = {
  id: string;
  type: string;
  label: string;
  at: string;
  actorName: string | null;
  comments: string | null;
  /** Optional UI status (e.g. synthetic RFP origin). */
  status?: string | null;
};

export type RfpHistoryItem = {
  id: string;
  type: string;
  label: string;
  at: string;
  actorName: string | null;
  actorRole: string | null;
  actorDepartment: string | null;
  comments: string | null;
};

export type EvaluationComparisonEval = {
  evaluationId: string;
  levelOrder: number;
  evaluatorLabel: string;
  evaluatorName: string | null;
  recommendation: string | null;
  score: number | null;
  comments: string | null;
  cellStatus: string;
};

export type EvaluationComparisonProposal = {
  proposalId: string;
  vendorId: string | null;
  vendorName: string | null;
  proposalStatus: string | null;
  proposalAmount: string | null;
  currency: string | null;
  finalStatus: string;
  score: number | null;
  evaluations: EvaluationComparisonEval[];
};

export type EvaluationComparisonResult = {
  rfpId: string;
  rfpStatus: string;
  proposals: EvaluationComparisonProposal[];
};

export type RfpDetailInvitation = {
  id: string;
  vendorId: string;
  name: string;
  code: string | null;
  logoUrl?: string | null;
  contactPersonName?: string | null;
  email?: string | null;
  invitationStatus: string | null;
  viewedAt: string | null;
  respondedAt: string | null;
  declinedAt: string | null;
  invitationAt?: string | null;
  expiredAt?: string | null;
  clarifications?: { unanswered: number; answered: number };
};

export type RfpDetailVendorSummary = {
  totalInvited: number;
  viewed: number;
  responded: number;
  declined: number;
  proposalsSubmitted: number;
};

export type RfpDetailSummary = {
  rfpName: string | null;
  rfpNumber: string | null;
  rfpCategory: string | null;
  rfpType: string | null;
  priority: string | null;
  description: string | null;
  requesterName: string | null;
  requesterEmail: string | null;
  department: string | null;
  budgetType: string | null;
  maximumBudget: string | null;
  currency: string | null;
  taxIncluded: boolean | null;
  rfpStatus: string | null;
  evaluationComments: string | null;
  isEvaluationCriteriaEnabled: boolean | null;
  proposalTemplateId: string | null;
  evaluationTemplateId: string | null;
};

export type RfpDetailRequirements = {
  scopeOfWork: string | null;
  businessRequirements: string | null;
  expectedDeliverables: string | null;
  requiredServices: string | null;
  expectedOutcomes: string | null;
};

export type RfpDetailTimeline = {
  submissionStartDate: string | null;
  submissionDeadline: string | null;
  evaluationStartDate: string | null;
};

export type GetRfpFormDetailResult = {
  id: string;
  formTemplateId: string;
  /** Top-level display name from GET /rfp/:id/detail */
  name: string | null;
  rfpNumber: string | null;
  status: string;
  canInviteVendor?: boolean;
  isInviteVendorWarning?: boolean;
  inviteVendorWarningMessage?: string | null;
  /** Requestor My Request: early-start evaluation while RFP is still open. */
  canStartEvaluationWorkflow?: boolean;
  isEvaluationWorkflowWarning?: boolean;
  evaluationWorkflowWarningMessage?: string | null;
  isWarning?: boolean;
  warningMessage?: string | null;
  isActive: boolean;
  isWorkflowApprovalMapped: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  canExtendDeadline: boolean;
  summary: RfpDetailSummary;
  requirements: RfpDetailRequirements;
  timeline: RfpDetailTimeline;
  details: RfpDetailField[];
  headerFields: Array<{
    id: string;
    type: string;
    label: string | null;
    subtitle: string | null;
    bannerVariant: string | null;
  }>;
  invitations: RfpDetailInvitation[];
  proposals: RfpDetailProposal[];
  vendorSummary: RfpDetailVendorSummary;
  evaluationCriteria: RfpDetailCriteria[];
  attachments: RfpDetailAttachment[];
  workflow: { steps: RfpDetailWorkflowStep[] };
  activity: RfpDetailActivity[];
  questionnaires: FormSubmissionQuestionnaire[];
  actions: RfpDetailActions;
  contractSubmission: RfpLinkedContractSubmission | null;
};

/** GET /rfp/:rfpId/proposals/:proposalId/detail */
export type RfpProposalDetailActions = {
  canRecommend: boolean;
  canDoNotRecommend: boolean;
  canAskClarification: boolean;
  canAwardProposal: boolean;
};

export type RfpProposalDetailDocument = {
  id: string;
  name: string | null;
  downloadUrl: string | null;
};

export type RfpProposalDetailEvaluationSummary = {
  evaluationId: string;
  evaluatorLabel: string;
  score: number | null;
  recommendation: string | null;
  comments: string | null;
  proposalStatus: string | null;
};

export type RfpProposalDetailMyEvaluationScore = {
  criteriaId: string;
  criteria: string | null;
  description: string | null;
  weight: number | null;
  maximumScore: number | null;
  score: number | null;
};

export type RfpProposalDetailMyEvaluation = {
  recommendation: string | null;
  comments: string | null;
  scores: RfpProposalDetailMyEvaluationScore[];
};

export type GetRfpProposalDetailResult = {
  rfpId: string;
  proposalId: string;
  isWarning?: boolean;
  warningMessage?: string | null;
  closedAt?: string | null;
  proposal: {
    vendorId: string | null;
    vendorName: string | null;
    proposalNumber: string | null;
    proposalStatus: string | null;
    proposalAmount: string | null;
    currency: string | null;
    submittedDate: string | null;
    rfpStatus: string | null;
    proposalSummary?: string | null;
    proposedSolution?: string | null;
  };
  details: RfpDetailField[];
  documents: RfpProposalDetailDocument[];
  actions: RfpProposalDetailActions;
  evaluationSummary: RfpProposalDetailEvaluationSummary[];
  /** Filled for non-final My Approvals evaluators; otherwise `{}`. */
  myEvaluation?: RfpProposalDetailMyEvaluation | Record<string, never>;
  aiReport?: RfpProposalAiReport | null;
};

export type RfpProposalAiEvidence = {
  kind: string;
  chunkId?: string | null;
  fieldKey?: string | null;
  label?: string | null;
  page?: number | null;
  fileName?: string | null;
  quote?: string | null;
};

export type RfpProposalAiFinding = {
  fieldKey: string;
  label: string | null;
  result: string;
  explanation: string | null;
  evidence: RfpProposalAiEvidence[];
};

export type RfpProposalAiScoreRow = {
  criteriaId: string;
  criteria: string | null;
  weight: number | null;
  score: number | null;
  weightedPoints: number | null;
  explanation: string | null;
  evidence: RfpProposalAiEvidence[];
};

export type RfpProposalAiBenefit = {
  text: string;
  evidence: RfpProposalAiEvidence[];
};

export type RfpProposalAiReport = {
  status: string;
  findings: RfpProposalAiFinding[];
  scorecard: {
    rows: RfpProposalAiScoreRow[];
    total: number | null;
  } | null;
  additionalBenefits?: RfpProposalAiBenefit[];
};

export type RfpListApiItem = {
  id: string;
  rfpName: string | null;
  rfpNumber: string | null;
  status: string;
  category: string | null;
  rfpType: string | null;
  priority: string | null;
  department: string | null;
  submissionStartDate: string | null;
  submissionDeadline: string | null;
  budgetType: string | null;
  currency: string | null;
  requesterName: string | null;
  invitedVendorCount: number;
  createdAt: string | null;
  updatedAt: string | null;
};

export type RfpListApiResponse = {
  items: RfpListApiItem[];
  total: number;
  limit: number;
  offset: number;
};

export type RfpListApiParams = {
  /** Permission component code, e.g. `view_rfp_my_request_tab`. */
  tabType: string;
  limit?: number;
  offset?: number;
  status?: string;
  departmentName?: string;
  deadlineFrom?: string;
  deadlineTo?: string;
  /** Contains match on RFP number, name, department, requester, category. */
  search?: string;
};

function toListQuery(params: RfpListApiParams): string {
  const qs = new URLSearchParams();
  qs.set('tabType', params.tabType);
  qs.set('limit', String(params.limit ?? 10));
  qs.set('offset', String(params.offset ?? 1));
  if (params.status) qs.set('status', params.status);
  if (params.departmentName) qs.set('departmentName', params.departmentName);
  if (params.deadlineFrom) qs.set('deadlineFrom', params.deadlineFrom);
  if (params.deadlineTo) qs.set('deadlineTo', params.deadlineTo);
  if (params.search) qs.set('search', params.search);
  return qs.toString();
}

export const rfpFormApi = {
  list: (params: RfpListApiParams) =>
    clientFetch<RfpListApiResponse>(`/rfp?${toListQuery(params)}`),

  getById: (id: string) => clientFetch<GetRfpFormResult>(`/rfp/${id}`),

  getDetail: (id: string, tabType: RfpListTab | undefined) => {
    const qs = new URLSearchParams({
      tabType: toRfpDetailApiTabType(tabType),
    });
    return clientFetch<GetRfpFormDetailResult>(`/rfp/${id}/detail?${qs.toString()}`);
  },

  downloadAttachmentsZip: (id: string, tabType: RfpListTab | undefined) => {
    const qs = new URLSearchParams({
      tabType: toRfpDetailApiTabType(tabType),
    });
    return clientFetchBlob(`/rfp/${id}/attachments.zip?${qs.toString()}`);
  },

  getProposalDetail: (
    rfpId: string,
    proposalId: string,
    tabType: RfpListTab | undefined,
  ) => {
    const qs = new URLSearchParams({
      tabType: toRfpDetailApiTabType(tabType),
    });
    return clientFetch<GetRfpProposalDetailResult>(
      `/rfp/${rfpId}/proposals/${proposalId}/detail?${qs.toString()}`,
    );
  },

  performAction: (body: PerformFormActionBody) =>
    clientFetch<PerformFormActionResult>('/rfp/actions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  createDraft: (body: SaveRfpFormBody) =>
    clientFetch<SaveRfpFormResult>('/rfp/draft', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateDraft: (id: string, body: SaveRfpFormBody) =>
    clientFetch<SaveRfpFormResult>(`/rfp/${id}/draft`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  submit: (body: SaveRfpFormBody) =>
    clientFetch<SaveRfpFormResult>('/rfp', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  submitDraft: (id: string, body: SaveRfpFormBody) =>
    clientFetch<SaveRfpFormResult>(`/rfp/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  /** Refer-back resubmit — PUT /rfp/:id */
  updateInReferback: (id: string, body: SaveRfpFormBody) =>
    clientFetch<SaveRfpFormResult>(`/rfp/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  extendDeadline: (id: string, submissionDeadline: string) =>
    clientFetch<{
      id: string;
      status: string;
      submissionDeadline: string;
      message: string;
    }>(`/rfp/${id}/extend-deadline`, {
      method: 'POST',
      body: JSON.stringify({ submissionDeadline }),
    }),

  cancel: (
    id: string,
    body: { type: string; comments: string; tabType: string },
  ) =>
    clientFetch<{ id: string; status: string; message: string }>(
      `/rfp/${id}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  escalateFinalAward: (id: string, body: { comment?: string }) =>
    clientFetch<EscalateFinalAwardResult>(`/rfp/${id}/escalate-final-award`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getHistory: (id: string) =>
    clientFetch<RfpHistoryItem[]>(`/rfp/${id}/history`),

  getVendorProposalHistory: (rfpId: string, vendorId: string) =>
    clientFetch<RfpHistoryItem[]>(`/rfp/${rfpId}/vendors/${vendorId}/history`),

  getEvaluationComparison: (rfpId: string, tabType: RfpListTab | undefined) => {
    const qs = new URLSearchParams({ tabType: toRfpDetailApiTabType(tabType) });
    return clientFetch<EvaluationComparisonResult>(
      `/rfp/${rfpId}/evaluation-comparison?${qs.toString()}`,
    );
  },

  startEvaluation: (id: string) =>
    clientFetch<{
      id: string;
      status: string;
      evaluationWorkflowStarted: boolean;
      pendingVendorsNotified: number;
      message: string;
    }>(`/rfp/${id}/start-evaluation`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  inviteVendors: (id: string, body: { type: string; submissionDeadline?: string }) =>
    clientFetch<{
      id: string;
      status: string;
      submissionDeadline: string | null;
      invitationsMovedToInvited: number;
      inviteEmailsSent: number;
      message: string;
    }>(`/rfp/${id}/invite-vendors`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
