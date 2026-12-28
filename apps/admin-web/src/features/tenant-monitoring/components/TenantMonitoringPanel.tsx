import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Spinner, Button } from '@heroui/react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  fetchMonitoringSummary,
  fetchMonitoringMetrics,
  fetchMonitoringAlarms,
  fetchMonitoringLogs,
} from '../api/monitoring-api.js';
import { HealthBanner } from './HealthBanner.js';

export function TenantMonitoringPanel({
  slug,
  stage = 'dev',
}: {
  slug: string;
  stage?: string;
}) {
  const [range, setRange] = useState<'1h' | '24h' | '7d'>('24h');
  const [logComponent, setLogComponent] = useState<'all' | 'api' | 'worker'>('all');
  const [logFilter, setLogFilter] = useState<string>('');
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['monitoring-summary', slug, stage],
    queryFn: () => fetchMonitoringSummary(slug, stage),
    refetchInterval: 30000,
  });

  const alarmsQuery = useQuery({
    queryKey: ['monitoring-alarms', slug, stage],
    queryFn: () => fetchMonitoringAlarms(slug, stage),
    refetchInterval: 30000,
  });

  const metricsQuery = useQuery({
    queryKey: ['monitoring-metrics', slug, range, stage],
    queryFn: () => fetchMonitoringMetrics(slug, range, stage),
    refetchInterval: 60000,
  });

  const logsQuery = useQuery({
    queryKey: ['monitoring-logs', slug, logComponent, logFilter, stage],
    queryFn: () =>
      fetchMonitoringLogs(slug, {
        stage,
        component: logComponent,
        limit: 50,
        filter: logFilter || undefined,
      }),
    refetchInterval: 10 * 60 * 1000, // 10 minutes interval
  });

  if (summaryQuery.isLoading || alarmsQuery.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="md" />
      </div>
    );
  }

  const summary = summaryQuery.data;
  const alarms = alarmsQuery.data ?? [];
  const metrics = metricsQuery.data;
  const logs = logsQuery.data ?? [];

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const formatTime = (ts: string) => {
    try {
      const d = new Date(ts);
      return range === '7d'
        ? `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:00`
        : `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
    } catch {
      return ts;
    }
  };

  const formatLogDate = (ts: string) => {
    try {
      const d = new Date(ts);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const min = String(d.getMinutes()).padStart(2, '0');
      const ss = String(d.getSeconds()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
    } catch {
      return ts;
    }
  };

  const handleCopyLog = (text: string, id: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedLogId(id);
    setTimeout(() => setCopiedLogId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* 1. Health Status Banner */}
      <HealthBanner status={summary?.status ?? 'healthy'} alarms={alarms} />

      {/* 2. Top-Level Operational Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {/* API Gateway Card */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-neutral-500 font-medium">
            <span>API GATEWAY (HTTP)</span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">
              {summary?.api.errorRate ?? 0}% ERR
            </span>
          </div>
          <div className="text-2xl font-bold font-mono">
            {(summary?.api.requests ?? 0).toLocaleString()}
            <span className="text-xs font-normal text-neutral-500 ml-1">
              reqs
            </span>
          </div>
          <div className="text-xs text-neutral-500 flex justify-between pt-1 border-t border-neutral-100 dark:border-neutral-800">
            <span>Avg Latency</span>
            <span className="font-mono font-medium">
              {summary?.api.latencyMs ?? 0} ms
            </span>
          </div>
        </div>

        {/* Lambda Serverless Compute Card (5 Core V1 Metrics) */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-neutral-500 font-medium">
            <span>LAMBDA COMPUTE</span>
            <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono text-[10px]">
              {summary?.lambda?.functionCount ?? 5} Functions
            </span>
          </div>
          <div className="text-2xl font-bold font-mono">
            {(summary?.lambda?.invocations ?? 0).toLocaleString()}
            <span className="text-xs font-normal text-neutral-500 ml-1">
              invocations
            </span>
          </div>
          <div className="text-xs text-neutral-500 flex justify-between pt-1 border-t border-neutral-100 dark:border-neutral-800">
            <span>
              {(summary?.lambda?.errors ?? 0)} errs • {(summary?.lambda?.throttles ?? 0)} throt
            </span>
            <span className="font-mono font-medium">
              {(summary?.lambda?.avgDurationMs ?? 0).toFixed(0)} ms • {summary?.lambda?.concurrentExecutions ?? 0} max
            </span>
          </div>
        </div>

        {/* Aurora Database Card */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-neutral-500 font-medium">
            <span>AURORA SERVERLESS V2</span>
            <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-[10px]">
              {summary?.aurora.acu ?? 0} ACU
            </span>
          </div>
          <div className="text-2xl font-bold font-mono">
            {summary?.aurora.cpu ?? 0}%
            <span className="text-xs font-normal text-neutral-500 ml-1">
              CPU Load
            </span>
          </div>
          <div className="text-xs text-neutral-500 flex justify-between pt-1 border-t border-neutral-100 dark:border-neutral-800">
            <span>Connections</span>
            <span className="font-mono font-medium">
              {summary?.aurora.connections ?? 0} active
            </span>
          </div>
        </div>

        {/* SQS Queues & Workers Card */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-neutral-500 font-medium">
            <span>SQS & ASYNC WORKERS</span>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                (summary?.queue.dlqMessages ?? 0) > 0
                  ? 'bg-rose-500/10 text-rose-600'
                  : 'bg-emerald-500/10 text-emerald-600'
              }`}
            >
              {summary?.queue.dlqMessages ?? 0} DLQ
            </span>
          </div>
          <div className="text-2xl font-bold font-mono">
            {summary?.queue.pending ?? 0}
            <span className="text-xs font-normal text-neutral-500 ml-1">
              pending
            </span>
          </div>
          <div className="text-xs text-neutral-500 flex justify-between pt-1 border-t border-neutral-100 dark:border-neutral-800">
            <span>Oldest Msg Age</span>
            <span className="font-mono font-medium">
              {summary?.queue.oldestMessageSeconds ?? 0}s
            </span>
          </div>
        </div>

        {/* S3 Storage & CloudFront Card */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-neutral-500 font-medium">
            <span>S3 STORAGE & DOCS</span>
            <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 font-mono text-[10px]">
              {(summary?.storage.objects ?? 0).toLocaleString()} objects
            </span>
          </div>
          <div className="text-2xl font-bold font-mono">
            {formatBytes(summary?.storage.bytes ?? 0)}
            <span className="text-xs font-normal text-neutral-500 ml-1">
              stored
            </span>
          </div>
          <div className="text-xs text-neutral-500 flex justify-between pt-1 border-t border-neutral-100 dark:border-neutral-800">
            <span>CloudFront CDN</span>
            <span className="font-mono font-medium">
              {(summary?.cloudfront.requests ?? 0).toLocaleString()} reqs
            </span>
          </div>
        </div>
      </div>

      {/* 3. Range Selector & Time-Series Charts */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-4">
          <div>
            <h3 className="font-semibold text-base">Resource Utilization Telemetry</h3>
            <p className="text-xs text-neutral-500">
              Live CloudWatch metric streams sampled at {metrics?.period ?? 300}s intervals.
            </p>
          </div>
          <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-lg text-xs self-start sm:self-auto border border-neutral-200 dark:border-neutral-700 gap-1">
            {(['1h', '24h', '7d'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-md text-xs transition-all ${
                  range === r
                    ? 'bg-blue-600 text-white font-semibold shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-neutral-700/60 font-medium'
                }`}
              >
                {r.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {metricsQuery.isLoading ? (
          <div className="flex justify-center py-12">
            <Spinner size="sm" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: API Gateway & Lambda Invocations */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-neutral-700 dark:text-neutral-300">
                  Lambda Invocations & API Requests (Sum)
                </span>
                <span className="font-mono text-emerald-600">
                  {(metrics?.lambda?.invocations?.reduce((a, b) => a + b.value, 0) ?? 0).toLocaleString()} invocations
                </span>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics?.lambda?.invocations ?? []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis
                      dataKey="timestamp"
                      tickFormatter={formatTime}
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis fontSize={10} tickLine={false} axisLine={false} />
                    <Tooltip
                      labelFormatter={(label) => formatTime(String(label))}
                      formatter={(val) => [val, 'Invocations']}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#10b981"
                      fill="#10b981"
                      fillOpacity={0.15}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Aurora CPU Load */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-neutral-700 dark:text-neutral-300">
                  Aurora Serverless CPU Utilization (%)
                </span>
                <span className="font-mono text-blue-600">
                  {summary?.aurora.cpu ?? 0}% latest
                </span>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={metrics?.aurora.cpu ?? []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis
                      dataKey="timestamp"
                      tickFormatter={formatTime}
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      labelFormatter={(label) => formatTime(String(label))}
                      formatter={(val) => [`${val}%`, 'CPU Utilization']}
                    />
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. Live CloudWatch Logs Section */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm space-y-4">
        {/* Header & Controls Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <h3 className="font-semibold text-base text-neutral-900 dark:text-neutral-100">
                Live CloudWatch Logs & Event Stream
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-medium">
                {logs.length} events
              </span>
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Live execution logs and event telemetry from active tenant Lambda handlers and background workers.
            </p>
          </div>

          {/* Controls Toolbar */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            {/* Component Filter Pills */}
            <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-lg text-xs border border-neutral-200 dark:border-neutral-700 gap-1 shrink-0">
              {(['all', 'api', 'worker'] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setLogComponent(c)}
                  className={`px-3 py-1.5 rounded-md text-xs transition-all ${
                    logComponent === c
                      ? 'bg-blue-600 text-white font-semibold shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-neutral-700/60 font-medium'
                  }`}
                >
                  {c.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Keyword Search */}
            <input
              type="text"
              placeholder="Search logs..."
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value)}
              className="h-8 px-3 py-1 rounded-lg bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-blue-500 font-sans w-40 sm:w-48"
            />

            {/* Refresh Action */}
            <Button
              size="sm"
              variant="secondary"
              isIconOnly
              aria-label="Refresh logs"
              className="h-8 w-8 min-w-8 p-0 rounded-lg shrink-0 text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white"
              isDisabled={logsQuery.isFetching}
              onPress={() => void logsQuery.refetch()}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                <path d="M16 21h5v-5" />
              </svg>
            </Button>
          </div>
        </div>

        {/* Log Viewer Window */}
        <div className="bg-neutral-50 dark:bg-neutral-950/90 rounded-lg p-3 max-h-80 overflow-y-auto space-y-1.5 text-[11px] font-mono border border-neutral-200 dark:border-neutral-800">
          {logsQuery.isLoading ? (
            <div className="flex justify-center py-8">
              <Spinner size="sm" />
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-8 text-neutral-500 font-sans">
              <p className="font-medium text-neutral-700 dark:text-neutral-300">No recent log events found for component: {logComponent.toUpperCase()}</p>
              <p className="text-[11px] text-neutral-500 mt-1">
                Log stream will display real-time invocation logs from active Lambda handlers and background workers.
              </p>
            </div>
          ) : (
            logs.map((ev) => (
              <div
                key={ev.eventId}
                className="flex items-start justify-between group hover:bg-white dark:hover:bg-neutral-900 p-1.5 rounded transition-all border border-transparent hover:border-neutral-200/80 dark:hover:border-neutral-800"
              >
                <div className="flex items-start gap-2.5 break-all">
                  <span className="text-neutral-400 dark:text-neutral-500 shrink-0 text-[11px] select-none font-mono tracking-tight font-normal">
                    {formatLogDate(ev.timestamp)}
                  </span>
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-medium shrink-0 select-none bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                    {ev.component}
                  </span>
                  <span
                    className={`leading-relaxed ${
                      ev.message.includes('ERROR') || ev.message.includes('Exception')
                        ? 'text-rose-600 dark:text-rose-400 font-medium'
                        : ev.message.includes('WARN')
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {ev.message}
                  </span>
                </div>
                <button
                  onClick={() => handleCopyLog(ev.message, ev.eventId)}
                  className="opacity-0 group-hover:opacity-100 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 text-[10px] px-1.5 py-0.5 rounded bg-neutral-200/60 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 ml-2 shrink-0 select-none transition-opacity"
                >
                  {copiedLogId === ev.eventId ? 'Copied' : 'Copy'}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
