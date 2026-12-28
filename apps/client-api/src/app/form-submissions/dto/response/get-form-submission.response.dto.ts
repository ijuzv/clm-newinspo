export class FormSubmissionResponseItemDto {
  id!: string;
  fieldId!: string;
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
  /** Option A: primary file attachment id for file fields. */
  valueAttachmentId?: string | null;
}

export class FormSubmissionAttachmentItemDto {
  id!: string;
  kind!: string;
  fieldKey?: string | null;
  fileKey!: string;
  originalFileName?: string | null;
  fileType?: string | null;
  sizeInBytes?: number | null;
  downloadUrl?: string | null;
}

export class GetFormSubmissionResponseDto {
  id!: string;
  formTemplateId!: string;
  vendorId!: string;
  status!: string;
  isActive!: boolean;
  createdAt!: string;
  updatedAt!: string;
  createdBy?: string | null;
  updatedBy?: string | null;
  vendorCode?: string | null;
  departmentCode?: string | null;
  requestorName?: string | null;
  requestorEmail?: string | null;
  contractName?: string | null;
  contractStartDate?: string | null;
  contractEndDate?: string | null;
  budgetCurrency?: string | null;
  budgetValue?: string | null;
  msaDocumentGenerated!: boolean;
  msaAttachmentId?: string | null;
  msaGeneratedAttachmentId?: string | null;
  signedAttachmentId?: string | null;
  /** Compat download URL / key for UI preview of MSA. */
  msadocumentUrl?: string | null;
  counterPartySignRequired!: boolean;
  counterpartySignType?: string | null;
  primaryCounterPartyName?: string | null;
  primaryCounterPartyEmail?: string | null;
  secondaryCounterPartyName?: string | null;
  secondaryCounterPartyEmail?: string | null;
  /** Set when this contract was created from an awarded RFP. */
  rfpSubmissionId?: string | null;
  responses!: FormSubmissionResponseItemDto[];
  /** Reassembled payload for form edit UI (keyed by field id / fieldKey). */
  payload!: Record<string, unknown>;
  attachments!: FormSubmissionAttachmentItemDto[];
}
