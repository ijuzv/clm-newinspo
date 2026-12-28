import { clientFetch } from '../../../lib/query.js';
import type {
  DashboardOverview,
  DashboardRangeDays,
  DashboardSummary,
} from './types.js';

export function fetchDashboardOverview(days: DashboardRangeDays) {
  return clientFetch<DashboardOverview>(`/dashboard/overview?days=${days}`);
}

export function fetchDashboardSummary() {
  return clientFetch<DashboardSummary>('/dashboard/summary');
}
