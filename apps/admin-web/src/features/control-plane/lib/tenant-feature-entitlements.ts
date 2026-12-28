import { getDummyTenantFeatures } from '../../tenant-management/lib/feature-catalog.js';

export type TenantFeatureEntitlement = {
  id: string;
  name: string;
  enabled: boolean;
  modules: Array<{ id: string; name: string; enabled: boolean }>;
};

const PLAN_FEATURES: Record<string, string[]> = {
  starter: ['overview', 'procurement'],
  standard: ['overview', 'procurement', 'contract_lifecycle', 'finance'],
  enterprise: ['overview', 'procurement', 'contract_lifecycle', 'finance', 'settings'],
};

/** ponytail: per-tenant module toggles for simulation — upgrade path is tenant features panel sync */
const SLUG_DISABLED_MODULES: Record<string, string[]> = {
  acme: ['ai_insights'],
  northwind: ['contract_finance', 'proposals'],
  contoso: ['rfp_management', 'proposals', 'contracts'],
  globex: ['workflow_builder', 'form_builder', 'purchase_orders'],
  'summit-retail': ['ai_insights'],
};

/** Build client-facing feature summary from plan + tenant slug. */
export function buildTenantFeatureEntitlements(
  plan: string,
  slug: string,
): TenantFeatureEntitlement[] {
  const catalog = getDummyTenantFeatures();
  const included = new Set(PLAN_FEATURES[plan] ?? PLAN_FEATURES.starter);
  const disabledModules = new Set(SLUG_DISABLED_MODULES[slug] ?? []);

  return catalog.features.map((feature) => {
    const featureEnabled = included.has(feature.id);
    return {
      id: feature.id,
      name: feature.name,
      enabled: featureEnabled,
      modules: feature.modules.map((module) => ({
        id: module.id,
        name: module.name,
        enabled: featureEnabled && !disabledModules.has(module.id),
      })),
    };
  });
}
