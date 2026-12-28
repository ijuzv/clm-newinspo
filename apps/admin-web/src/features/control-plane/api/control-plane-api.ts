import {
  fetchTenant,
  fetchTenants,
  type Tenant,
} from '../../tenant-management/api/tenants-api.js';
import {
  buildControlPlaneSummary,
  CONTROL_PLANE_LICENSES,
  CONTROL_PLANE_PAYMENTS,
  CONTROL_PLANE_USAGE,
  type ControlPlaneSummary,
  type TenantLicenseRow,
  type TenantPaymentRow,
  type TenantUsageRow,
} from '../lib/seed.js';
import { buildTenantFeatureEntitlements } from '../lib/tenant-feature-entitlements.js';
import type { TenantOverviewRow } from '../lib/overview-types.js';

function delay<T>(value: T, ms = 80): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

/** Map API tenant fields to the shape control-plane mock merges expect. */
type MergeTenant = {
  slug: string;
  name: string;
  status: string;
  plan: string;
  maxUsers: number;
  storageQuotaGb: number;
  features?: Tenant['features'];
  modules?: Tenant['modules'];
};

function toMergeTenants(tenants: Tenant[]): MergeTenant[] {
  return tenants.map((t) => ({
    slug: t.slug,
    name: t.name,
    status: t.status,
    plan: t.regionCode,
    maxUsers: t.userSeats ?? 0,
    storageQuotaGb: t.blobStorageGb ?? 0,
    features: t.features,
    modules: t.modules,
  }));
}

function tenantCounts(tenants: { status: string }[]) {
  return {
    total: tenants.length,
    active: tenants.filter((t) => t.status === 'active').length,
    invited: tenants.filter((t) => t.status === 'invited').length,
    suspended: tenants.filter((t) => t.status === 'suspended').length,
  };
}

/** Merge mock usage rows with any tenants missing from seed (e.g. newly invited). */
function mergeUsage(tenants: MergeTenant[]): TenantUsageRow[] {
  const bySlug = new Map(CONTROL_PLANE_USAGE.map((r) => [r.tenantSlug, r]));
  return tenants.map((t) => {
    const existing = bySlug.get(t.slug);
    if (existing) return existing;
    return {
      tenantSlug: t.slug,
      tenantName: t.name,
      status: t.status,
      plan: t.plan,
      activeUsers: 0,
      maxUsers: t.maxUsers,
      storageUsedGb: 0,
      storageQuotaGb: t.storageQuotaGb,
      apiCalls30d: 0,
      lastActiveAt: new Date().toISOString(),
    };
  });
}

function mergePayments(tenants: MergeTenant[]): TenantPaymentRow[] {
  const bySlug = new Map(CONTROL_PLANE_PAYMENTS.map((r) => [r.tenantSlug, r]));
  return tenants.map((t) => {
    const existing = bySlug.get(t.slug);
    if (existing) return existing;
    return {
      tenantSlug: t.slug,
      tenantName: t.name,
      plan: t.plan,
      status: t.status,
      billingCycle: 'monthly' as const,
      amountUsd:
        t.plan === 'enterprise' ? 4000 : t.plan === 'standard' ? 1200 : 299,
      nextInvoiceDate: '—',
      lastPaymentDate: '—',
      paymentStatus: 'trial' as const,
    };
  });
}

function mergeLicenses(tenants: MergeTenant[]): TenantLicenseRow[] {
  const bySlug = new Map(CONTROL_PLANE_LICENSES.map((r) => [r.tenantSlug, r]));
  return tenants.map((t) => {
    const existing = bySlug.get(t.slug);
    const modulesEnabled = t.modules?.length ?? existing?.modulesEnabled ?? 0;
    const modulesLicensed = Math.max(
      modulesEnabled,
      existing?.modulesLicensed ?? (t.plan === 'enterprise' ? 24 : t.plan === 'standard' ? 14 : 6),
    );

    let features: TenantFeatureEntitlement[];
    if (t.features && t.features.length > 0) {
      const activeModuleIds = new Set(t.modules?.map((m) => m.id) ?? []);
      features = t.features.map((f) => ({
        id: f.id,
        name: f.name,
        enabled: true,
        modules: (t.modules ?? [])
          .filter((m) => m.featureId === f.id)
          .map((m) => ({
            id: m.id,
            name: m.name,
            enabled: activeModuleIds.has(m.id),
          })),
      }));
    } else if (existing?.features) {
      features = existing.features;
    } else {
      features = buildTenantFeatureEntitlements(t.plan, t.slug);
    }

    return {
      tenantSlug: t.slug,
      tenantName: t.name,
      plan: t.plan,
      status: t.status,
      seatsLicensed: t.maxUsers,
      seatsUsed: existing?.seatsUsed ?? 0,
      modulesLicensed,
      modulesEnabled,
      storageLicensedGb: t.storageQuotaGb,
      contractEnds: existing?.contractEnds ?? '—',
      features,
    };
  });
}

export async function fetchControlPlaneSummary(): Promise<ControlPlaneSummary> {
  const tenants = await fetchTenants();
  return delay(buildControlPlaneSummary(tenantCounts(tenants)));
}

export async function fetchTenantUsageRows() {
  const tenants = toMergeTenants(await fetchTenants());
  return delay(mergeUsage(tenants));
}

export async function fetchTenantPaymentRows() {
  const tenants = toMergeTenants(await fetchTenants());
  return delay(mergePayments(tenants));
}

export async function fetchTenantLicenseRows() {
  const tenants = toMergeTenants(await fetchTenants());
  return delay(mergeLicenses(tenants));
}

function mergeOverview(tenants: MergeTenant[]): TenantOverviewRow[] {
  const usage = mergeUsage(tenants);
  const payments = mergePayments(tenants);
  const licenses = mergeLicenses(tenants);
  const paymentBySlug = new Map(payments.map((r) => [r.tenantSlug, r]));
  const licenseBySlug = new Map(licenses.map((r) => [r.tenantSlug, r]));

  return usage.map((u) => {
    const payment = paymentBySlug.get(u.tenantSlug)!;
    const license = licenseBySlug.get(u.tenantSlug)!;
    return {
      tenantSlug: u.tenantSlug,
      tenantName: u.tenantName,
      status: u.status,
      plan: u.plan,
      activeUsers: u.activeUsers,
      maxUsers: u.maxUsers,
      storageUsedGb: u.storageUsedGb,
      storageQuotaGb: u.storageQuotaGb,
      apiCalls30d: u.apiCalls30d,
      lastActiveAt: u.lastActiveAt,
      billingCycle: payment.billingCycle,
      amountUsd: payment.amountUsd,
      nextInvoiceDate: payment.nextInvoiceDate,
      lastPaymentDate: payment.lastPaymentDate,
      paymentStatus: payment.paymentStatus,
      seatsLicensed: license.seatsLicensed,
      modulesLicensed: license.modulesLicensed,
      modulesEnabled: license.modulesEnabled,
      storageLicensedGb: license.storageLicensedGb,
      contractEnds: license.contractEnds,
      features: license.features,
    };
  });
}

export async function fetchTenantOverviewRows(): Promise<TenantOverviewRow[]> {
  const tenants = toMergeTenants(await fetchTenants());
  return delay(mergeOverview(tenants));
}

export async function fetchTenantOverviewBySlug(
  slug: string,
): Promise<TenantOverviewRow | null> {
  let tenant: Tenant | null = null;
  try {
    tenant = await fetchTenant(slug);
  } catch {
    // fallback if fetchTenant fails
  }
  const tenants = tenant ? [tenant] : await fetchTenants();
  const row = mergeOverview(toMergeTenants(tenants)).find(
    (r) => r.tenantSlug === slug,
  );
  return delay(row ?? null);
}
