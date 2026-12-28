import type { RfpStatus } from '@clm/workflow';

/** RFP parent process status — same values as `RFP_STATUS` / Prisma `rfp_status`. */
export type RfpProcessStatus = RfpStatus;
export type RfpProposalStatus =
  | 'invited'
  | 'in_progress'
  | 'submitted'
  | 'selected'
  | 'not_selected';

export type RfpListItem = {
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

export type RfpRequirementFile = {
  name: string;
  sizeBytes: number;
};

export type RfpDetail = {
  id: string;
  reference: string;
  title: string;
  status: RfpProcessStatus;
  description: string;
  scope: string;
  department: string;
  budgetRange: string | null;
  submissionDeadline: string;
  evaluationCriteria: string;
  requirementsFile: RfpRequirementFile | null;
  assignedVendorIds: string[];
  selectedVendorId: string | null;
  selectedProposalId: string | null;
  contractDraftNote: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RfpProposal = {
  id: string;
  rfpId: string;
  vendorId: string;
  vendorName: string;
  vendorCode: string;
  status: RfpProposalStatus;
  submittedAt: string | null;
  quotedAmount: number | null;
  currency: string;
  leadTimeDays: number | null;
  summary: string | null;
  complianceNotes: string | null;
};

/** Proposal row with parent RFP context for the proposals module */
export type ProposalListItem = RfpProposal & {
  rfpReference: string;
  rfpTitle: string;
  rfpStatus: RfpProcessStatus;
  rfpSelectedProposalId: string | null;
};

export type AssignedVendorRef = {
  id: string;
  name: string;
  code: string;
};

export type CreateRfpBody = {
  title: string;
  description: string;
  scope: string;
  department: string;
  budgetRange?: string;
  submissionDeadline: string;
  evaluationCriteria: string;
  requirementsFile?: RfpRequirementFile | null;
  assignedVendors: AssignedVendorRef[];
  publish: boolean;
};

/** Vendor fills response while invited or in progress (mock / demo). */
export type UpdateVendorProposalBody = {
  quotedAmount: number;
  leadTimeDays: number;
  currency?: string;
  summary: string;
  complianceNotes: string;
  /** true → submitted; false → save as in progress */
  submit: boolean;
};
