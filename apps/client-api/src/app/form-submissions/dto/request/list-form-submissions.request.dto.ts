/**
 * Query params for GET `/api/form-submissions`.
 * Matches filters on `reports.get_my_request_submissions_summary_by_email`
 * plus Nest-side range filters for dates / budget.
 * All values arrive as strings from the query string.
 */
export class ListFormSubmissionsRequestDto {
  /** Contract tab component code (e.g. `view_contract_my_request_tab`). */
  tabType!: string;

  formTemplateId?: string;
  formTemplateVersion?: string;
  /** ISO date `YYYY-MM-DD` — submissions with start >= this. */
  contractStartDate?: string;
  /** ISO date `YYYY-MM-DD` — submissions with end <= this. */
  contractEndDate?: string;
  budgetCurrency?: string;
  /** Exact match (legacy). Prefer budgetMin / budgetMax. */
  budgetValue?: string;
  budgetMin?: string;
  budgetMax?: string;
  organisationName?: string;
  departmentName?: string;
  /** Page size (default 10, max 100). */
  limit?: string;
  /** 1-based start row: 1, 11, 21, … (default 1). */
  offset?: string;
}
