import dummyCatalog from './tenant-features.dummy.json' with { type: 'json' };

/** Mirrors client userAccess: Feature → Module → Component (UI: Permissions). ids use stable `code` values from V15 seed. */
export type TenantPermissionNode = {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
};

export type TenantModuleNode = {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  permissions: TenantPermissionNode[];
};

export type TenantFeatureNode = {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  modules: TenantModuleNode[];
};

export type TenantFeatureCatalog = {
  features: TenantFeatureNode[];
};

/** ponytail: UI-only catalog aligned with client V15__features_seed.sql */
export function getDummyTenantFeatures(): TenantFeatureCatalog {
  return structuredClone(dummyCatalog) as TenantFeatureCatalog;
}

export const TENANT_STATUSES = [
  'draft',
  'invited',
  'clarification',
  'pending_review',
  'approved',
  'rejected',
  'provisioned',
  'active',
  'suspended',
] as const;

export const TENANT_EDITABLE_STATUSES = new Set([
  'draft',
  'invited',
  'clarification',
  'active',
]);

export const TENANT_REGIONS = [
  'ap-southeast-2',
  'us-east-1',
] as const;
