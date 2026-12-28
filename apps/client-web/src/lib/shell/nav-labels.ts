import type { TFunction } from 'i18next';
import { normalizeCode } from '../profile/paths.js';

/** Feature section codes from DB → navigation.json keys. */
const FEATURE_I18N: Record<string, string> = {
  overview: 'navigation:features.overview',
  procurement: 'navigation:features.procurement',
  'contract-lifecycle': 'navigation:features.contractLifecycle',
  'contract-management': 'navigation:features.contractManagement',
  settings: 'navigation:features.settings',
  administration: 'navigation:features.administration',
  'ai-agents': 'navigation:features.aiAgents',
};

/** Module codes from DB → navigation.json keys. */
const MODULE_I18N: Record<string, string> = {
  home: 'navigation:home',
  dashboard: 'navigation:dashboard',
  contracts: 'navigation:inbox',
  'contract-repository': 'navigation:contractRepository',
  'contract-finance': 'navigation:contractFinance',
  investments: 'navigation:investments',
  investment: 'navigation:investments',
  reimbursement: 'navigation:reimbursement',
  'vendor-management': 'navigation:vendorManagement',
  'vendor-feedbacks': 'navigation:vendorFeedbacks',
  'rfp-management': 'navigation:rfpManagement',
  proposals: 'navigation:proposals',
  workflows: 'navigation:workflows',
  workflow: 'navigation:workflows',
  'form-builder': 'navigation:formBuilder',
  formbuilder: 'navigation:formBuilder',
  'user-management': 'navigation:userManagement',
  'ai-insights': 'navigation:sentimentAnalysis',
  'ask-ai': 'navigation:askAi',
  'notification-templates': 'navigation:notificationTemplates',
  notifications: 'navigation:notificationTemplates',
  notification: 'navigation:notificationTemplates',
  'workflow-builder': 'navigation:workflowBuilder',
  'notification-builder': 'navigation:notificationBuilder',
  connectors: 'navigation:connectors',
  configurations: 'navigation:configurations',
};

/** Translate a nav feature section label; falls back to API name. */
export function navFeatureLabel(
  t: TFunction,
  code: string,
  fallback: string,
): string {
  const key = FEATURE_I18N[normalizeCode(code)];
  return key ? t(key, { defaultValue: fallback }) : fallback;
}

/** Translate a nav module link label; falls back to API name. */
export function navModuleLabel(
  t: TFunction,
  code: string,
  fallback: string,
): string {
  const key = MODULE_I18N[normalizeCode(code)];
  return key ? t(key, { defaultValue: fallback }) : fallback;
}
