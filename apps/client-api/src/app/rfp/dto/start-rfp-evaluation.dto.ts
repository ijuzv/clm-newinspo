export class StartRfpEvaluationRequestDto {
  // Reserved for future confirm flags; empty body is allowed.
}

export type StartRfpEvaluationResponseDto = {
  id: string;
  status: string;
  evaluationWorkflowStarted: boolean;
  pendingVendorsNotified: number;
  message: string;
};
