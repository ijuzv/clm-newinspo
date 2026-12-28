/**
 * Role import permission presets.
 * Frontend only shows preset name/code; backend expands to component codes.
 */

export const ROLE_PERMISSION_PRESETS = {
  requestor: {
    code: 'requestor',
    name: 'Requestor',
    permissionCodes: [
      'view_contract_page',
      'add_contract_page',
      'detailed_contract_page',
      'view_contract_my_request_tab',
    ],
  },
  approver: {
    code: 'approver',
    name: 'Approver',
    permissionCodes: [
      'view_contract_page',
      'add_contract_page',
      'detailed_contract_page',
      'view_contract_my_request_tab',
      'view_contract_approve_list_tab',
      'view_contract_approved_list_tab',
      'view_contract_esign_initiated_tab',
    ],
  },
  delegate_user: {
    code: 'delegate_user',
    name: 'Delegate user',
    permissionCodes: [
      'view_contract_page',
      'add_contract_page',
      'detailed_contract_page',
      'view_contract_my_request_tab',
      'view_contract_approve_list_tab',
      'view_contract_approved_list_tab',
      'view_contract_esign_initiated_tab',
    ],
  },
  reporting_manager: {
    code: 'reporting_manager',
    name: 'Reporting Manager',
    permissionCodes: [
      'view_contract_page',
      'add_contract_page',
      'detailed_contract_page',
      'view_contract_my_request_tab',
      'view_contract_approve_list_tab',
      'view_contract_approved_list_tab',
      'view_contract_esign_initiated_tab',
    ],
  },
  admin: {
    code: 'admin',
    name: 'Admin',
    permissionCodes: [
      'view_ai_insights_page',
      'view_ask_ai_page',
      'view_contract_page',
      'add_contract_page',
      'detailed_contract_page',
      'view_contract_my_request_tab',
      'view_contract_team_request_tab',
      'view_contract_approve_list_tab',
      'view_contract_approved_list_tab',
      'view_contract_esign_initiated_tab',
      'view_contract_repository_page',
      'view_contract_repository_my_tab',
      'view_contract_repository_team_tab',
      'detail_contract_repository_page',
      'add_vendor_page',
      'view_vendor_page',
      'view_user_tab',
      'view_user_page',
      'add_user_page',
      'delete_user_page',
      'detailed_user_page',
      'view_department_tab',
      'add_department_page',
      'delete_department_page',
      'view_roles_tab',
      'add_roles_page',
      'delete_roles_page',
      'detailed_roles_page',
      'view_modules_tab',
      'view_permission_tab',
      'view_contract_finance_page',
      'view_form_builder_page',
      'add_form_builder_page',
      'detailed_form_builder_page',
      'view_form_builder_active_tab',
      'view_form_builder_working_tab',
      'view_form_builder_history_tab',
      'view_rfp_page',
      'add_rfp_page',
      'view_rfp_my_request_tab',
      'view_rfp_team_request_tab',
      'view_rfp_approve_list_tab',
      'view_rfp_approved_list_tab',
      'view_vendor_feedback_page',
      'view_proposals_page',
      'view_proposal_vendor_list',
      'create_proposal_submission',
      'edit_proposal_submission',
      'submit_proposal_submission',
      'view_proposal_internal_insights',
      'award_create_contract_page',
      'add_winner_page',
      'view_workflow_builder_page',
      'add_workflow_builder_page',
      'detailed_workflow_builder_page',
      'view_workflow_builder_active_tab',
      'view_workflow_builder_working_tab',
      'view_workflow_builder_history_tab',
      'view_notification_builder_page',
      'add_notification_builder_page',
      'detailed_notification_builder_page',
      'view_connectors_page',
      'add_connectors_page',
      'detailed_connectors_page',
      'view_connector_all_tab',
      'view_connector_notification_tab',
      'view_connector_sap_tab',
      'view_connector_oracle_fusion_tab',
      'view_connector_intra_tab',
      'view_configurations_page',
      'edit_configurations_page',
    ],
  },
} as const;

export type RolePermissionPresetCode = keyof typeof ROLE_PERMISSION_PRESETS;

export const ROLE_PERMISSION_PRESET_CODES = Object.keys(
  ROLE_PERMISSION_PRESETS,
) as RolePermissionPresetCode[];

export function isRolePermissionPresetCode(
  value: string,
): value is RolePermissionPresetCode {
  return value in ROLE_PERMISSION_PRESETS;
}

export function resolvePresetPermissionCodes(
  preset: RolePermissionPresetCode,
): readonly string[] {
  return ROLE_PERMISSION_PRESETS[preset].permissionCodes;
}

/** Resolve preset from code or display name (case-insensitive). */
export function resolvePresetFromInput(
  value: string,
): RolePermissionPresetCode | null {
  const key = value.trim().toLowerCase().replace(/\s+/g, '_');
  if (isRolePermissionPresetCode(key)) return key;
  const byName = ROLE_PERMISSION_PRESET_CODES.find(
    (code) => ROLE_PERMISSION_PRESETS[code].name.toLowerCase() === value.trim().toLowerCase(),
  );
  return byName ?? null;
}
