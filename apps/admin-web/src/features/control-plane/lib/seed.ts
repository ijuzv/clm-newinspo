/** UI-only control-plane mock — usage, billing, licenses per tenant. */

import type { TenantFeatureEntitlement } from './tenant-feature-entitlements.js';
import { buildTenantFeatureEntitlements } from './tenant-feature-entitlements.js';
export type TenantUsageRow = {
  tenantSlug: string;
  tenantName: string;
  status: string;
  plan: string;
  activeUsers: number;
  maxUsers: number;
  storageUsedGb: number;
  storageQuotaGb: number;
  apiCalls30d: number;
  lastActiveAt: string;
};

export type TenantPaymentRow = {
  tenantSlug: string;
  tenantName: string;
  plan: string;
  status: string;
  billingCycle: 'monthly' | 'annual';
  amountUsd: number;
  nextInvoiceDate: string;
  lastPaymentDate: string;
  paymentStatus: 'paid' | 'due' | 'overdue' | 'trial';
};

export type TenantLicenseRow = {
  tenantSlug: string;
  tenantName: string;
  plan: string;
  status: string;
  seatsLicensed: number;
  seatsUsed: number;
  modulesLicensed: number;
  modulesEnabled: number;
  storageLicensedGb: number;
  contractEnds: string;
  features: TenantFeatureEntitlement[];
};

export type ControlPlaneSummary = {
  totalTenants: number;
  activeTenants: number;
  invitedTenants: number;
  suspendedTenants: number;
  totalSeatsUsed: number;
  totalSeatsLicensed: number;
  mrrUsd: number;
  overduePayments: number;
};

export const CONTROL_PLANE_USAGE: TenantUsageRow[] = [
  {
    tenantSlug: 'acme',
    tenantName: 'Acme Corporation',
    status: 'active',
    plan: 'enterprise',
    activeUsers: 186,
    maxUsers: 250,
    storageUsedGb: 312,
    storageQuotaGb: 500,
    apiCalls30d: 482_100,
    lastActiveAt: '2026-08-31T09:12:00.000Z',
  },
  {
    tenantSlug: 'northwind',
    tenantName: 'Northwind Traders',
    status: 'active',
    plan: 'standard',
    activeUsers: 38,
    maxUsers: 50,
    storageUsedGb: 64,
    storageQuotaGb: 100,
    apiCalls30d: 91_240,
    lastActiveAt: '2026-08-30T16:40:00.000Z',
  },
  {
    tenantSlug: 'contoso',
    tenantName: 'Contoso Ltd',
    status: 'inactive',
    plan: 'starter',
    activeUsers: 0,
    maxUsers: 10,
    storageUsedGb: 8,
    storageQuotaGb: 20,
    apiCalls30d: 420,
    lastActiveAt: '2026-06-02T11:00:00.000Z',
  },
  {
    tenantSlug: 'globex',
    tenantName: 'Globex Industries',
    status: 'suspended',
    plan: 'standard',
    activeUsers: 12,
    maxUsers: 75,
    storageUsedGb: 41,
    storageQuotaGb: 150,
    apiCalls30d: 2_180,
    lastActiveAt: '2026-07-08T08:15:00.000Z',
  },
  {
    tenantSlug: 'summit-retail',
    tenantName: 'Summit Retail',
    status: 'active',
    plan: 'starter',
    activeUsers: 6,
    maxUsers: 10,
    storageUsedGb: 9,
    storageQuotaGb: 20,
    apiCalls30d: 12_400,
    lastActiveAt: '2026-08-31T14:05:00.000Z',
  },
];

export const CONTROL_PLANE_PAYMENTS: TenantPaymentRow[] = [
  {
    tenantSlug: 'acme',
    tenantName: 'Acme Corporation',
    plan: 'enterprise',
    status: 'active',
    billingCycle: 'annual',
    amountUsd: 48_000,
    nextInvoiceDate: '2027-01-12',
    lastPaymentDate: '2026-01-12',
    paymentStatus: 'paid',
  },
  {
    tenantSlug: 'northwind',
    tenantName: 'Northwind Traders',
    plan: 'standard',
    status: 'active',
    billingCycle: 'monthly',
    amountUsd: 1_200,
    nextInvoiceDate: '2026-09-01',
    lastPaymentDate: '2026-08-01',
    paymentStatus: 'paid',
  },
  {
    tenantSlug: 'contoso',
    tenantName: 'Contoso Ltd',
    plan: 'starter',
    status: 'inactive',
    billingCycle: 'monthly',
    amountUsd: 299,
    nextInvoiceDate: '2026-05-01',
    lastPaymentDate: '2026-04-01',
    paymentStatus: 'overdue',
  },
  {
    tenantSlug: 'globex',
    tenantName: 'Globex Industries',
    plan: 'standard',
    status: 'suspended',
    billingCycle: 'monthly',
    amountUsd: 1_200,
    nextInvoiceDate: '2026-08-01',
    lastPaymentDate: '2026-07-01',
    paymentStatus: 'due',
  },
  {
    tenantSlug: 'summit-retail',
    tenantName: 'Summit Retail',
    plan: 'starter',
    status: 'active',
    billingCycle: 'monthly',
    amountUsd: 299,
    nextInvoiceDate: '2026-09-25',
    lastPaymentDate: '2026-08-25',
    paymentStatus: 'paid',
  },
];

export const CONTROL_PLANE_LICENSES: TenantLicenseRow[] = [
  {
    tenantSlug: 'acme',
    tenantName: 'Acme Corporation',
    plan: 'enterprise',
    status: 'active',
    seatsLicensed: 250,
    seatsUsed: 186,
    modulesLicensed: 24,
    modulesEnabled: 22,
    storageLicensedGb: 500,
    contractEnds: '2027-01-12',
    features: buildTenantFeatureEntitlements('enterprise', 'acme'),
  },
  {
    tenantSlug: 'northwind',
    tenantName: 'Northwind Traders',
    plan: 'standard',
    status: 'active',
    seatsLicensed: 50,
    seatsUsed: 38,
    modulesLicensed: 14,
    modulesEnabled: 12,
    storageLicensedGb: 100,
    contractEnds: '2026-12-04',
    features: buildTenantFeatureEntitlements('standard', 'northwind'),
  },
  {
    tenantSlug: 'contoso',
    tenantName: 'Contoso Ltd',
    plan: 'starter',
    status: 'inactive',
    seatsLicensed: 10,
    seatsUsed: 0,
    modulesLicensed: 6,
    modulesEnabled: 4,
    storageLicensedGb: 20,
    contractEnds: '2026-04-22',
    features: buildTenantFeatureEntitlements('starter', 'contoso'),
  },
  {
    tenantSlug: 'globex',
    tenantName: 'Globex Industries',
    plan: 'standard',
    status: 'suspended',
    seatsLicensed: 75,
    seatsUsed: 12,
    modulesLicensed: 14,
    modulesEnabled: 8,
    storageLicensedGb: 150,
    contractEnds: '2026-11-08',
    features: buildTenantFeatureEntitlements('standard', 'globex'),
  },
  {
    tenantSlug: 'summit-retail',
    tenantName: 'Summit Retail',
    plan: 'starter',
    status: 'active',
    seatsLicensed: 10,
    seatsUsed: 6,
    modulesLicensed: 6,
    modulesEnabled: 5,
    storageLicensedGb: 20,
    contractEnds: '2027-08-25',
    features: buildTenantFeatureEntitlements('starter', 'summit-retail'),
  },
];

export function buildControlPlaneSummary(
  tenantCounts: { total: number; active: number; invited: number; suspended: number },
): ControlPlaneSummary {
  const seatsUsed = CONTROL_PLANE_USAGE.reduce((s, r) => s + r.activeUsers, 0);
  const seatsLicensed = CONTROL_PLANE_LICENSES.reduce(
    (s, r) => s + r.seatsLicensed,
    0,
  );
  const mrrUsd = CONTROL_PLANE_PAYMENTS.reduce((s, r) => {
    if (r.paymentStatus === 'trial') return s;
    return s + (r.billingCycle === 'annual' ? r.amountUsd / 12 : r.amountUsd);
  }, 0);
  const overduePayments = CONTROL_PLANE_PAYMENTS.filter(
    (r) => r.paymentStatus === 'overdue' || r.paymentStatus === 'due',
  ).length;

  return {
    totalTenants: tenantCounts.total,
    activeTenants: tenantCounts.active,
    invitedTenants: tenantCounts.invited,
    suspendedTenants: tenantCounts.suspended,
    totalSeatsUsed: seatsUsed,
    totalSeatsLicensed: seatsLicensed,
    mrrUsd: Math.round(mrrUsd),
    overduePayments,
  };
}
