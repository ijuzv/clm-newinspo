import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Spinner, Button } from '@heroui/react';
import { useNavigate } from '@tanstack/react-router';
import {
  fetchTenantInfrastructure,
  updateTenantInfrastructure,
  type TenantInfrastructure,
} from './infra-api.js';
import { fetchMonitoringSummary } from '../../tenant-monitoring/api/monitoring-api.js';
import { refreshQueries, getErrorMessage, getErrorStatus } from '../../../lib/api.js';
import { ErrorPage } from '../../../components/ui/index.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';

type Props = {
  slug: string;
  tenantName: string;
};

export function TenantInfraTab({ slug }: Props) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Partial<TenantInfrastructure>>({});
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const infraQuery = useQuery({
    queryKey: ['tenant-infra', slug],
    queryFn: () => fetchTenantInfrastructure(slug),
  });

  const infra = infraQuery.data;
  const stage = infra?.stage ?? 'dev';

  const summaryQuery = useQuery({
    queryKey: ['monitoring-summary', slug, stage],
    queryFn: () => fetchMonitoringSummary(slug, stage),
    refetchInterval: 30000,
  });

  const updateMutation = useMutation({
    mutationFn: (data: Partial<TenantInfrastructure>) =>
      updateTenantInfrastructure(slug, data, stage),
    onSuccess: async () => {
      await refreshQueries(queryClient, ['tenant-infra', slug]);
      toastSuccess('Infrastructure saved.');
      setIsEditing(false);
    },
    onError: (err) => toastError(getErrorMessage(err)),
  });

  const handleCopy = (text: string, key: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const summary = summaryQuery.data;

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  if (infraQuery.isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner size="md" />
      </div>
    );
  }

  // Nested 404 = no mapping yet, not a page failure.
  if (infraQuery.isError && getErrorStatus(infraQuery.error) !== 404) {
    return (
      <ErrorPage
        compact
        error={infraQuery.error}
        onRetry={() => void infraQuery.refetch()}
      />
    );
  }

  const stackName = `${stage}-${(infra?.awsRegion ?? 'apsoutheast2').replace(/-/g, '')}-${slug}-clm`;

  return (
    <div className="space-y-6">
      {/* 1. Stack Header & Controls */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
                AWS Infrastructure Topology
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Dedicated Tenant Stack
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                {stage.toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              CloudFormation Stack:{' '}
              <span className="font-mono text-neutral-800 dark:text-neutral-200 font-semibold">
                {stackName}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                if (infra) {
                  setEditForm(infra);
                  setIsEditing(true);
                }
              }}
            >
              Edit Mapping
            </Button>
          </div>
        </div>

        {/* Quick telemetry banner */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-4 border-t border-neutral-100 dark:border-neutral-800 text-xs">
          <div>
            <p className="text-neutral-500">AWS Region</p>
            <p className="font-mono font-medium text-neutral-900 dark:text-neutral-100 mt-0.5">
              {infra?.awsRegion ?? 'ap-southeast-2'}
            </p>
          </div>
          <div>
            <p className="text-neutral-500">Database Load</p>
            <p className="font-mono font-medium text-blue-600 dark:text-blue-400 mt-0.5">
              {summary?.aurora.cpu ?? 0}% CPU ({summary?.aurora.connections ?? 0} conns)
            </p>
          </div>
          <div>
            <p className="text-neutral-500">Storage Stored</p>
            <p className="font-mono font-medium text-purple-600 dark:text-purple-400 mt-0.5">
              {formatBytes(summary?.storage.bytes ?? 0)} ({(summary?.storage.objects ?? 0).toLocaleString()} objs)
            </p>
          </div>
          <div>
            <p className="text-neutral-500">API Throughput</p>
            <p className="font-mono font-medium text-emerald-600 dark:text-emerald-400 mt-0.5">
              {summary?.api.requests ?? 0} requests
            </p>
          </div>
        </div>
      </div>

      {/* 2. Unified Navigation Quick Bar */}
      <div className="flex flex-wrap gap-3">
        <button
          onClick={() => {
            void navigate({
              to: '/tenants/$slug',
              params: { slug },
              search: { tab: 'monitoring' },
            });
          }}
          className="flex-1 min-w-[200px] p-3.5 rounded-xl border border-blue-500/20 bg-blue-50/50 dark:bg-blue-950/20 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-left transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
              Live Operational Health →
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono">
              CloudWatch Live
            </span>
          </div>
          <p className="text-[11px] text-blue-600/80 dark:text-blue-400/80 mt-1">
            Real-time CPU telemetry, API latency graphs, and SQS backlog charts.
          </p>
        </button>

        <button
          onClick={() => {
            void navigate({
              to: '/tenants/$slug',
              params: { slug },
              search: { tab: 'costs' },
            });
          }}
          className="flex-1 min-w-[200px] p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-950/20 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-left transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              AWS Cost & Spend Explorer →
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono">
              Tag-Based Billing
            </span>
          </div>
          <p className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-1">
            Settled monthly spend breakdown and per-service cost analytics.
          </p>
        </button>
      </div>

      {/* 3. Physical Resource Registry Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Database Layer */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <h3 className="font-semibold text-sm">Aurora PostgreSQL Serverless v2</h3>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
              AWS/RDS
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="text-neutral-500">DB Cluster Identifier:</p>
            <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-lg font-mono text-[11px] break-all">
              <span className="text-neutral-800 dark:text-neutral-200">
                {infra?.dbClusterIdentifier || 'Not mapped'}
              </span>
              {infra?.dbClusterIdentifier && (
                <button
                  onClick={() => handleCopy(infra.dbClusterIdentifier!, 'db')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ml-2 shrink-0"
                >
                  {copiedKey === 'db' ? '✓' : 'Copy'}
                </button>
              )}
            </div>
          </div>
          {infra?.databaseSecretArn ? (
            <div className="space-y-1.5 text-xs">
              <p className="text-neutral-500">Database Secret ARN:</p>
              <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-lg font-mono text-[11px] break-all">
                <span className="text-neutral-800 dark:text-neutral-200">
                  {infra.databaseSecretArn}
                </span>
                <button
                  onClick={() => handleCopy(infra.databaseSecretArn!, 'db_sec')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ml-2 shrink-0"
                >
                  {copiedKey === 'db_sec' ? '✓' : 'Copy'}
                </button>
              </div>
            </div>
          ) : null}
          {infra?.applicationSecretArn ? (
            <div className="space-y-1.5 text-xs">
              <p className="text-neutral-500">Application Secret ARN:</p>
              <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-lg font-mono text-[11px] break-all">
                <span className="text-neutral-800 dark:text-neutral-200">
                  {infra.applicationSecretArn}
                </span>
                <button
                  onClick={() => handleCopy(infra.applicationSecretArn!, 'app_sec')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ml-2 shrink-0"
                >
                  {copiedKey === 'app_sec' ? '✓' : 'Copy'}
                </button>
              </div>
            </div>
          ) : null}
          <div className="flex items-center justify-between text-xs text-neutral-500 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            <span>Live Capacity</span>
            <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100">
              {summary?.aurora.acu ?? 0.5} ACU • {summary?.aurora.cpu ?? 0}% CPU
            </span>
          </div>
        </div>

        {/* API Gateway & Compute */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <h3 className="font-semibold text-sm">HTTP API Gateway & Lambda</h3>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
              AWS/ApiGateway
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="text-neutral-500">API Gateway ID:</p>
            <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-lg font-mono text-[11px]">
              <span className="text-neutral-800 dark:text-neutral-200">
                {infra?.apiGatewayId || 'Not mapped'} (Stage: {infra?.apiGatewayStage || '$default'})
              </span>
              {infra?.apiGatewayId && (
                <button
                  onClick={() => handleCopy(infra.apiGatewayId!, 'api')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ml-2 shrink-0"
                >
                  {copiedKey === 'api' ? '✓' : 'Copy'}
                </button>
              )}
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="text-neutral-500">API Lambda Function:</p>
            <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-lg font-mono text-[11px] break-all">
              <span className="text-neutral-800 dark:text-neutral-200">
                {infra?.apiFunctionName || 'Not mapped'}
              </span>
              {infra?.apiFunctionName && (
                <button
                  onClick={() => handleCopy(infra.apiFunctionName!, 'fn')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ml-2 shrink-0"
                >
                  {copiedKey === 'fn' ? '✓' : 'Copy'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* S3 Document Storage */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
              <h3 className="font-semibold text-sm">S3 Document Storage</h3>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
              AWS/S3
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="text-neutral-500">Bucket Name:</p>
            <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-lg font-mono text-[11px] break-all">
              <span className="text-neutral-800 dark:text-neutral-200">
                {infra?.s3BucketName || 'Not mapped'}
              </span>
              {infra?.s3BucketName && (
                <button
                  onClick={() => handleCopy(infra.s3BucketName!, 's3')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ml-2 shrink-0"
                >
                  {copiedKey === 's3' ? '✓' : 'Copy'}
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-neutral-500 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            <span>Active Usage</span>
            <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100">
              {formatBytes(summary?.storage.bytes ?? 0)} • {(summary?.storage.objects ?? 0).toLocaleString()} documents
            </span>
          </div>
        </div>

        {/* SQS Queues & Workers */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <h3 className="font-semibold text-sm">SQS Queues & Async Workers</h3>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
              AWS/SQS
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="text-neutral-500">Document Queue:</p>
            <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-lg font-mono text-[11px] break-all">
              <span className="text-neutral-800 dark:text-neutral-200">
                {infra?.sqsQueueName || 'Not mapped'}
              </span>
              {infra?.sqsQueueName && (
                <button
                  onClick={() => handleCopy(infra.sqsQueueName!, 'sqs')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ml-2 shrink-0"
                >
                  {copiedKey === 'sqs' ? '✓' : 'Copy'}
                </button>
              )}
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="text-neutral-500">Dead-Letter Queue (DLQ):</p>
            <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-lg font-mono text-[11px] break-all">
              <span className="text-neutral-800 dark:text-neutral-200">
                {infra?.sqsDlqName || 'Not mapped'}
              </span>
              {infra?.sqsDlqName && (
                <button
                  onClick={() => handleCopy(infra.sqsDlqName!, 'dlq')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ml-2 shrink-0"
                >
                  {copiedKey === 'dlq' ? '✓' : 'Copy'}
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-neutral-500 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            <span>Backlog Status</span>
            <span
              className={`font-mono font-medium ${
                (summary?.queue.dlqMessages ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {summary?.queue.pending ?? 0} pending • {summary?.queue.dlqMessages ?? 0} DLQ
            </span>
          </div>
        </div>

        {/* CloudFront CDN */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
              <h3 className="font-semibold text-sm">CloudFront CDN & Edge</h3>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
              AWS/CloudFront
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="text-neutral-500">Distribution ID:</p>
            <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-lg font-mono text-[11px]">
              <span className="text-neutral-800 dark:text-neutral-200">
                {infra?.cloudfrontDistributionId || 'Not mapped'}
              </span>
              {infra?.cloudfrontDistributionId && (
                <button
                  onClick={() => handleCopy(infra.cloudfrontDistributionId!, 'cf')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ml-2 shrink-0"
                >
                  {copiedKey === 'cf' ? '✓' : 'Copy'}
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-neutral-500 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            <span>Traffic</span>
            <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100">
              {(summary?.cloudfront.requests ?? 0).toLocaleString()} reqs • {summary?.cloudfront.errorRate ?? 0}% 5xx error
            </span>
          </div>
        </div>

        {/* AI & Bedrock */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
              <h3 className="font-semibold text-sm">AI Contract Intelligence</h3>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
              AWS/Bedrock
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="text-neutral-500">Bedrock Inference Profile ARN:</p>
            <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-lg font-mono text-[11px] break-all">
              <span className="text-neutral-800 dark:text-neutral-200">
                {infra?.bedrockInferenceProfileArn || 'Standard Model Invocation'}
              </span>
              {infra?.bedrockInferenceProfileArn && (
                <button
                  onClick={() => handleCopy(infra.bedrockInferenceProfileArn!, 'bedrock')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ml-2 shrink-0"
                >
                  {copiedKey === 'bedrock' ? '✓' : 'Copy'}
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-neutral-500 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            <span>Model Pipeline</span>
            <span className="font-mono font-medium text-emerald-600">
              Claude 3.5 Sonnet / AWS Bedrock
            </span>
          </div>
        </div>
      </div>

      {/* 4. Edit Mapping Modal/Drawer */}
      {isEditing && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 rounded-xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto border border-neutral-200 dark:border-neutral-800">
            <h3 className="text-base font-semibold">
              Edit Physical Infrastructure Mapping ({stage.toUpperCase()})
            </h3>
            <p className="text-xs text-neutral-500">
              Update the physical AWS resource identifiers for tenant <span className="font-mono">{slug}</span>.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-600 dark:text-neutral-400 mb-1">
                  AWS Region
                </label>
                <input
                  type="text"
                  value={editForm.awsRegion ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, awsRegion: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-neutral-800 dark:border-neutral-700"
                />
              </div>

              <div>
                <label className="block text-neutral-600 dark:text-neutral-400 mb-1">
                  Aurora DB Cluster Identifier
                </label>
                <input
                  type="text"
                  value={editForm.dbClusterIdentifier ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, dbClusterIdentifier: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-neutral-800 dark:border-neutral-700 font-mono"
                />
              </div>

              <div>
                <label className="block text-neutral-600 dark:text-neutral-400 mb-1">
                  API Gateway ID
                </label>
                <input
                  type="text"
                  value={editForm.apiGatewayId ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, apiGatewayId: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-neutral-800 dark:border-neutral-700 font-mono"
                />
              </div>

              <div>
                <label className="block text-neutral-600 dark:text-neutral-400 mb-1">
                  API Lambda Function Name
                </label>
                <input
                  type="text"
                  value={editForm.apiFunctionName ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, apiFunctionName: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-neutral-800 dark:border-neutral-700 font-mono"
                />
              </div>

              <div>
                <label className="block text-neutral-600 dark:text-neutral-400 mb-1">
                  S3 Document Bucket Name
                </label>
                <input
                  type="text"
                  value={editForm.s3BucketName ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, s3BucketName: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-neutral-800 dark:border-neutral-700 font-mono"
                />
              </div>

              <div>
                <label className="block text-neutral-600 dark:text-neutral-400 mb-1">
                  SQS Processing Queue Name
                </label>
                <input
                  type="text"
                  value={editForm.sqsQueueName ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, sqsQueueName: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-neutral-800 dark:border-neutral-700 font-mono"
                />
              </div>

              <div>
                <label className="block text-neutral-600 dark:text-neutral-400 mb-1">
                  SQS DLQ Name
                </label>
                <input
                  type="text"
                  value={editForm.sqsDlqName ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, sqsDlqName: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-neutral-800 dark:border-neutral-700 font-mono"
                />
              </div>

              <div>
                <label className="block text-neutral-600 dark:text-neutral-400 mb-1">
                  CloudFront Distribution ID
                </label>
                <input
                  type="text"
                  value={editForm.cloudfrontDistributionId ?? ''}
                  onChange={(e) => setEditForm({ ...editForm, cloudfrontDistributionId: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-neutral-800 dark:border-neutral-700 font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-neutral-100 dark:border-neutral-800">
              <Button
                size="sm"
                variant="secondary"
                onPress={() => setIsEditing(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                isDisabled={updateMutation.isPending}
                onPress={() => updateMutation.mutate(editForm)}
              >
                {updateMutation.isPending ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
