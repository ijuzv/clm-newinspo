import { adminFetch } from '../../lib/api.js';

export type AdminConnectorType = {
  id: string;
  code: string;
  category: string;
  label: string;
  description: string | null;
  hasDefaultConfig: boolean;
  isIntegrated: boolean;
  isActive: boolean;
  sortOrder: number;
};

export type AdminTenantConnector = {
  id: string;
  clientId: string;
  connectorTypeId: string;
  name: string;
  category: string;
  description: string | null;
  config: Record<string, unknown>;
  isDefault: boolean;
  isActive: boolean;
  isSynced: boolean;
  useHostedCredentials: boolean;
  createdAt: string;
  updatedAt: string;
  connectorType: {
    id: string;
    code: string;
    category: string;
    label: string;
    hasDefaultConfig: boolean;
  };
};

export function listConnectorTypes() {
  return adminFetch<AdminConnectorType[]>('/connectors/types');
}

export function listTenantConnectors(tenantId: string) {
  return adminFetch<{
    types: AdminConnectorType[];
    connectors: AdminTenantConnector[];
  }>(`/connectors/tenants/${tenantId}`);
}

export function setTenantTypeActive(
  tenantId: string,
  connectorTypeId: string,
  body: { isActive: boolean; config?: Record<string, unknown> },
) {
  return adminFetch<AdminTenantConnector>(
    `/connectors/tenants/${tenantId}/types/${connectorTypeId}/active`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
}

export function syncTenantType(
  tenantId: string,
  connectorTypeId: string,
  body?: { config?: Record<string, unknown> },
) {
  return adminFetch<AdminTenantConnector>(
    `/connectors/tenants/${tenantId}/types/${connectorTypeId}/sync`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    },
  );
}
