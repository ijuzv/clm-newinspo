export class RfpContractLookupDto {
  id!: string;
  code!: string;
  name!: string;
}

export class RfpContractBudgetDto {
  amount!: string;
  currency!: string;
}

export class RfpContractContextResponseDto {
  rfpSubmissionId!: string;
  rfpNumber!: string | null;
  rfpName!: string | null;
  department!: RfpContractLookupDto;
  vendor!: RfpContractLookupDto;
  budgetValue!: RfpContractBudgetDto;
  awardedProposalId!: string;
  /** Present when an active draft is already linked to this RFP. */
  existingContractSubmissionId?: string | null;
}
