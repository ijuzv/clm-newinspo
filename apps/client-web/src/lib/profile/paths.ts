export function normalizeCode(code: string): string {
  return code.toLowerCase().replace(/_/g, '-');
}

/**
 * Map module codes from userAccess.modules onto SPA routes.
 * Covers DB codes (HOME, WORKFLOWS, FORM_BUILDER, USER_MANAGEMENT, contract).
 */
export function modulePath(code: string): string {
  const key = normalizeCode(code);
  const aliases: Record<string, string> = {
    home: '/',
    dashboard: '/dashboard',
    // contract: '/contract-management',
    contracts: '/contracts',
    'contract-repository': '/contract-repository',
    'vendor-management': '/vendor-management',
    'vendor-feedbacks': '/vendor-feedbacks',
    'rfp-management': '/rfp-management',
    proposals: '/proposals',
    'purchase-orders': '/purchase-orders',
    'contract-finance': '/contract-finance',
    investments: '/investments',
    investment: '/investments',
    reimbursement: '/reimbursement',
    'ai-insights': '/ai-insights',
    'ask-ai': '/ask-ai',
    workflows: '/workflows',
    workflow: '/workflows',
    'workflow-builder': '/workflows',
    'form-builder': '/form-builder',
    formbuilder: '/form-builder',
    form_builder: '/form-builder',
    'user-management': '/user-management',
    usermanagement: '/user-management',
    notification: '/notification-templates',
    notifications: '/notification-templates',
    'notification-templates': '/notification-templates',
    'notification-builder': '/notification-templates',
  };
  return aliases[key] ?? `/${key}`;
}
