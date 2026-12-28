/**
 * Code-based sync payload (admin → client).
 * Never send admin feature/module UUIDs — client catalogs use different ids.
 *
 * Modes:
 * - tenant: upsert master.tenants only
 * - delta: apply only listed feature/module/addon toggles (+ mapped permissions)
 * - full: desired enabled sets (activate/approve) — client turns off everything else
 */
export type ClientEntitlementSyncTenant = {
  displayId: string;
  name: string;
  email: string;
  slug: string;
  domain: string | null;
  logoId: string | null;
  regionCode: string | null;
  userSeats: number;
  blobStorageGb: number;
  status: string;
  isActive: boolean;
  description: string | null;
  businessUseCase: string | null;
  expectedUserCount: number | null;
  termsAcceptedAt: string | null;
  rejectionReason: string | null;
};

export type CodeToggle = { code: string; enabled: boolean };

export type ClientEntitlementSyncPayload = {
  mode: 'full' | 'delta' | 'tenant';
  tenant: ClientEntitlementSyncTenant;
  features?: CodeToggle[];
  modules?: CodeToggle[];
  /** Addon permissions (components), not modules — e.g. add_on_ai_summary */
  addons?: CodeToggle[];
};

export function tenantSnapshotFromRow(t: {
  displayId: string;
  name: string;
  email: string;
  slug: string;
  domain: string | null;
  logoId: string | null;
  regionCode: string | null;
  userSeats: number;
  blobStorageGb: number;
  status: string;
  isActive: boolean;
  description: string | null;
  businessUseCase: string | null;
  expectedUserCount: number | null;
  termsAcceptedAt: Date | null;
  rejectionReason: string | null;
}): ClientEntitlementSyncTenant {
  return {
    displayId: t.displayId,
    name: t.name,
    email: t.email,
    slug: t.slug,
    domain: t.domain,
    logoId: t.logoId,
    regionCode: t.regionCode,
    userSeats: t.userSeats,
    blobStorageGb: t.blobStorageGb,
    status: t.status,
    isActive: t.isActive,
    description: t.description,
    businessUseCase: t.businessUseCase,
    expectedUserCount: t.expectedUserCount,
    termsAcceptedAt: t.termsAcceptedAt
      ? t.termsAcceptedAt.toISOString()
      : null,
    rejectionReason: t.rejectionReason,
  };
}

/** Diff two code sets into enable/disable toggles. */
export function diffCodeToggles(
  previous: Iterable<string>,
  next: Iterable<string>,
): CodeToggle[] {
  const prev = new Set(previous);
  const nxt = new Set(next);
  const out: CodeToggle[] = [];
  for (const code of nxt) {
    if (!prev.has(code)) out.push({ code, enabled: true });
  }
  for (const code of prev) {
    if (!nxt.has(code)) out.push({ code, enabled: false });
  }
  return out;
}

export function buildFullEntitlementSyncPayload(input: {
  tenant: Parameters<typeof tenantSnapshotFromRow>[0];
  features: Array<{ code: string }>;
  modules: Array<{ code: string; isAddon: boolean }>;
}): ClientEntitlementSyncPayload {
  return {
    mode: 'full',
    tenant: tenantSnapshotFromRow(input.tenant),
    features: input.features.map((f) => ({ code: f.code, enabled: true })),
    modules: input.modules
      .filter((m) => !m.isAddon)
      .map((m) => ({ code: m.code, enabled: true })),
    addons: input.modules
      .filter((m) => m.isAddon)
      .map((m) => ({ code: m.code, enabled: true })),
  };
}

export function buildDeltaEntitlementSyncPayload(input: {
  tenant: Parameters<typeof tenantSnapshotFromRow>[0];
  features: CodeToggle[];
  modules: CodeToggle[];
  addons: CodeToggle[];
}): ClientEntitlementSyncPayload | null {
  if (
    input.features.length === 0 &&
    input.modules.length === 0 &&
    input.addons.length === 0
  ) {
    return null;
  }
  return {
    mode: 'delta',
    tenant: tenantSnapshotFromRow(input.tenant),
    features: input.features,
    modules: input.modules,
    addons: input.addons,
  };
}

export function buildTenantOnlySyncPayload(input: {
  tenant: Parameters<typeof tenantSnapshotFromRow>[0];
}): ClientEntitlementSyncPayload {
  return {
    mode: 'tenant',
    tenant: tenantSnapshotFromRow(input.tenant),
  };
}
