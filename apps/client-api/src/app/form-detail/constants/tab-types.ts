import { PERMISSIONS } from '../../common/permissions.constants.js';

/** Detail/list tabType values = userAccess.components.code */
export const CONTRACT_DETAIL_TAB_TYPES = {
  MY_REQUEST: PERMISSIONS.VIEW_CONTRACT_MY_REQUEST_TAB,
  MY_APPROVALS: PERMISSIONS.VIEW_CONTRACT_APPROVE_LIST_TAB,
  TEAM_APPROVALS: PERMISSIONS.VIEW_CONTRACT_TEAM_REQUEST_TAB,
  ESIGN_APPROVALS: PERMISSIONS.VIEW_CONTRACT_ESIGN_INITIATED_TAB,
  MY_APPROVED_LIST: PERMISSIONS.VIEW_CONTRACT_APPROVED_LIST_TAB,
  REPOSITORY: PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE,
} as const;

export type ContractDetailTabType =
  (typeof CONTRACT_DETAIL_TAB_TYPES)[keyof typeof CONTRACT_DETAIL_TAB_TYPES];

export const CONTRACT_DETAIL_TAB_TYPE_VALUES = Object.values(
  CONTRACT_DETAIL_TAB_TYPES,
);

export function isContractDetailTabType(
  value: unknown,
): value is ContractDetailTabType {
  return (
    typeof value === 'string' &&
    (CONTRACT_DETAIL_TAB_TYPE_VALUES as string[]).includes(value)
  );
}

/**
 * Allowlisted DB functions for GET /form-submissions by tabType
 * (Flyway reports.* — V26, V36–V39).
 */
export const LIST_VIEW_FUNCTION = {
  MY_REQUEST_SUMMARY: 'get_my_request_submissions_summary_by_email',
  PENDING_APPROVAL: 'get_pending_approval_submissions_by_email',
  TEAM_REQUEST_SUMMARY: 'get_team_request_submissions_summary_by_email',
  ESIGN_INITIATED: 'get_esign_initiated_submissions_summary_by_email',
  APPROVED_REQUEST_SUMMARY: 'get_approved_request_submissions_summary_by_email',
} as const;

export type ListViewFunctionName =
  (typeof LIST_VIEW_FUNCTION)[keyof typeof LIST_VIEW_FUNCTION];

const LIST_VIEW_BY_TAB: Partial<
  Record<ContractDetailTabType, ListViewFunctionName>
> = {
  [CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST]:
    LIST_VIEW_FUNCTION.MY_REQUEST_SUMMARY,
  [CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS]:
    LIST_VIEW_FUNCTION.PENDING_APPROVAL,
  [CONTRACT_DETAIL_TAB_TYPES.TEAM_APPROVALS]:
    LIST_VIEW_FUNCTION.TEAM_REQUEST_SUMMARY,
  [CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS]:
    LIST_VIEW_FUNCTION.ESIGN_INITIATED,
  [CONTRACT_DETAIL_TAB_TYPES.MY_APPROVED_LIST]:
    LIST_VIEW_FUNCTION.APPROVED_REQUEST_SUMMARY,
};

export function resolveListViewFunction(
  tabType: ContractDetailTabType,
): ListViewFunctionName {
  const fn = LIST_VIEW_BY_TAB[tabType];
  if (!fn) {
    throw new Error(`No list view for tabType: ${tabType}`);
  }
  return fn;
}
