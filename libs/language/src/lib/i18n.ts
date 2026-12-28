import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';

import enAuth from '../locales/en/auth.json' with { type: 'json' };
import enCommon from '../locales/en/common.json' with { type: 'json' };
import enContracts from '../locales/en/contracts.json' with { type: 'json' };
import enDashboard from '../locales/en/dashboard.json' with { type: 'json' };
import enAiAgents from '../locales/en/aiAgents.json' with { type: 'json' };
import enErrors from '../locales/en/errors.json' with { type: 'json' };
import enNavigation from '../locales/en/navigation.json' with { type: 'json' };
import enNotificationTemplates from '../locales/en/notificationTemplates.json' with { type: 'json' };
import enNotificationConnectors from '../locales/en/notificationConnectors.json' with { type: 'json' };
import enConnectors from '../locales/en/connectors.json' with { type: 'json' };
import enConfigurations from '../locales/en/configurations.json' with { type: 'json' };
import enSettings from '../locales/en/settings.json' with { type: 'json' };
import enStorybook from '../locales/en/storybook.json' with { type: 'json' };
import enTenantManagement from '../locales/en/tenantManagement.json' with { type: 'json' };
import enControlPlane from '../locales/en/controlPlane.json' with { type: 'json' };
import enOrganizationOnboarding from '../locales/en/organizationOnboarding.json' with { type: 'json' };
import enDevOpsPortal from '../locales/en/devOpsPortal.json' with { type: 'json' };
import enMonitoringPortal from '../locales/en/monitoringPortal.json' with { type: 'json' };
import enOrganizationRegistration from '../locales/en/organizationRegistration.json' with { type: 'json' };
import enUserManagement from '../locales/en/userManagement.json' with { type: 'json' };
import enValidation from '../locales/en/validation.json' with { type: 'json' };
import enWorkflow from '../locales/en/workflow.json' with { type: 'json' };
import enVendorSentiment from '../locales/en/vendorSentiment.json' with { type: 'json' };
import enVendors from '../locales/en/vendors.json' with { type: 'json' };
import enRfp from '../locales/en/rfp.json' with { type: 'json' };
import enProposals from '../locales/en/proposals.json' with { type: 'json' };
import enContractRepository from '../locales/en/contractRepository.json' with { type: 'json' };
import enContractFinance from '../locales/en/contractFinance.json' with { type: 'json' };
import enInvestments from '../locales/en/investments.json' with { type: 'json' };
import enReimbursement from '../locales/en/reimbursement.json' with { type: 'json' };
import enVendorFeedback from '../locales/en/vendorFeedback.json' with { type: 'json' };
import enFormBuilder from '../locales/en/formBuilder.json' with { type: 'json' };
import enRecentActivity from '../locales/en/recentActivity.json' with { type: 'json' };
import enGuides from '../locales/en/guides.json' with { type: 'json' };

import arAuth from '../locales/ar/auth.json' with { type: 'json' };
import arCommon from '../locales/ar/common.json' with { type: 'json' };
import arContracts from '../locales/ar/contracts.json' with { type: 'json' };
import arDashboard from '../locales/ar/dashboard.json' with { type: 'json' };
import arAiAgents from '../locales/ar/aiAgents.json' with { type: 'json' };
import arErrors from '../locales/ar/errors.json' with { type: 'json' };
import arNavigation from '../locales/ar/navigation.json' with { type: 'json' };
import arNotificationTemplates from '../locales/ar/notificationTemplates.json' with { type: 'json' };
import arNotificationConnectors from '../locales/ar/notificationConnectors.json' with { type: 'json' };
import arConnectors from '../locales/ar/connectors.json' with { type: 'json' };
import arConfigurations from '../locales/ar/configurations.json' with { type: 'json' };
import arSettings from '../locales/ar/settings.json' with { type: 'json' };
import arStorybook from '../locales/ar/storybook.json' with { type: 'json' };
import arTenantManagement from '../locales/ar/tenantManagement.json' with { type: 'json' };
import arControlPlane from '../locales/ar/controlPlane.json' with { type: 'json' };
import arOrganizationOnboarding from '../locales/ar/organizationOnboarding.json' with { type: 'json' };
import arDevOpsPortal from '../locales/ar/devOpsPortal.json' with { type: 'json' };
import arMonitoringPortal from '../locales/ar/monitoringPortal.json' with { type: 'json' };
import arOrganizationRegistration from '../locales/ar/organizationRegistration.json' with { type: 'json' };
import arUserManagement from '../locales/ar/userManagement.json' with { type: 'json' };
import arValidation from '../locales/ar/validation.json' with { type: 'json' };
import arWorkflow from '../locales/ar/workflow.json' with { type: 'json' };
import arVendorSentiment from '../locales/ar/vendorSentiment.json' with { type: 'json' };
import arVendors from '../locales/ar/vendors.json' with { type: 'json' };
import arRfp from '../locales/ar/rfp.json' with { type: 'json' };
import arProposals from '../locales/ar/proposals.json' with { type: 'json' };
import arContractRepository from '../locales/ar/contractRepository.json' with { type: 'json' };
import arContractFinance from '../locales/ar/contractFinance.json' with { type: 'json' };
import arInvestments from '../locales/ar/investments.json' with { type: 'json' };
import arReimbursement from '../locales/ar/reimbursement.json' with { type: 'json' };
import arVendorFeedback from '../locales/ar/vendorFeedback.json' with { type: 'json' };
import arFormBuilder from '../locales/ar/formBuilder.json' with { type: 'json' };
import arRecentActivity from '../locales/ar/recentActivity.json' with { type: 'json' };
import arGuides from '../locales/ar/guides.json' with { type: 'json' };

export const namespaces = [
  'common',
  'auth',
  'navigation',
  'dashboard',
  'aiAgents',
  'settings',
  'validation',
  'errors',
  'storybook',
  'userManagement',
  'tenantManagement',
  'controlPlane',
  'organizationOnboarding',
  'devOpsPortal',
  'monitoringPortal',
  'organizationRegistration',
  'workflow',
  'contracts',
  'notificationTemplates',
  'notificationConnectors',
  'connectors',
  'configurations',
  'vendorSentiment',
  'vendors',
  'rfp',
  'proposals',
  'contractRepository',
  'contractFinance',
  'investments',
  'reimbursement',
  'vendorFeedback',
  'formBuilder',
  'recentActivity',
  'guides',
] as const;

const resources = {
  en: {
    common: enCommon,
    auth: enAuth,
    navigation: enNavigation,
    dashboard: enDashboard,
    aiAgents: enAiAgents,
    settings: enSettings,
    validation: enValidation,
    errors: enErrors,
    storybook: enStorybook,
    userManagement: enUserManagement,
    tenantManagement: enTenantManagement,
    controlPlane: enControlPlane,
    organizationOnboarding: enOrganizationOnboarding,
    devOpsPortal: enDevOpsPortal,
    monitoringPortal: enMonitoringPortal,
    organizationRegistration: enOrganizationRegistration,
    workflow: enWorkflow,
    contracts: enContracts,
    notificationTemplates: enNotificationTemplates,
    notificationConnectors: enNotificationConnectors,
    connectors: enConnectors,
    configurations: enConfigurations,
    vendorSentiment: enVendorSentiment,
    vendors: enVendors,
    rfp: enRfp,
    proposals: enProposals,
    contractRepository: enContractRepository,
    contractFinance: enContractFinance,
    investments: enInvestments,
    reimbursement: enReimbursement,
    vendorFeedback: enVendorFeedback,
    formBuilder: enFormBuilder,
    recentActivity: enRecentActivity,
    guides: enGuides,
  },
  ar: {
    common: arCommon,
    auth: arAuth,
    navigation: arNavigation,
    dashboard: arDashboard,
    aiAgents: arAiAgents,
    settings: arSettings,
    validation: arValidation,
    errors: arErrors,
    storybook: arStorybook,
    userManagement: arUserManagement,
    tenantManagement: arTenantManagement,
    controlPlane: arControlPlane,
    organizationOnboarding: arOrganizationOnboarding,
    devOpsPortal: arDevOpsPortal,
    monitoringPortal: arMonitoringPortal,
    organizationRegistration: arOrganizationRegistration,
    workflow: arWorkflow,
    contracts: arContracts,
    notificationTemplates: arNotificationTemplates,
    notificationConnectors: arNotificationConnectors,
    connectors: arConnectors,
    configurations: arConfigurations,
    vendorSentiment: arVendorSentiment,
    vendors: arVendors,
    rfp: arRfp,
    proposals: arProposals,
    contractRepository: arContractRepository,
    contractFinance: arContractFinance,
    investments: arInvestments,
    reimbursement: arReimbursement,
    vendorFeedback: arVendorFeedback,
    formBuilder: arFormBuilder,
    recentActivity: arRecentActivity,
    guides: arGuides,
  },
};

let initialized = false;

/** ponytail: single shared i18n instance; apps call once at bootstrap */
export function initLanguage() {
  if (initialized) return i18n;

  void i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      resources,
      fallbackLng: 'en',
      defaultNS: 'common',
      ns: [...namespaces],
      interpolation: { escapeValue: false },
      detection: {
        order: ['localStorage', 'navigator'],
        caches: ['localStorage'],
      },
    });

  initialized = true;
  return i18n;
}

export { I18nextProvider, useTranslation, Trans } from 'react-i18next';
export { i18n };
