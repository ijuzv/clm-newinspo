import { QueryClient } from '@tanstack/react-query';
import { adminFetch } from './api.js';
import { shouldRetryQuery } from './query-retry-policy.js';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: shouldRetryQuery },
  },
});


export type HealthResponse = { status: string; service: string };

export type Client = { id: string; slug: string; name: string; status: string };

export type TestAdminRow = {
  id: string;
  task: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export function fetchHealth() {
  return adminFetch<HealthResponse>('/health');
}

export function fetchClients() {
  return adminFetch<Client[]>('/clients');
}

export function fetchTestAdmin() {
  return adminFetch<TestAdminRow[]>('/test-admin');
}
