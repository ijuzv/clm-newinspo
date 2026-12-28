/**
 * Query params for GET `/api/ask-ai/rfps`.
 * Filter keys match reports.get_rfp_form_ai allowlist. Session email is not a query param.
 * tabTypes is the function's p_tab_types argument, not a jsonb filter.
 */
export interface ListRfpsAskAiRequestDto {
  page?: string;
  pageSize?: string;
  /** Comma-separated: myRequest | teamRequest | pendingApproval | approvedRequest. Omit = all tabs SQL allows. */
  tabTypes?: string;
  /** Comma-separated non-JSON columns. One sortOrder for the whole list. */
  sortColumns?: string;
  sortOrder?: string;
  [key: string]: string | undefined;
}
