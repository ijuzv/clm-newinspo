import { PERMISSIONS, type PermissionCode } from './constants.js';

/**
 * UI binding registry — change mappings here when button ↔ permission assignment changes.
 * Core helpers never hardcode UM/NT; they read codes from this file.
 */

/** Route path → page-level permission (single code). Multi-code routes use router directly. */
export const ROUTE_PERMISSIONS: Record<string, PermissionCode> = {
  '/user-management': PERMISSIONS.VIEW_USER_PAGE,
  '/user-management/users/new': PERMISSIONS.ADD_USER_PAGE,
  '/user-management/users/import': PERMISSIONS.ADD_USER_PAGE,
  '/user-management/departments/import': PERMISSIONS.ADD_DEPARTMENT_PAGE,
  '/user-management/roles/import': PERMISSIONS.ADD_ROLES_PAGE,
  '/notification-templates': PERMISSIONS.VIEW_NOTIFICATION_BUILDER_PAGE,
  '/notification-templates/new': PERMISSIONS.ADD_NOTIFICATION_BUILDER_PAGE,
  '/notification-connectors': PERMISSIONS.VIEW_CONNECTORS_PAGE,
  '/connectors': PERMISSIONS.VIEW_CONNECTORS_PAGE,
  '/configurations': PERMISSIONS.VIEW_CONFIGURATIONS_PAGE,
  '/vendor-management': PERMISSIONS.VIEW_VENDOR_PAGE,
  '/vendor-management/new': PERMISSIONS.ADD_VENDOR_PAGE,
  '/contracts': PERMISSIONS.VIEW_CONTRACT_PAGE,
  '/contracts/import': PERMISSIONS.ADD_CONTRACT_PAGE,
  '/rfp-management': PERMISSIONS.VIEW_RFP_PAGE,
  '/rfp-management/new': PERMISSIONS.ADD_RFP_PAGE,
  '/proposals': PERMISSIONS.VIEW_PROPOSALS_PAGE,
  '/contract-finance': PERMISSIONS.VIEW_CONTRACT_FINANCE_PAGE,
  '/investments': PERMISSIONS.VIEW_INVESTMENT_PAGE,
  '/investments/new': PERMISSIONS.ADD_INVESTMENT_PAGE,
  '/reimbursement': PERMISSIONS.VIEW_REIMBURSEMENT_PAGE,
  '/reimbursement/new': PERMISSIONS.ADD_REIMBURSEMENT_PAGE,
  '/vendor-feedbacks': PERMISSIONS.VIEW_VENDOR_FEEDBACK_PAGE,
  '/ai-insights': PERMISSIONS.VIEW_AI_INSIGHTS_PAGE,
  '/ask-ai': PERMISSIONS.VIEW_ASK_AI_PAGE,
};

/** Contract Repository list routes — page permission (tabs are separate). */
export const CONTRACT_REPOSITORY_ROUTE_PERMISSIONS = [
  PERMISSIONS.VIEW_CONTRACT_REPOSITORY_PAGE,
] as const;

/** Dynamic route patterns → permission (matched by prefix / segment rules in route-guard) */
export const DYNAMIC_ROUTE_PERMISSIONS = {
  userDetail: PERMISSIONS.DETAILED_USER_PAGE,
  userEdit: PERMISSIONS.DETAILED_USER_PAGE,
  roleDetail: PERMISSIONS.DETAILED_ROLES_PAGE,
  notificationEdit: PERMISSIONS.DETAILED_NOTIFICATION_BUILDER_PAGE,
  notificationPreview: PERMISSIONS.VIEW_NOTIFICATION_BUILDER_PAGE,
  contractDetail: PERMISSIONS.DETAILED_CONTRACT_PAGE,
  contractRepositoryDetail: PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE,
  contractAdd: PERMISSIONS.ADD_CONTRACT_PAGE,
  vendorDetail: PERMISSIONS.VIEW_VENDOR_PAGE,
  vendorEdit: PERMISSIONS.ADD_VENDOR_PAGE,
  investmentDetail: PERMISSIONS.DETAILED_INVESTMENT_PAGE,
  investmentEdit: PERMISSIONS.ADD_INVESTMENT_PAGE,
  reimbursementDetail: PERMISSIONS.DETAILED_REIMBURSEMENT_PAGE,
  reimbursementEdit: PERMISSIONS.ADD_REIMBURSEMENT_PAGE,
} as const;

/** UM tab id → tab visibility permission */
export const UM_TAB_PERMISSIONS = {
  users: PERMISSIONS.VIEW_USER_TAB,
  departments: PERMISSIONS.VIEW_DEPARTMENT_TAB,
  roles: PERMISSIONS.VIEW_ROLES_TAB,
  features: PERMISSIONS.VIEW_FEATURE_TAB,
  modules: PERMISSIONS.VIEW_MODULES_TAB,
  permissions: PERMISSIONS.VIEW_PERMISSION_TAB,
} as const;

export type UmTabId = keyof typeof UM_TAB_PERMISSIONS;

/**
 * UM control → action permission (semantic keys for use in tabs).
 */
export const UM_ACTION_PERMISSIONS = {
  usersAdd: PERMISSIONS.ADD_USER_PAGE,
  usersView: PERMISSIONS.DETAILED_USER_PAGE,
  usersEdit: PERMISSIONS.DETAILED_USER_PAGE,
  usersDelete: PERMISSIONS.DELETE_USER_PAGE,
  departmentsAdd: PERMISSIONS.ADD_DEPARTMENT_PAGE,
  departmentsEdit: PERMISSIONS.DETAILED_DEPARTMENT_PAGE,
  departmentsDelete: PERMISSIONS.DELETE_DEPARTMENT_PAGE,
  rolesAdd: PERMISSIONS.ADD_ROLES_PAGE,
  rolesView: PERMISSIONS.DETAILED_ROLES_PAGE,
  rolesEdit: PERMISSIONS.DETAILED_ROLES_PAGE,
  rolesDelete: PERMISSIONS.DELETE_ROLES_PAGE,
} as const;

export const CONNECTOR_ACTION_PERMISSIONS = {
  view: PERMISSIONS.VIEW_CONNECTORS_PAGE,
  add: PERMISSIONS.ADD_CONNECTORS_PAGE,
  edit: PERMISSIONS.DETAILED_CONNECTORS_PAGE,
  delete: PERMISSIONS.DETAILED_CONNECTORS_PAGE,
} as const;

export const NT_ACTION_PERMISSIONS = {
  createTemplate: PERMISSIONS.ADD_NOTIFICATION_BUILDER_PAGE,
  editTemplate: PERMISSIONS.DETAILED_NOTIFICATION_BUILDER_PAGE,
  deleteTemplate: PERMISSIONS.DETAILED_NOTIFICATION_BUILDER_PAGE,
  manageConnectors: PERMISSIONS.VIEW_CONNECTORS_PAGE,
} as const;

export const VENDOR_ACTION_PERMISSIONS = {
  view: PERMISSIONS.VIEW_VENDOR_PAGE,
  add: PERMISSIONS.ADD_VENDOR_PAGE,
  edit: PERMISSIONS.ADD_VENDOR_PAGE,
} as const;

/**
 * RFP list friendly `?tabType=` slug → tab visibility permission.
 * Same shape as contract tabs, without e-sign.
 */
export const RFP_TAB_PERMISSIONS = {
  myRequest: PERMISSIONS.VIEW_RFP_MY_REQUEST_TAB,
  teamApprovals: PERMISSIONS.VIEW_RFP_TEAM_REQUEST_TAB,
  myApprovals: PERMISSIONS.VIEW_RFP_APPROVE_LIST_TAB,
  myApprovedList: PERMISSIONS.VIEW_RFP_APPROVED_LIST_TAB,
} as const;

export type RfpTabId = keyof typeof RFP_TAB_PERMISSIONS;

/**
 * Contracts list/detail friendly `?tabType=` slug → tab visibility permission
 * (API list/detail also send this permission code as `tabType`).
 */
export const CONTRACT_TAB_PERMISSIONS = {
  myRequest: PERMISSIONS.VIEW_CONTRACT_MY_REQUEST_TAB,
  teamApprovals: PERMISSIONS.VIEW_CONTRACT_TEAM_REQUEST_TAB,
  myApprovals: PERMISSIONS.VIEW_CONTRACT_APPROVE_LIST_TAB,
  esignApprovals: PERMISSIONS.VIEW_CONTRACT_ESIGN_INITIATED_TAB,
  myApprovedList: PERMISSIONS.VIEW_CONTRACT_APPROVED_LIST_TAB,
} as const;

export type ContractTabId = keyof typeof CONTRACT_TAB_PERMISSIONS;

/**
 * Contract Repository list friendly tab id → permission code sent as API `tabType`
 * (same pattern as CONTRACT_TAB_PERMISSIONS / form-submissions).
 */
export const CONTRACT_REPOSITORY_TAB_PERMISSIONS = {
  myContracts: PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB,
  teamContracts: PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB,
} as const;

export type ContractRepositoryTabId =
  keyof typeof CONTRACT_REPOSITORY_TAB_PERMISSIONS;

export const CONTRACT_ACTION_PERMISSIONS = {
  viewPage: PERMISSIONS.VIEW_CONTRACT_PAGE,
  add: PERMISSIONS.ADD_CONTRACT_PAGE,
  detail: PERMISSIONS.DETAILED_CONTRACT_PAGE,
  viewRepositoryPage: PERMISSIONS.VIEW_CONTRACT_REPOSITORY_PAGE,
  /** My Contracts tab in repository. */
  viewRepositoryMine: PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB,
  /** Team Contracts tab in repository. */
  viewRepositoryTeam: PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB,
  detailRepository: PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE,
} as const;
