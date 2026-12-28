export type ContractValueDto = {
  amount?: string | number;
  currency?: string;
};

export type MsaDocumentRefDto = {
  path?: string;
  name?: string;
  size?: number;
  type?: string;
};

export type SaveFormSubmissionAttachmentDto = {
  fileKey: string;
  kind: string;
  fieldKey?: string;
  originalFileName?: string;
  contentType?: string;
  sizeBytes?: number;
};

export class SaveFormSubmissionRequestDto {
  /** Form template UUID (`formId` from the form builder UI). */
  formTemplateId!: string;

  /**
   * Field values keyed by field id or fieldKey
   * (same shape as `buildSubmissionPayload` on the client).
   */
  payload!: Record<string, unknown>;

  /** Organisation code (`organisations.organisationCode`). Optional on draft. */
  vendorCode?: string;

  /** Department code (`Department.code`). Optional. */
  departmentCode?: string;

  /** Files already uploaded via `/form-submissions/presign-upload`. */
  attachments?: SaveFormSubmissionAttachmentDto[];

  requestorName?: string;
  requestorEmail?: string;
  /** Lifted from form field `contract_name` — max 100 chars. */
  contractName?: string;
  /** ISO date `YYYY-MM-DD`. */
  contractStartDate?: string;
  /** ISO date `YYYY-MM-DD`. */
  contractEndDate?: string;
  /** From `CurrencyField` — maps to `budgetValue` / `budgetCurrency`. */
  contractValue?: ContractValueDto;
  msaDocumentsNeeded?: 'yes' | 'no';
  /**
   * Uploaded MSA file refs when `msaDocumentsNeeded === 'no'`.
   * First `path` (file key) becomes `fileAttachments` + `msaAttachmentId`.
   */
  msaDocument?: MsaDocumentRefDto[];
  signatureFormat?: 'digital' | 'manual';
  primaryName?: string;
  primaryEmail?: string;
  secondaryName?: string;
  secondaryEmail?: string;
  /** Optional link to an existing `contractDetails` row (e.g. renewal). */
  parentContractId?: string;

  /** Awarded RFP to link this contract submission to (immutable after create). */
  rfpSubmissionId?: string;
}
