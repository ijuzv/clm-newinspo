import type { TenantFeatureCatalog } from './feature-catalog.js';

/** Shape of PUT/PATCH body for tenant feature access (UI preview until admin-api exists). */
export type TenantFeaturesSaveRequest = {
  tenantSlug: string;
  features: Array<{
    code: string;
    enabled: boolean;
    modules: Array<{
      code: string;
      enabled: boolean;
      permissions: Array<{
        code: string;
        enabled: boolean;
      }>;
    }>;
  }>;
};

export function buildTenantFeaturesSaveRequest(
  tenantSlug: string,
  catalog: TenantFeatureCatalog,
): TenantFeaturesSaveRequest {
  return {
    tenantSlug,
    features: catalog.features.map((feature) => ({
      code: feature.id,
      enabled: feature.enabled,
      modules: feature.modules.map((module) => ({
        code: module.id,
        enabled: module.enabled,
        permissions: module.permissions.map((permission) => ({
          code: permission.id,
          enabled: permission.enabled,
        })),
      })),
    })),
  };
}
