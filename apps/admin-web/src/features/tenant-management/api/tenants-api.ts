import { adminFetch, ApiHttpError } from '../../../lib/api.js';

export type TenantFeature = {
  id: string;
  code: string;
  name: string;
  description: string | null;
};

export type TenantModule = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isAddon: boolean;
  featureId: string;
  parentModuleId: string | null;
};

export type Tenant = {
  id: string;
  displayId: string;
  name: string;
  email: string;
  slug: string;
  domain: string | null;
  logoId: string | null;
  description?: string | null;
  businessUseCase?: string | null;
  expectedUserCount?: number | null;
  regionId: string;
  regionCode: string;
  regionName: string;
  userSeats: number;
  blobStorageGb: number;
  status: string;
  isActive: boolean;
  entitlementsPendingSync?: boolean;
  lastSyncedEntitlements?: {
    featureCodes: string[];
    moduleCodes: string[];
    addonCodes: string[];
  } | null;
  termsAcceptedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  features?: TenantFeature[];
  modules?: TenantModule[];
};

export type TenantWrite = {
  name: string;
  email: string;
  domain: string;
  status: string;
  maxUsers: number;
  storageQuotaGb: number;
  region: string;
  description?: string;
  businessUseCase?: string;
  expectedUserCount?: number | null;
  /** Set when the invited tenant accepts terms on submit for review. */
  termsAcceptedAt?: string | null;
  /** Display-only on edit; generated on create. */
  slug?: string;
};

export type TenantUpdate = Partial<TenantWrite>;

export type CatalogModule = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  order: number;
  isAddon: boolean;
  parentModuleId: string | null;
  featureId: string;
};

export type CatalogFeature = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  order: number;
  modules: CatalogModule[];
};

export type RegionOption = {
  id: string;
  code: string;
  name: string;
};

export type RegistrationReviewDetail = Tenant & {
  rejectionReason: string | null;
  termsAcceptedAt: string | null;
  invitedBy: string | null;
  invitedAt: string | null;
  actionBy: string | null;
  actionAt: string | null;
  statusHistory: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    actedBy: string | null;
    actedAt: string;
    reason: string | null;
  }>;
};

function toWriteBody(
  body: TenantWrite,
  catalogs: { regions: RegionOption[] },
) {
  const region = catalogs.regions.find((r) => r.code === body.region);
  if (!region) throw new Error(`Unknown region: ${body.region}`);
  return {
    name: body.name,
    email: body.email,
    domain: body.domain || null,
    regionId: region.id,
    userSeats: body.maxUsers,
    blobStorageGb: body.storageQuotaGb,
    description: body.description?.trim() || null,
    businessUseCase: body.businessUseCase?.trim() || null,
    expectedUserCount: body.expectedUserCount ?? null,
    ...(body.termsAcceptedAt ? { termsAcceptedAt: body.termsAcceptedAt } : {}),
  };
}

export function fetchFeatureCatalog() {
  return adminFetch<CatalogFeature[]>('/admin/feature-catalog');
}

export function fetchRegions() {
  return adminFetch<RegionOption[]>('/admin/regions');
}

export function fetchTenants() {
  return adminFetch<Tenant[]>('/clients/tenants?tab=tenants');
}

export function fetchRegistrationReviews() {
  return adminFetch<Tenant[]>('/clients/tenants?tab=registration-review');
}

export function fetchTenantById(id: string) {
  return adminFetch<Tenant>(`/clients/tenants/${id}`);
}

export async function fetchTenant(slug: string) {
  const list = await fetchTenants();
  const hit = list.find((t) => t.slug === slug);
  if (!hit) throw new ApiHttpError(404, `Tenant ${slug} not found`);
  return fetchTenantById(hit.id);
}

export function fetchRegistrationReview(id: string) {
  return adminFetch<RegistrationReviewDetail>(
    `/clients/tenants/${id}/registration-review`,
  );
}

export type ApiSuccess = {
  success: true;
  message: string;
  sync?: 'ok' | 'skipped' | 'failed' | 'noop';
};

export async function createTenant(body: TenantWrite) {
  const regions = await fetchRegions();
  return adminFetch<ApiSuccess>('/clients/tenants', {
    method: 'POST',
    body: JSON.stringify(toWriteBody(body, { regions })),
  });
}

export async function updateTenant(slug: string, body: TenantUpdate) {
  const current = await fetchTenant(slug);
  const merged: TenantWrite = {
    name: body.name ?? current.name,
    email: body.email ?? current.email,
    domain: body.domain ?? current.domain ?? '',
    status: body.status ?? current.status,
    maxUsers: body.maxUsers ?? current.userSeats,
    storageQuotaGb: body.storageQuotaGb ?? current.blobStorageGb,
    region: body.region ?? current.regionCode,
    description: body.description ?? current.description ?? '',
    businessUseCase: body.businessUseCase ?? current.businessUseCase ?? '',
    expectedUserCount:
      body.expectedUserCount ?? current.expectedUserCount ?? null,
    termsAcceptedAt: body.termsAcceptedAt ?? current.termsAcceptedAt ?? null,
    slug: current.slug,
  };
  const regions = await fetchRegions();
  return adminFetch<ApiSuccess>(`/clients/tenants/${current.id}`, {
    method: 'PUT',
    body: JSON.stringify(toWriteBody(merged, { regions })),
  });
}

export function saveTenantEntitlements(
  id: string,
  body: {
    featureCodes: string[];
    moduleCodes: string[];
  },
) {
  return adminFetch<ApiSuccess>(`/clients/tenants/${id}/entitlements`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function syncTenantFeaturesToClient(id: string) {
  return adminFetch<ApiSuccess & { sync?: string }>(
    `/clients/tenants/${id}/sync-features`,
    {
      method: 'POST',
    },
  );
}

export async function inviteTenantById(id: string) {
  return adminFetch<ApiSuccess>(`/clients/tenants/${id}/actions`, {
    method: 'POST',
    body: JSON.stringify({ type: 'invite' }),
  });
}

export function tenantAdminAction(
  id: string,
  type: 'invite' | 'submit' | 'approve' | 'reject' | 'activate',
  opts?: {
    reason?: string;
    featureIds?: string[];
    moduleIds?: string[];
  },
) {
  return adminFetch<ApiSuccess>(`/clients/tenants/${id}/actions`, {
    method: 'POST',
    body: JSON.stringify({
      type,
      reason: opts?.reason,
      featureIds: opts?.featureIds,
      moduleIds: opts?.moduleIds,
    }),
  });
}

export function deleteTenant(_slug: string) {
  return Promise.reject(new Error('Delete is not supported yet'));
}

export function toFormValues(tenant: Tenant): TenantWrite {
  return {
    slug: tenant.slug,
    name: tenant.name,
    email: tenant.email,
    domain: tenant.domain ?? '',
    status: tenant.status,
    maxUsers: tenant.userSeats,
    storageQuotaGb: tenant.blobStorageGb,
    region: tenant.regionCode,
    description: tenant.description ?? '',
    businessUseCase: tenant.businessUseCase ?? '',
    expectedUserCount: tenant.expectedUserCount ?? null,
    termsAcceptedAt: tenant.termsAcceptedAt ?? null,
  };
}

export type SupportTicket = {
  id: string;
  tenantId: string;
  subject: string;
  description: string;
  status: string;
  claimedBy: string | null;
  escalateReason: string | null;
  comments?: Array<{
    id: string;
    body: string;
    createdAt: string;
    authorId: string | null;
  }>;
  createdAt: string;
  tenant?: {
    id: string;
    name: string;
    slug: string;
    displayId: string;
  };
};

export type TicketListFilter = 'all' | 'mine' | 'escalated';

export function fetchTenantTickets(
  tenantId: string,
  filter: TicketListFilter = 'all',
) {
  const params = new URLSearchParams();
  if (filter === 'escalated') params.set('escalatedOnly', 'true');
  if (filter === 'mine') params.set('claimedByMe', 'true');
  const qs = params.toString();
  return adminFetch<SupportTicket[]>(
    `/clients/tenants/${tenantId}/tickets${qs ? `?${qs}` : ''}`,
  );
}

export function fetchTicket(id: string) {
  return adminFetch<SupportTicket>(`/support-tickets/${id}`);
}

export function raiseTicket(
  tenantId: string,
  body: { subject: string; description: string },
) {
  return adminFetch<SupportTicket>(`/clients/tenants/${tenantId}/tickets`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function claimTicket(id: string) {
  return adminFetch(`/support-tickets/${id}/claim`, { method: 'POST' });
}

export function escalateTicket(id: string, reason: string) {
  return adminFetch(`/support-tickets/${id}/escalate`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function resolveTicket(id: string, comment: string) {
  return adminFetch(`/support-tickets/${id}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ comment }),
  });
}

export interface DomainConfig {
  stage: string;
  suffix: string;
  pattern: string;
  placeholder: string;
  example: string;
}

export interface DomainCheckResult {
  available: boolean;
  reason?: string;
  prefix?: string;
  domain?: string;
  suffix?: string;
}

export function fetchDomainConfig(): Promise<DomainConfig> {
  return adminFetch<DomainConfig>('/clients/tenants/domain-config');
}

export function checkDomainAvailability(
  prefixOrDomain: string,
  excludeTenantId?: string,
): Promise<DomainCheckResult> {
  const params = new URLSearchParams();
  params.set('prefix', prefixOrDomain);
  if (excludeTenantId) params.set('excludeTenantId', excludeTenantId);
  return adminFetch<DomainCheckResult>(
    `/clients/tenants/check-domain?${params.toString()}`,
  );
}
