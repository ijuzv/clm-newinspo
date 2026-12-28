/** One field entry from the summary view `formFields` JSON. */
export class ListFormSubmissionFormFieldDto {
  fieldName!: string | null;
  fieldValue!: string | null;
}

/**
 * One submission row from `reports.myRequestsSubmissionSummaryView`.
 */
export class ListFormSubmissionItemResponseDto {
  submissionId!: string;
  /** Human-readable submission code (not the UUID). */
  formSubmissionsCode!: string | null;
  /** User-entered contract name (`formSubmissions.contractName`). */
  contractName!: string | null;
  formTemplateId!: string;
  formTemplateTitle!: string | null;
  formTemplateCode!: string | null;
  formTemplateVersion!: number | null;
  formTypeId!: string | null;
  formTypeName!: string | null;
  formTypeCode!: string | null;
  submissionStatus!: string;
  vendorId!: string | null;
  vendorName!: string | null;
  vendorCode!: string | null;
  departmentId!: string | null;
  departmentName!: string | null;
  departmentCode!: string | null;
  formSubmittedBy!: string | null;
  formSubmittedByEmail!: string | null;
  formSubmittedAt!: string | null;
  contractStartDate!: string | null;
  contractEndDate!: string | null;
  budgetCurrency!: string | null;
  budgetValue!: string | null;
  fieldCount!: number;
  formTemplateFieldCount!: number;
  formFields!: ListFormSubmissionFormFieldDto[];
  /** Current approval role from the list summary view, when present. */
  roleName!: string | null;
}

export class ListFormSubmissionsResponseDto {
  items!: ListFormSubmissionItemResponseDto[];
  total!: number;
  limit!: number;
  /** 1-based start row echoed from the request. */
  offset!: number;
}
