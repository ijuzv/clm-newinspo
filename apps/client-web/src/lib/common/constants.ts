/**
 * Shared client-web constants (non-permission).
 */

/** Friendly `?tabType=` values for contract list + detail (never API permission codes). */
export const CONTRACT_DETAIL_TAB_TYPES = {
  MY_REQUEST: 'myRequest',
  MY_APPROVALS: 'myApprovals',
  TEAM_APPROVALS: 'teamApprovals',
  APPROVALS: 'approvals',
  ESIGN_APPROVALS: 'esignApprovals',
  MY_APPROVED_LIST: 'myApprovedList',
  REPOSITORY: 'repository',
} as const;

export type ContractDetailTabType =
  (typeof CONTRACT_DETAIL_TAB_TYPES)[keyof typeof CONTRACT_DETAIL_TAB_TYPES];

/** List-page tab slugs (subset of detail; same URL values). */
export const CONTRACT_LIST_TAB_TYPES = [
  CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST,
  CONTRACT_DETAIL_TAB_TYPES.TEAM_APPROVALS,
  CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS,
  CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS,
  CONTRACT_DETAIL_TAB_TYPES.MY_APPROVED_LIST,
] as const;

export type ContractListTabType = (typeof CONTRACT_LIST_TAB_TYPES)[number];

const CONTRACT_DETAIL_TAB_TYPE_VALUES = new Set<string>(
  Object.values(CONTRACT_DETAIL_TAB_TYPES),
);

const CONTRACT_LIST_TAB_TYPE_VALUES = new Set<string>(CONTRACT_LIST_TAB_TYPES);

export function parseContractListTabType(
  value: unknown,
): ContractListTabType | undefined {
  return typeof value === 'string' && CONTRACT_LIST_TAB_TYPE_VALUES.has(value)
    ? (value as ContractListTabType)
    : undefined;
}

/** Tabs where Approve / Reject / Refer Back may appear (still gated by API flags). */
const APPROVAL_ACTION_TABS = new Set<string>([
  CONTRACT_DETAIL_TAB_TYPES.APPROVALS,
  CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS,
]);

/** Tabs where Edit may appear (draft / isEditable). */
const EDIT_ACTION_TABS = new Set<string>([
  CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST,
]);

export function parseContractDetailTabType(
  value: unknown,
): ContractDetailTabType | undefined {
  return typeof value === 'string' && CONTRACT_DETAIL_TAB_TYPE_VALUES.has(value)
    ? (value as ContractDetailTabType)
    : undefined;
}

export function canShowContractApprovalActions(
  tabType: ContractDetailTabType | undefined,
): boolean {
  return tabType != null && APPROVAL_ACTION_TABS.has(tabType);
}

export function canShowContractEditAction(
  tabType: ContractDetailTabType | undefined,
): boolean {
  return tabType != null && EDIT_ACTION_TABS.has(tabType);
}
