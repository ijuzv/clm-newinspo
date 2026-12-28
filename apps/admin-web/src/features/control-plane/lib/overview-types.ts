import type { TenantFeatureEntitlement } from './tenant-feature-entitlements.js';

export type TenantOverviewRow = {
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
  billingCycle: 'monthly' | 'annual';
  amountUsd: number;
  nextInvoiceDate: string;
  lastPaymentDate: string;
  paymentStatus: 'paid' | 'due' | 'overdue' | 'trial';
  seatsLicensed: number;
  modulesLicensed: number;
  modulesEnabled: number;
  storageLicensedGb: number;
  contractEnds: string;
  features: TenantFeatureEntitlement[];
};
