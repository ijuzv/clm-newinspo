import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { Button, ErrorPage } from '../../components/ui/index.js';
import { Dialog } from '../../components/ui/dialog.js';
import { getErrorMessage } from '../../lib/api.js';
import { toastError, toastSuccess } from '../../lib/toast.js';
import { StatusBadge } from '../tenant-management/components/ui.js';
import { listSyncTenants, type GuideSyncTenant, syncTenantGuides } from './api.js';

function initial(name: string) {
  const letter = name.trim().charAt(0);
  return letter ? letter.toUpperCase() : '?';
}

function TenantRow({
  tenant,
  error,
  syncing,
  busy,
  onSync,
}: {
  tenant: GuideSyncTenant;
  error?: string;
  syncing: boolean;
  busy: boolean;
  onSync: () => void;
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="tenant-card-avatar shrink-0" aria-hidden>
        {initial(tenant.name)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium">{tenant.name}</p>
          {tenant.guideSyncPending ? (
            <StatusBadge status="pending" label="Needs sync" />
          ) : (
            <StatusBadge status="active" label="Up to date" />
          )}
        </div>
        <p className="truncate text-xs text-[var(--admin-muted)]">
          <span className="admin-mono">{tenant.slug}</span>
        </p>
        {error ? <p className="mt-1 text-xs text-red-700">{error}</p> : null}
      </div>
      <Button
        size="sm"
        variant={tenant.guideSyncPending ? 'primary' : 'secondary'}
        isPending={syncing}
        isDisabled={!tenant.guideSyncPending || busy}
        onPress={onSync}
      >
        {syncing ? 'Syncing…' : 'Sync'}
      </Button>
    </li>
  );
}

export function SyncGuidesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const tenants = useQuery({
    queryKey: ['guide-sync-tenants'],
    queryFn: listSyncTenants,
    enabled: open,
  });
  const rows = tenants.data ?? [];
  const pending = rows.filter((tenant) => tenant.guideSyncPending);
  const tenantName = (id: string) => rows.find((tenant) => tenant.id === id)?.name ?? 'tenant';

  const sync = useMutation({
    mutationFn: syncTenantGuides,
    onMutate: (tenantId) =>
      setErrors((current) => {
        const next = { ...current };
        delete next[tenantId];
        return next;
      }),
    onSuccess: async (_result, tenantId) => {
      toastSuccess(`Guides synced to ${tenantName(tenantId)}.`);
      const remaining = pending.filter((tenant) => tenant.id !== tenantId).length;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['guide-sync-tenants'] }),
        queryClient.invalidateQueries({ queryKey: ['guides'] }),
      ]);
      if (remaining === 0) onOpenChange(false);
    },
    onError: (err, tenantId) => {
      const message = getErrorMessage(err);
      setErrors((current) => ({ ...current, [tenantId]: message }));
      toastError(`Sync failed for ${tenantName(tenantId)}: ${message}`);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Sync guides"
      description="Copy published collections to tenants that still need them. Up-to-date tenants stay disabled."
      confirming={sync.isPending}
      hideConfirm
      cancelLabel="Done"
      onConfirm={() => onOpenChange(false)}
      size="lg"
    >
      {tenants.isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size="sm" />
        </div>
      ) : null}
      {tenants.isError ? (
        <ErrorPage compact error={tenants.error} onRetry={() => void tenants.refetch()} />
      ) : null}
      {tenants.data ? (
        rows.length === 0 ? (
          <p className="py-4 text-sm text-[var(--admin-muted)]">No active tenants.</p>
        ) : (
          <>
            <p className="text-xs text-[var(--admin-muted)]">
              {pending.length === 0
                ? `${rows.length} ${rows.length === 1 ? 'tenant' : 'tenants'} · all up to date`
                : `${pending.length} of ${rows.length} ${rows.length === 1 ? 'tenant needs' : 'tenants need'} a sync`}
            </p>
            <ul className="mt-2 flex flex-col divide-y divide-black/10">
              {rows.map((tenant) => (
                <TenantRow
                  key={tenant.id}
                  tenant={tenant}
                  error={errors[tenant.id]}
                  syncing={sync.isPending && sync.variables === tenant.id}
                  busy={sync.isPending}
                  onSync={() => sync.mutate(tenant.id)}
                />
              ))}
            </ul>
          </>
        )
      ) : null}
    </Dialog>
  );
}
