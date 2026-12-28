import { adminFetch } from '../../../lib/api.js';

export type ProvisioningListItem = {
  id: string;
  status: string;
  claimedBy: string | null;
  claimedAt: string | null;
  canComplete: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  stepProgress: { done: number; total: number };
  tenant: {
    id: string;
    displayId: string;
    name: string;
    email: string;
    slug: string;
    status: string;
    region: { code: string; name: string };
  };
};

export type ProvisioningDetail = {
  id: string;
  status: string;
  claimedBy: string | null;
  claimedAt: string | null;
  canComplete: boolean;
  completedAt: string | null;
  isMine: boolean;
  canUpdateSteps: boolean;
  tenantId: string;
  tenant: {
    id: string;
    displayId: string;
    name: string;
    email: string;
    slug: string;
    status: string;
    region: { code: string; name: string };
  };
  steps: Array<{
    id: string;
    status: string;
    issueNote: string | null;
    completedAt: string | null;
    stepDef: {
      id: string;
      code: string;
      name: string;
      description: string | null;
      sortOrder: number;
    };
    logs: Array<{
      id: string;
      fromStatus: string | null;
      toStatus: string;
      reason: string | null;
      actedBy: string | null;
      createdAt: string;
    }>;
  }>;
  stepLogs: Array<{
    id: string;
    stepId: string;
    fromStatus: string | null;
    toStatus: string;
    reason: string | null;
    actedBy: string | null;
    actorName: string;
    createdAt: string;
  }>;
};

export type ProvisioningTab = 'queue' | 'mine' | 'all' | 'completed';

export function fetchProvisionings(params?: {
  tab?: ProvisioningTab;
  search?: string;
}) {
  const q = new URLSearchParams();
  if (params?.tab) q.set('tab', params.tab);
  if (params?.search) q.set('search', params.search);
  const qs = q.toString();
  return adminFetch<ProvisioningListItem[]>(
    `/provisionings${qs ? `?${qs}` : ''}`,
  );
}

export function fetchProvisioning(id: string) {
  return adminFetch<ProvisioningDetail>(`/provisionings/${id}`);
}

export function provisioningAction(
  id: string,
  body: {
    type: 'claim' | 'reassign' | 'update_step' | 'complete';
    userId?: string;
    stepId?: string;
    status?: string;
    reason?: string;
    message?: string;
    stage?: string;
    infra?: any;
  },
) {
  return adminFetch<{ success: boolean; message: string }>(
    `/provisionings/${id}/actions`,
    { method: 'POST', body: JSON.stringify(body) },
  );
}
