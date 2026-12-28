/**
 * Permission keys → DB component codes (userAccess.components.code).
 * Keep in sync with apps/client-api/src/app/common/permissions.constants.ts
 * and V15__features_seed.sql.
 */
export const PERMISSIONS = {
  // Vendor
  VIEW_VENDOR_PAGE: 'view_vendor_page',
  ADD_VENDOR_PAGE: 'add_vendor_page',
  VIEW_VENDOR_FEEDBACK_PAGE: 'view_vendor_feedback_page',

  // RFP
  VIEW_RFP_PAGE: 'view_rfp_page',
  ADD_RFP_PAGE: 'add_rfp_page',
  /** @deprecated Prefer VIEW_RFP_*_TAB codes from V74. */
  VIEW_ALL_TAB: 'view_all_tab',
  /** @deprecated Prefer VIEW_RFP_*_TAB codes from V74. */
  VIEW_OPEN_TAB: 'view_open_tab',
  /** @deprecated Prefer VIEW_RFP_*_TAB codes from V74. */
  VIEW_CLOSED_TAB: 'view_closed_tab',
  VIEW_RFP_MY_REQUEST_TAB: 'view_rfp_my_request_tab',
  VIEW_RFP_TEAM_REQUEST_TAB: 'view_rfp_team_request_tab',
  VIEW_RFP_APPROVE_LIST_TAB: 'view_rfp_approve_list_tab',
  VIEW_RFP_APPROVED_LIST_TAB: 'view_rfp_approved_list_tab',

  // Proposals
  VIEW_PROPOSALS_PAGE: 'view_proposals_page',
  VIEW_PROPOSAL_VENDOR_LIST: 'view_proposal_vendor_list',
  CREATE_PROPOSAL_SUBMISSION: 'create_proposal_submission',
  EDIT_PROPOSAL_SUBMISSION: 'edit_proposal_submission',
  SUBMIT_PROPOSAL_SUBMISSION: 'submit_proposal_submission',
  VIEW_PROPOSAL_INTERNAL_INSIGHTS: 'view_proposal_internal_insights',
  ADD_WINNER_PAGE: 'add_winner_page',
  AWARD_CREATE_CONTRACT_PAGE: 'award_create_contract_page',

  // Contracts
  VIEW_CONTRACT_PAGE: 'view_contract_page',
  ADD_CONTRACT_PAGE: 'add_contract_page',
  DETAILED_CONTRACT_PAGE: 'detailed_contract_page',
  VIEW_CONTRACT_REPOSITORY_PAGE: 'view_contract_repository_page',
  DETAIL_CONTRACT_REPOSITORY_PAGE: 'detail_contract_repository_page',
  VIEW_CONTRACT_REPOSITORY_MY_TAB: 'view_contract_repository_my_tab',
  VIEW_CONTRACT_REPOSITORY_TEAM_TAB: 'view_contract_repository_team_tab',
  // ponytail: not seeded in Flyway; unused — re-enable when product wires detail AI summary.
  // VIEW_CONTRACT_DETAIL_AI_SUMMARY: 'view_contract_detail_ai_summary',
  VIEW_CONTRACT_MY_REQUEST_TAB: 'view_contract_my_request_tab',
  VIEW_CONTRACT_TEAM_REQUEST_TAB: 'view_contract_team_request_tab',
  VIEW_CONTRACT_APPROVE_LIST_TAB: 'view_contract_approve_list_tab',
  VIEW_CONTRACT_APPROVED_LIST_TAB: 'view_contract_approved_list_tab',
  VIEW_CONTRACT_ESIGN_INITIATED_TAB: 'view_contract_esign_initiated_tab',

  // Overview / dashboard (DB seed typo kept as-is: view_dashboad_page)
  VIEW_DASHBOARD_PAGE: 'view_dashboad_page',

  // Purchase / finance / AI
  VIEW_PURCHASE_PAGE: 'view_purchase_page',
  VIEW_CONTRACT_FINANCE_PAGE: 'view_contract_finance_page',
  VIEW_INVESTMENT_PAGE: 'view_investment_page',
  ADD_INVESTMENT_PAGE: 'add_investment_page',
  DETAILED_INVESTMENT_PAGE: 'detailed_investment_page',
  VIEW_REIMBURSEMENT_PAGE: 'view_reimbursement_page',
  ADD_REIMBURSEMENT_PAGE: 'add_reimbursement_page',
  DETAILED_REIMBURSEMENT_PAGE: 'detailed_reimbursement_page',
  VIEW_AI_INSIGHTS_PAGE: 'view_ai_insights_page',
  VIEW_ASK_AI_PAGE: 'view_ask_ai_page',

  // Form builder
  VIEW_FORM_BUILDER_PAGE: 'view_form_builder_page',
  ADD_FORM_BUILDER_PAGE: 'add_form_builder_page',
  DETAILED_FORM_BUILDER_PAGE: 'detailed_form_builder_page',
  VIEW_FORM_BUILDER_PUBLISHED_TAB: 'view_form_builder_published_tab',
  VIEW_FORM_BUILDER_DRAFT_TAB: 'view_form_builder_draft_tab',
  VIEW_FORM_BUILDER_IN_ACTIVE_TAB: 'view_form_builder_in_active_tab',

  // Workflow builder
  VIEW_WORKFLOW_BUILDER_PAGE: 'view_workflow_builder_page',
  ADD_WORKFLOW_BUILDER_PAGE: 'add_workflow_builder_page',
  DETAILED_WORKFLOW_BUILDER_PAGE: 'detailed_workflow_builder_page',

  // User management
  VIEW_USER_PAGE: 'view_user_page',
  ADD_USER_PAGE: 'add_user_page',
  DELETE_USER_PAGE: 'delete_user_page',
  DETAILED_USER_PAGE: 'detailed_user_page',
  VIEW_USER_TAB: 'view_user_tab',
  VIEW_DEPARTMENT_TAB: 'view_department_tab',
  ADD_DEPARTMENT_PAGE: 'add_department_page',
  DELETE_DEPARTMENT_PAGE: 'delete_department_page',
  DETAILED_DEPARTMENT_PAGE: 'detailed_department_page',
  VIEW_ROLES_TAB: 'view_roles_tab',
  ADD_ROLES_PAGE: 'add_roles_page',
  DELETE_ROLES_PAGE: 'delete_roles_page',
  DETAILED_ROLES_PAGE: 'detailed_roles_page',
  /** DB seed code ends with _table (kept as-is). */
  VIEW_FEATURE_TAB: 'view_feature_table',
  VIEW_MODULES_TAB: 'view_modules_tab',
  VIEW_PERMISSION_TAB: 'view_permission_tab',

  // Notification builder
  VIEW_NOTIFICATION_BUILDER_PAGE: 'view_notification_builder_page',
  ADD_NOTIFICATION_BUILDER_PAGE: 'add_notification_builder_page',
  DETAILED_NOTIFICATION_BUILDER_PAGE: 'detailed_notification_builder_page',

  // Connectors
  VIEW_CONNECTORS_PAGE: 'view_connectors_page',
  ADD_CONNECTORS_PAGE: 'add_connectors_page',
  DETAILED_CONNECTORS_PAGE: 'detailed_connectors_page',

  // Configurations
  VIEW_CONFIGURATIONS_PAGE: 'view_configurations_page',
  EDIT_CONFIGURATIONS_PAGE: 'edit_configurations_page',

  // Misc (from product list; may not be in seed yet)
  MYREQUESTS: 'myrequests',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export type PermissionKey = keyof typeof PERMISSIONS;
