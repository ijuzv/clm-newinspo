export class EvaluationComparisonEvalDto {
  evaluationId!: string;
  levelOrder!: number;
  evaluatorLabel!: string;
  evaluatorName!: string | null;
  recommendation!: string | null;
  score!: number | null;
  comments!: string | null;
  cellStatus!: string;
}

export class EvaluationComparisonProposalDto {
  proposalId!: string;
  vendorId!: string | null;
  vendorName!: string | null;
  proposalStatus!: string | null;
  proposalAmount!: string | null;
  currency!: string | null;
  finalStatus!: string;
  score!: number | null;
  evaluations!: EvaluationComparisonEvalDto[];
}

export class GetEvaluationComparisonResponseDto {
  rfpId!: string;
  rfpStatus!: string;
  proposals!: EvaluationComparisonProposalDto[];
}
