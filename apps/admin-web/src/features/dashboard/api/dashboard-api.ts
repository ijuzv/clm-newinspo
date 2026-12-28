import { adminFetch } from '../../../lib/admin-fetch.js';

export type DashboardSummary = {
  tenants: {
    total: number;
    byStatus: Record<string, number>;
  };
  registrationsPending: number;
  provisioning: {
    open: number;
    blocked: number;
    completed: number;
  };
  activationReady: number;
  usersActive: number;
};

export function fetchDashboardSummary() {
  return adminFetch<DashboardSummary>('/dashboard');
}
