/**
 * Permission keys → DB component codes (adminAccess.components.code).
 * Keep in sync with admin-api permissions constants and Flyway V12 seed.
 */
export const PERMISSIONS = {
  VIEW_DASHBOARD: 'view_dashboard',
  VIEW_TENANTS: 'view_tenants',
  CREATE_TENANT: 'create_tenant',
  EDIT_TENANT: 'edit_tenant',
  DELETE_TENANT: 'delete_tenant',
  VIEW_REGISTRATIONS: 'view_registrations',
  APPROVE_REGISTRATION: 'approve_registration',
  EDIT_REGISTRATION: 'edit_registration',
  VIEW_PROVISIONING: 'view_provisioning',
  RUN_PROVISIONING: 'run_provisioning',
  EDIT_PROVISIONING: 'edit_provisioning',
  VIEW_ACTIVATION: 'view_activation',
  ACTIVATE_TENANT: 'activate_tenant',
  EDIT_ACTIVATION: 'edit_activation',
  VIEW_USER_TAB: 'view_user_tab',
  VIEW_ROLES_TAB: 'view_roles_tab',
  VIEW_FEATURE_TAB: 'view_feature_table',
  VIEW_MODULES_TAB: 'view_modules_tab',
  VIEW_PERMISSION_TAB: 'view_permission_tab',
  VIEW_USER_PAGE: 'view_user_page',
  ADD_USER_PAGE: 'add_user_page',
  EDIT_USER_PAGE: 'edit_user_page',
  DELETE_USER_PAGE: 'delete_user_page',
  DETAILED_USER_PAGE: 'detailed_user_page',
  ADD_ROLES_PAGE: 'add_roles_page',
  EDIT_ROLES_PAGE: 'edit_roles_page',
  DELETE_ROLES_PAGE: 'delete_roles_page',
  DETAILED_ROLES_PAGE: 'detailed_roles_page',
  EDIT_FEATURE_PAGE: 'edit_feature_page',
  EDIT_MODULE_PAGE: 'edit_module_page',
  EDIT_PERMISSION_PAGE: 'edit_permission_page',
  VIEW_ONBOARDING: 'view_onboarding',
  EDIT_ONBOARDING: 'edit_onboarding',
  VIEW_SUPPORT: 'view_support',
  RAISE_TICKET: 'raise_ticket',
  CLAIM_TICKET: 'claim_ticket',
  ESCALATE_TICKET: 'escalate_ticket',
  RESOLVE_TICKET: 'resolve_ticket',
  MANAGE_GUIDES: 'manage_guides',
  MANAGE_CONNECTORS: 'manage_connectors',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const UM_TAB_PERMISSIONS = {
  users: PERMISSIONS.VIEW_USER_TAB,
  roles: PERMISSIONS.VIEW_ROLES_TAB,
  features: PERMISSIONS.VIEW_FEATURE_TAB,
  modules: PERMISSIONS.VIEW_MODULES_TAB,
  permissions: PERMISSIONS.VIEW_PERMISSION_TAB,
} as const;

export type UmTabId = keyof typeof UM_TAB_PERMISSIONS;

export const ROUTE_PERMISSIONS = {
  '/': PERMISSIONS.VIEW_DASHBOARD,
  '/tenants': PERMISSIONS.VIEW_TENANTS,
  '/tenants/new': PERMISSIONS.CREATE_TENANT,
  '/organizations/registrations': PERMISSIONS.VIEW_REGISTRATIONS,
  '/organizations/provisioning': PERMISSIONS.VIEW_PROVISIONING,
  '/organizations/activation': PERMISSIONS.VIEW_ACTIVATION,
  '/user-management': PERMISSIONS.VIEW_USER_PAGE,
  '/profile': PERMISSIONS.VIEW_DASHBOARD,
  '/workspace/onboarding': PERMISSIONS.VIEW_ONBOARDING,
  '/workspace/support': PERMISSIONS.VIEW_SUPPORT,
  '/guides': PERMISSIONS.MANAGE_GUIDES,
  '/connectors': PERMISSIONS.MANAGE_CONNECTORS,
} as const;
