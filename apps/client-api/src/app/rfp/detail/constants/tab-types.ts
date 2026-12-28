import { PERMISSIONS } from '../../../common/permissions.constants.js';
import { CONTRACT_DETAIL_TAB_TYPES } from '../../../form-detail/constants/tab-types.js';
import type { ContractDetailTabType } from '../../../form-detail/constants/tab-types.js';

/** Detail/list tabType values = userAccess.components.code */
export const RFP_DETAIL_TAB_TYPES = {
  MY_REQUEST: PERMISSIONS.VIEW_RFP_MY_REQUEST_TAB,
  TEAM_REQUEST: PERMISSIONS.VIEW_RFP_TEAM_REQUEST_TAB,
  APPROVE_LIST: PERMISSIONS.VIEW_RFP_APPROVE_LIST_TAB,
  APPROVED_LIST: PERMISSIONS.VIEW_RFP_APPROVED_LIST_TAB,
} as const;

export type RfpDetailTabType =
  (typeof RFP_DETAIL_TAB_TYPES)[keyof typeof RFP_DETAIL_TAB_TYPES];

export const RFP_DETAIL_TAB_TYPE_VALUES = Object.values(RFP_DETAIL_TAB_TYPES);

/** Friendly URL names for email links & redirects. */
export const RFP_DETAIL_TAB_NAMES = {
  MY_REQUEST: 'myRequest',
  TEAM_REQUEST: 'teamApprovals',
  APPROVE_LIST: 'myApprovals',
  APPROVED_LIST: 'myApprovedList',
} as const;

/** Shared Swagger query descriptor for tab-scoped RFP routes. */
export const RFP_TAB_TYPE_API_QUERY = {
  name: 'tabType',
  required: true,
  enum: RFP_DETAIL_TAB_TYPE_VALUES,
  example: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  description:
    'RFP tab component code (userAccess.components.code). Required for internal users.',
} as const;

export function isRfpDetailTabType(
  value: unknown,
): value is RfpDetailTabType {
  return (
    typeof value === 'string' &&
    (RFP_DETAIL_TAB_TYPE_VALUES as string[]).includes(value)
  );
}

/**
 * Allowlisted DB functions for GET /rfp by tabType
 * (Flyway reports.* — V104).
 */
export const RFP_LIST_VIEW_FUNCTION = {
  MY_REQUEST: 'get_rfp_myrequest',
  TEAM_REQUEST: 'get_rfp_teamrequest',
  PENDING_APPROVAL: 'get_rfp_pendingrequest',
  APPROVED_REQUEST: 'get_rfp_approvedrequest',
} as const;

export type RfpListViewFunctionName =
  (typeof RFP_LIST_VIEW_FUNCTION)[keyof typeof RFP_LIST_VIEW_FUNCTION];

const LIST_VIEW_BY_TAB: Record<RfpDetailTabType, RfpListViewFunctionName> = {
  [RFP_DETAIL_TAB_TYPES.MY_REQUEST]: RFP_LIST_VIEW_FUNCTION.MY_REQUEST,
  [RFP_DETAIL_TAB_TYPES.TEAM_REQUEST]: RFP_LIST_VIEW_FUNCTION.TEAM_REQUEST,
  [RFP_DETAIL_TAB_TYPES.APPROVE_LIST]: RFP_LIST_VIEW_FUNCTION.PENDING_APPROVAL,
  [RFP_DETAIL_TAB_TYPES.APPROVED_LIST]: RFP_LIST_VIEW_FUNCTION.APPROVED_REQUEST,
};

export function resolveRfpListViewFunction(
  tabType: RfpDetailTabType,
): RfpListViewFunctionName {
  return LIST_VIEW_BY_TAB[tabType];
}

/** Map RFP tabs onto contract action-builder tabs (same flag rules). */
export function toContractTabTypeForActions(
  tabType: RfpDetailTabType,
): ContractDetailTabType {
  switch (tabType) {
    case RFP_DETAIL_TAB_TYPES.MY_REQUEST:
      return CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST;
    case RFP_DETAIL_TAB_TYPES.TEAM_REQUEST:
      return CONTRACT_DETAIL_TAB_TYPES.TEAM_APPROVALS;
    case RFP_DETAIL_TAB_TYPES.APPROVE_LIST:
      return CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS;
    case RFP_DETAIL_TAB_TYPES.APPROVED_LIST:
      return CONTRACT_DETAIL_TAB_TYPES.MY_APPROVED_LIST;
  }
}
