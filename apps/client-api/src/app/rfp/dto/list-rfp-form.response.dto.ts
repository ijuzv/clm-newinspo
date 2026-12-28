export class ListRfpFormItemDto {
  id!: string;
  rfpName!: string | null;
  rfpNumber!: string | null;
  status!: string;
  category!: string | null;
  rfpType!: string | null;
  priority!: string | null;
  department!: string | null;
  submissionStartDate!: string | null;
  submissionDeadline!: string | null;
  budgetType!: string | null;
  currency!: string | null;
  requesterName!: string | null;
  invitedVendorCount!: number;
  createdAt!: string | null;
  updatedAt!: string | null;
}

/**
 * Query params for GET `/api/rfp`.
 * `tabType` selects the reports.get_rfp_* view function (V104).
 */
export class ListRfpFormsRequestDto {
  /** RFP tab component code (e.g. `view_rfp_my_request_tab`). */
  tabType!: string;
  /** Exact `rfpStatus` match (applied outside the view function). */
  status?: string;
  /** ISO date `YYYY-MM-DD` — RFPs with deadline >= this. */
  deadlineFrom?: string;
  /** ISO date `YYYY-MM-DD` — RFPs with deadline <= this. */
  deadlineTo?: string;
  departmentName?: string;
  /** Contains match on RFP number, name, department, requester, category. */
  search?: string;
  /** Page size (default 10, max 100). */
  limit?: string;
  /** 1-based start row: 1, 11, 21, … (default 1). */
  offset?: string;
}

export class ListRfpFormsResponseDto {
  items!: ListRfpFormItemDto[];
  total!: number;
  limit!: number;
  offset!: number;
}
