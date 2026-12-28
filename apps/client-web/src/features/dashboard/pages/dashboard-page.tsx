import { usePermissions } from '../../../lib/permissions/index.js';
import { AdminDashboard } from '../components/admin-dashboard.js';
import { SummaryDashboard } from '../components/summary-dashboard.js';

/**
 * Admin → full overview + capacity; everyone else → permission-gated summary.
 * Both reuse the same MetricTile / ChartPanel / ProcurementSegment design.
 */
export function DashboardPage() {
  const { isAdmin } = usePermissions();
  return isAdmin ? <AdminDashboard /> : <SummaryDashboard />;
}
