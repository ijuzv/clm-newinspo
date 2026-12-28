export class GetRfpFormResponseDto {
  id!: string;
  formTemplateId!: string;
  rfpName!: string | null;
  rfpNumber!: string | null;
  status!: string;
  isActive!: boolean;
  payload!: Record<string, unknown>;
  submissionDeadline!: string | null;
  evaluationStartDate!: string | null;
  canExtendDeadline!: boolean;
}
