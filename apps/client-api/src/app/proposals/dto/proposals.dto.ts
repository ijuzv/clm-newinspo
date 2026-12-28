export type ProposalResponseValueDto = {
  fieldId: string;
  optionValueRef?: string | null;
  valueText?: string | null;
  valueNum?: number | null;
  valueBool?: boolean | null;
  valueDate?: string | null;
  valueTs?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  dialCode?: string | null;
  phoneNumber?: string | null;
  currencyCode?: string | null;
  valueAttachmentId?: string | null;
  lookupOptionRef?: string | null;
};

/** Client intent: `draft` or `submit` (also accepts stored `submitted`). */
export type ProposalSaveStatus = 'draft' | 'submit' | 'submitted';

export class SaveProposalRequestDto {
  status?: ProposalSaveStatus;
  proposalDate?: string;
  currency?: string;
  proposalSummary?: string | null;
  proposedSolution?: string | null;
  proposalAmount?: number;
  declaration?: boolean;
  vendorRepresentativeName?: string | null;
  vendorRepresentativeEmail?: string | null;
  showPricingCriteria?: boolean;
  /** Form-builder payload keyed by fieldKey/id (same shape as RFP/contract save). */
  payload?: Record<string, unknown>;
  responses?: ProposalResponseValueDto[];
}

export class CreateProposalRequestDto extends SaveProposalRequestDto {
  rfpSubmissionId!: string;
}

export class DeclineProposalInvitationDto {
  reason!: string;
}

export class WithdrawProposalDto {
  reason!: string;
}
