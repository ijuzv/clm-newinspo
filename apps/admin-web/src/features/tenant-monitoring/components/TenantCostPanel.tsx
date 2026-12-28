import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Spinner, Button } from '@heroui/react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  fetchCostSummary,
  fetchCostTrend,
  fetchCostByService,
} from '../api/monitoring-api.js';
import { adminFetch, refreshQueries, getErrorMessage } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';

const COLORS = [
  '#3b82f6',
  '#10b981',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#64748b',
];

export function TenantCostPanel({ slug }: { slug: string }) {
  const queryClient = useQueryClient();

  const summaryQuery = useQuery({
    queryKey: ['cost-summary', slug],
    queryFn: () => fetchCostSummary(slug),
  });

  const trendQuery = useQuery({
    queryKey: ['cost-trend', slug],
    queryFn: () => fetchCostTrend(slug, 6),
  });

  const serviceQuery = useQuery({
    queryKey: ['cost-services', slug],
    queryFn: () => fetchCostByService(slug),
  });

  const syncMutation = useMutation({
    mutationFn: () =>
      adminFetch<{ syncedCount: number; errors: number }>(
        '/admin/costs/sync?daysBack=14',
        { method: 'POST' },
      ),
    onSuccess: async () => {
      await refreshQueries(
        queryClient,
        ['cost-summary', slug],
        ['cost-trend', slug],
        ['cost-services', slug],
      );
      toastSuccess('Cost sync started.');
    },
    onError: (err) => toastError(getErrorMessage(err)),
  });

  if (summaryQuery.isLoading || trendQuery.isLoading || serviceQuery.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="md" />
      </div>
    );
  }

  const summary = summaryQuery.data;
  const trend = trendQuery.data;
  const services = serviceQuery.data ?? [];

  const currentPeriod = summary?.currentMonth?.period ?? 'Current Month';
  const previousPeriod = summary?.previousMonth?.period ?? 'Previous Month';
  const changeIsPositive = (summary?.changePercentage ?? 0) >= 0;

  return (
    <div className="space-y-6">
      {/* 1. Top Cost Summary KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm space-y-2">
          <div className="text-xs text-neutral-500 font-medium uppercase tracking-wider">
            Current Month Spend ({currentPeriod})
          </div>
          <div className="text-3xl font-bold font-mono">
            ${(summary?.currentMonth?.cost ?? 0).toFixed(2)}
            <span className="text-xs font-normal text-neutral-500 ml-1">
              {summary?.currentMonth?.currency ?? 'USD'}
            </span>
          </div>
          <div className="text-xs flex items-center gap-1.5 pt-1">
            <span
              className={`font-semibold ${
                changeIsPositive
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {changeIsPositive ? '↑' : '↓'}{' '}
              {Math.abs(summary?.changePercentage ?? 0)}%
            </span>
            <span className="text-neutral-500">vs last month</span>
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm space-y-2">
          <div className="text-xs text-neutral-500 font-medium uppercase tracking-wider">
            Previous Month Spend ({previousPeriod})
          </div>
          <div className="text-3xl font-bold font-mono text-neutral-600 dark:text-neutral-400">
            ${(summary?.previousMonth?.cost ?? 0).toFixed(2)}
          </div>
          <div className="text-xs text-neutral-500 pt-1">
            Settled AWS Cost Explorer bill
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="text-xs text-neutral-500 font-medium uppercase tracking-wider">
              AWS Billing Sync Status
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Last synced:{' '}
              {summary?.lastUpdatedAt
                ? new Date(summary.lastUpdatedAt).toLocaleDateString()
                : 'Never'}
            </p>
          </div>
          <div className="pt-3">
            <Button
              size="sm"
              variant="secondary"
              isDisabled={syncMutation.isPending}
              onPress={() => syncMutation.mutate()}
              className="w-full text-xs font-medium"
            >
              {syncMutation.isPending ? 'Syncing...' : 'Sync AWS Cost Explorer'}
            </Button>
          </div>
        </div>
      </div>

      {/* 2. Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cost Trend Chart */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm space-y-4">
          <h3 className="font-semibold text-sm">Monthly Spend Trend (Last 6 Months)</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend?.monthly ?? []}>
                <defs>
                  <linearGradient id="costGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="period" fontSize={11} tickLine={false} />
                <YAxis
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `$${val}`}
                />
                <Tooltip formatter={(val) => [`$${val}`, 'Spend']} />
                <Area
                  type="monotone"
                  dataKey="cost"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#costGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Cost by Service Chart */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm space-y-4">
          <h3 className="font-semibold text-sm">Spend by AWS Service (Current Month)</h3>
          {services.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-neutral-500">
              No cost data recorded for this month yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={services}
                  layout="vertical"
                  margin={{ left: 40, right: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis
                    type="number"
                    fontSize={11}
                    tickLine={false}
                    tickFormatter={(val) => `$${val}`}
                  />
                  <YAxis
                    dataKey="service"
                    type="category"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    width={100}
                  />
                  <Tooltip formatter={(val) => [`$${val}`, 'Cost']} />
                  <Bar dataKey="cost" radius={[0, 4, 4, 0]}>
                    {services.map((entry, index) => (
                      <Cell
                        key={`cell-${entry.service}`}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
