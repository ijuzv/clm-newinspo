/** UI-only RFP workflow wireframe types — no API. */

export type WireScreen = 'approval' | 'evaluation';

export type WorkflowStage =
  | 'rfp_approval'
  | 'vendor_response'
  | 'proposal_evaluation'
  | 'rfp_evaluation'
  | 'awarded';

export type ApprovalStepStatus =
  | 'completed'
  | 'pending'
  | 'waiting'
  | 'waiting_clarification'
  | 'force_continued';

export type Recommendation =
  | 'recommended'
  | 'not_recommended'
  | 'recommended_with_conditions'
  | null;

export type RfpApprovalStep = {
  id: string;
  label: string;
  role: string;
  status: ApprovalStepStatus;
};

export type ProposalApprovalStep = {
  id: string;
  level: number;
  role: string;
  status: ApprovalStepStatus;
  recommendation: Recommendation;
  comment?: string;
};

export type Clarification = {
  id: string;
  proposalId: string;
  askedBy: string;
  question: string;
  answer?: string;
  status: 'open' | 'answered';
};

export type ProposalScores = {
  technical: number;
  commercial: number;
  delivery: number;
  compliance: number;
};

export type ProposalLineItem = { component: string; amount: number };

export type ProposalEvalRow = {
  area: string;
  weight: string;
  score: string;
};

/** Rich proposal packet shown in the drawer (wireframe mock). */
export type WireProposalDetail = {
  proposalCode: string;
  proposalTitle: string;
  client: string;
  clientIndustry: string;
  proposalType: string;
  contractDuration: string;
  proposalOwner: string;
  salesAccountManager: string;
  technicalLead: string;
  submissionDate: string;
  evaluationMethod: string;
  commercialWeight: string;
  technicalWeight: string;
  deliveryWeight: string;
  executiveSummary: string;
  proposedSolution: string;
  commercialLines: ProposalLineItem[];
  implementationTotal: number;
  annualSubscription: number;
  year1Total: number;
  evaluationRows: ProposalEvalRow[];
  overallWeightedScore: string;
  team: { role: string; name: string }[];
  risks: string[];
};

export type WireProposal = {
  id: string;
  vendorName: string;
  received: boolean;
  value: number | null;
  currency: string;
  workflowStatus:
    | 'not_submitted'
    | 'pending'
    | 'clarification'
    | 'recommended'
    | 'not_recommended'
    | 'recommended_with_conditions';
  approvalSteps: ProposalApprovalStep[];
  scores: ProposalScores | null;
  comment: string;
  attachmentCount: number;
  detail: WireProposalDetail | null;
};

/** Invited vendor / client invite shown on RFP Approval. */
export type WireVendorInvite = {
  name: string;
  /** Client invite reference (mock). */
  inviteNo: string;
};

/** Static RFP payload for the wireframe (Requirements & evaluation). */
export type WireRfp = {
  reference: string;
  requestorName: string;
  requestorEmail: string;
  department: string;
  name: string;
  category: string;
  type: string;
  priority: string;
  description: string;
  scopeOfWork: string;
  businessRequirements: string;
  technicalRequirements: string;
  expectedDeliverables: string;
  requiredServices: string;
  expectedOutcomes: string;
  implementationRequirements: string;
  supportRequirements: string;
  vendorQualifications: string;
  complianceRequirements: string;
  submissionStart: string;
  submissionDeadline: string;
  vendorQuestionDeadline: string;
  evaluationStartDate: string;
  expectedAwardDate: string;
  budgetType: string;
  minimumBudget: number;
  maximumBudget: number;
  currency: string;
  includesTax: boolean;
  paymentTerms: string;
  paymentSchedule: string;
  includeEvaluationCriteria: boolean;
  evaluationCriteria: string;
  documents: { label: string; file: string }[];
  vendors: WireVendorInvite[];
  allowProposalRevision: boolean;
};

export type WireState = {
  rfp: WireRfp;
  /** Convenience mirrors used across screens */
  reference: string;
  title: string;
  department: string;
  requestor: string;
  budget: number;
  currency: string;
  deadlineLabel: string;
  description: string;
  stage: WorkflowStage;
  screen: WireScreen;
  rfpApprovalSteps: RfpApprovalStep[];
  proposals: WireProposal[];
  clarifications: Clarification[];
  selectedProposalId: string | null;
  awardedProposalId: string | null;
  /** Soft gate ack — user chose to proceed despite incomplete submissions */
  forceEvaluationAck: boolean;
};
