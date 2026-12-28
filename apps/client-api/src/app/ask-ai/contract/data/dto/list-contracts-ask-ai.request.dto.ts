/**
 * Query params for GET `/api/ask-ai/contracts`.
 * Filter keys match the valid reports.get_contract_form_ai columns. Session email is not a query param.
 * tabTypes is the function's p_tab_types argument, not a jsonb filter.
 */
export interface ListContractsAskAiRequestDto {
  page?: string;
  pageSize?: string;
  /** Comma-separated: myRequest | teamRequest | pendingApproval | approvedRequest | esignInitiated | contractRepositoryMy | contractRepositoryTeam. Omit = all tabs SQL allows. */
  tabTypes?: string;
  /** Comma-separated non-JSON columns. One sortOrder for the whole list. */
  sortColumns?: string;
  sortOrder?: string;
  [key: string]: string | undefined;
}
