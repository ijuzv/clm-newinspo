import type { FormDetailFieldDto } from '../../../form-detail/dto/get-form-detail.response.dto.js';
import type { FormDetailHeaderFieldDto } from '../../../form-detail/dto/get-form-detail.response.dto.js';
import type {
  RfpDetailRequirementsDto,
  RfpDetailSummaryDto,
  RfpDetailTimelineDto,
} from './get-rfp-form-detail.response.dto.js';

export class RfpProposalDetailProposalDto {
  vendorId!: string | null;
  vendorName!: string | null;
  proposalNumber!: string | null;
  proposalStatus!: string | null;
  proposalAmount!: string | null;
  currency!: string | null;
  /** Vendor proposal date (forms.proposalDate). */
  proposalDate!: string | null;
  /** Set when status becomes submitted (forms.submittedDate). */
  submittedDate!: string | null;
  withdrawDate!: string | null;
  declinedDate!: string | null;
  rfpStatus!: string | null;
  proposalSummary!: string | null;
  proposedSolution!: string | null;
  declaration!: boolean | null;
  vendorRepresentativeName!: string | null;
  vendorRepresentativeEmail!: string | null;
  withdrawReason!: string | null;
}

export class RfpProposalDetailDocumentDto {
  id!: string;
  name!: string | null;
  downloadUrl!: string | null;
}

export class RfpProposalDetailActionsDto {
  canRecommend!: boolean;
  canDoNotRecommend!: boolean;
  canAskClarification!: boolean;
  canAwardProposal!: boolean;
}

export class RfpProposalDetailEvaluationSummaryItemDto {
  evaluationId!: string;
  evaluatorLabel!: string;
  evaluatorName!: string | null;
  score!: number | null;
  recommendation!: string | null;
  comments!: string | null;
  /** PEA status at this level (e.g. completed, selected, rejected). */
  proposalStatus!: string | null;
}

export class RfpProposalDetailMyEvaluationScoreDto {
  criteriaId!: string;
  criteria!: string | null;
  description!: string | null;
  weight!: number | null;
  maximumScore!: number | null;
  score!: number | null;
}

export class RfpProposalDetailMyEvaluationDto {
  recommendation!: string | null;
  comments!: string | null;
  scores!: RfpProposalDetailMyEvaluationScoreDto[];
}

export class RfpProposalDetailPricingCriteriaRowDto {
  description!: string | null;
  quantity!: number;
  unitPrice!: number;
  lineTotal!: number;
}

export class RfpProposalDetailPricingCriteriaDto {
  rows!: RfpProposalDetailPricingCriteriaRowDto[];
  grandTotal!: number;
}

export class RfpProposalDetailRfpDto {
  summary!: RfpDetailSummaryDto;
  requirements!: RfpDetailRequirementsDto;
  timeline!: RfpDetailTimelineDto;
}

export class RfpProposalAiEvidenceDto {
  kind!: string;
  chunkId?: string | null;
  fieldKey?: string | null;
  label?: string | null;
  page?: number | null;
  fileName?: string | null;
  quote?: string | null;
}

export class RfpProposalAiFindingDto {
  fieldKey!: string;
  label!: string | null;
  result!: string;
  explanation!: string | null;
  evidence!: RfpProposalAiEvidenceDto[];
}

export class RfpProposalAiScoreRowDto {
  criteriaId!: string;
  criteria!: string | null;
  weight!: number | null;
  score!: number | null;
  weightedPoints!: number | null;
  explanation!: string | null;
  evidence!: RfpProposalAiEvidenceDto[];
}

export class RfpProposalAiScorecardDto {
  rows!: RfpProposalAiScoreRowDto[];
  total!: number | null;
}

export class RfpProposalAiBenefitDto {
  text!: string;
  evidence!: RfpProposalAiEvidenceDto[];
}

export class RfpProposalAiReportDto {
  status!: string;
  findings!: RfpProposalAiFindingDto[];
  scorecard!: RfpProposalAiScorecardDto | null;
  /** Extras beyond the criteria. Empty when there are none. Does not affect the total. */
  additionalBenefits!: RfpProposalAiBenefitDto[];
}

export class GetRfpProposalDetailResponseDto {
  rfpId!: string;
  proposalId!: string;
  isWarning!: boolean;
  warningMessage!: string | null;
  closedAt!: string | null;
  proposal!: RfpProposalDetailProposalDto;
  details!: FormDetailFieldDto[];
  headerFields!: FormDetailHeaderFieldDto[];
  pricingCriteria!:
    | RfpProposalDetailPricingCriteriaDto
    | Record<string, never>;
  rfp!: RfpProposalDetailRfpDto;
  documents!: RfpProposalDetailDocumentDto[];
  actions!: RfpProposalDetailActionsDto;
  evaluationSummary!: RfpProposalDetailEvaluationSummaryItemDto[];
  /** Filled for non-final My Approvals evaluators; otherwise `{}`. */
  myEvaluation!: RfpProposalDetailMyEvaluationDto | Record<string, never>;
  /** Read-only gap report and AI scorecard. Null until a proposal is submitted. */
  aiReport!: RfpProposalAiReportDto | null;
}
