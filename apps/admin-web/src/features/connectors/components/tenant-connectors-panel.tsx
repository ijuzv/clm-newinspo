import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import {
  ArrowPathIcon,
  KeyIcon,
} from '@heroicons/react/24/outline';
import { IconButton } from '../../../components/ui/index.js';
import { getErrorMessage, refreshQueries } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';
import { StatusBadge } from '../../tenant-management/components/ui.js';
import {
  listTenantConnectors,
  setTenantTypeActive,
  syncTenantType,
  type AdminConnectorType,
  type AdminTenantConnector,
} from '../api.js';
import { formatCategoryLabel, iconForCode } from '../lib/catalog-display.js';
import {
  CREDENTIAL_FIELDS,
  DEFAULT_CREDENTIALS,
  ConnectorCredentialsDialog,
  requiredCredentialsFilled,
} from './connector-credentials-dialog.js';

type Props = {
  tenantId: string;
  tenantName: string;
};

function ActiveToggle({
  checked,
  disabled,
  onChange,
  'aria-label': ariaLabel,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  'aria-label': string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`feature-toggle !h-[1.05rem] !w-8 [&.is-on_.feature-toggle-thumb]:!translate-x-[0.9rem]${checked ? ' is-on' : ''}${disabled ? ' is-disabled' : ''}`}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
    >
      <span
        className="feature-toggle-thumb !top-[0.12rem] !left-[0.12rem] !h-[0.8rem] !w-[0.8rem]"
        aria-hidden
      />
    </button>
  );
}

function initialDraft(
  code: string,
  fields: Array<{ key: string }>,
  config: Record<string, unknown> | null | undefined,
): Record<string, string> {
  const defaults = DEFAULT_CREDENTIALS[code] ?? {};
  return Object.fromEntries(
    fields.map((f) => [
      f.key,
      String(config?.[f.key] ?? defaults[f.key] ?? ''),
    ]),
  );
}

export function TenantConnectorsPanel({ tenantId, tenantName }: Props) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['tenant-connectors', tenantId],
    queryFn: () => listTenantConnectors(tenantId),
  });

  const byType = useMemo(() => {
    const map = new Map<string, AdminTenantConnector>();
    for (const row of query.data?.connectors ?? []) {
      map.set(row.connectorTypeId, row);
    }
    return map;
  }, [query.data?.connectors]);

  const types = query.data?.types ?? [];

  if (query.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="sm" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <p className="text-sm text-red-600">
        {getErrorMessage(query.error, 'Failed to load connectors.')}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--ui-fg-muted)]">
        Toggle Active for {tenantName}, then click Sync to apply changes to the
        tenant database. Platform-credential types open a credentials dialog when
        you turn Active on.
      </p>

      {types.length === 0 ? (
        <p className="text-sm text-[var(--ui-fg-muted)]">
          No integrated connectors available.
        </p>
      ) : (
        <div className="tenant-card-list">
          {types.map((type) => (
            <TenantConnectorCard
              key={type.id}
              tenantId={tenantId}
              type={type}
              connector={byType.get(type.id) ?? null}
              onChanged={() =>
                void refreshQueries(qc, ['tenant-connectors', tenantId])
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TenantConnectorCard({
  tenantId,
  type,
  connector,
  onChanged,
}: {
  tenantId: string;
  type: AdminConnectorType;
  connector: AdminTenantConnector | null;
  onChanged: () => void;
}) {
  const fields = type.hasDefaultConfig ? CREDENTIAL_FIELDS[type.code] ?? [] : [];
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    initialDraft(type.code, fields, connector?.config),
  );
  const [credsOpen, setCredsOpen] = useState(false);
  const [pendingActivate, setPendingActivate] = useState(false);
  const [draftDirty, setDraftDirty] = useState(false);

  const requiredFilled =
    !type.hasDefaultConfig || requiredCredentialsFilled(fields, draft);

  const toggle = useMutation({
    mutationFn: (args: {
      isActive: boolean;
      mode: 'activate' | 'deactivate' | 'save';
    }) =>
      setTenantTypeActive(tenantId, type.id, {
        isActive: args.isActive,
        config:
          type.hasDefaultConfig && args.mode !== 'deactivate'
            ? draft
            : undefined,
      }),
    onSuccess: (_row, args) => {
      toastSuccess(
        args.mode === 'save'
          ? 'Credentials updated — click Sync to apply'
          : args.mode === 'activate'
            ? 'Marked active — click Sync to apply'
            : 'Marked inactive — click Sync to apply',
      );
      setDraftDirty(false);
      setCredsOpen(false);
      setPendingActivate(false);
      onChanged();
    },
    onError: (err) => toastError(getErrorMessage(err)),
  });

  const sync = useMutation({
    mutationFn: () =>
      syncTenantType(tenantId, type.id, {
        config: type.hasDefaultConfig ? draft : undefined,
      }),
    onSuccess: () => {
      toastSuccess('Synced to tenant');
      setDraftDirty(false);
      setCredsOpen(false);
      onChanged();
    },
    onError: (err) => toastError(getErrorMessage(err)),
  });

  const isActive = !!connector?.isActive;
  const needsSync = !!connector && (!connector.isSynced || draftDirty);
  const canSync =
    !!connector &&
    (!isActive || !type.hasDefaultConfig || requiredFilled);

  const syncLabel = !connector
    ? 'Not set'
    : connector.isSynced && !draftDirty
      ? 'Synced'
      : 'Pending';

  const openCredentials = (forActivate: boolean) => {
    setPendingActivate(forActivate);
    setCredsOpen(true);
  };

  const onCredsConfirm = () => {
    if (!requiredFilled) {
      toastError('Fill required credential fields.');
      return;
    }
    setDraftDirty(true);
    if (pendingActivate) {
      toggle.mutate({ isActive: true, mode: 'activate' });
      return;
    }
    if (connector) {
      toggle.mutate({ isActive, mode: 'save' });
      return;
    }
    setCredsOpen(false);
    toastSuccess('Credentials ready — turn Active on, then Sync');
  };

  const Icon = iconForCode(type.code);
  const categoryLabel = formatCategoryLabel(type.category);

  return (
    <article
      className="tenant-card !cursor-default flex h-full flex-col gap-3"
      aria-label={type.label}
    >
      <div className="tenant-card-top items-start">
        <div className="tenant-card-identity min-w-0 flex-1">
          <span className="tenant-card-avatar !h-9 !w-9" aria-hidden>
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex min-w-0 items-center gap-2">
              <span className="tenant-card-title min-w-0 truncate">
                {type.label}
              </span>
              <span className="shrink-0">
                <StatusBadge
                  status={isActive ? 'active' : 'draft'}
                  label={isActive ? 'Active' : 'Inactive'}
                />
              </span>
            </div>
            <p className="tenant-card-domain !mt-0 !whitespace-normal">
              {type.description ?? type.code}
            </p>
          </div>
        </div>

        <div className="tenant-card-actions flex h-8 shrink-0 items-center gap-1">
          <IconButton
            label="Sync"
            title="Sync"
            className="!h-8 !w-8 !text-[var(--admin-fg)] hover:!text-[var(--admin-accent)]"
            disabled={!needsSync || !canSync || sync.isPending}
            onClick={() => {
              if (!needsSync) return;
              if (!canSync) {
                openCredentials(false);
                toastError('Fill required credential fields before sync.');
                return;
              }
              sync.mutate();
            }}
          >
            <ArrowPathIcon
              className={`h-5 w-5 stroke-[2.25]${sync.isPending ? ' animate-spin' : ''}`}
              aria-hidden
            />
          </IconButton>
          <ActiveToggle
            checked={isActive}
            disabled={toggle.isPending}
            aria-label={`Toggle ${type.label} active`}
            onChange={(next) => {
              if (next && type.hasDefaultConfig) {
                openCredentials(true);
                return;
              }
              toggle.mutate({
                isActive: next,
                mode: next ? 'activate' : 'deactivate',
              });
            }}
          />
        </div>
      </div>

      <div className="tenant-card-stats mt-auto">
        <div className="tenant-card-stat">
          <span className="tenant-card-stat-label">Category</span>
          <span className="tenant-card-stat-value">{categoryLabel}</span>
        </div>
        <div className="tenant-card-stat">
          <span className="tenant-card-stat-label">Sync</span>
          <span className="tenant-card-stat-value">{syncLabel}</span>
        </div>
        <div className="tenant-card-stat">
          <span className="tenant-card-stat-label">Credentials</span>
          <div className="flex items-center gap-1">
            <span className="tenant-card-stat-value">
              {type.hasDefaultConfig ? 'Platform' : 'Tenant'}
            </span>
            {type.hasDefaultConfig ? (
              <IconButton
                label="Credentials"
                title="Credentials"
                className="!h-8 !w-8 !text-[var(--admin-fg)] hover:!text-[var(--admin-accent)]"
                onClick={() => openCredentials(false)}
              >
                <KeyIcon className="h-5 w-5 stroke-[2.25]" aria-hidden />
              </IconButton>
            ) : (
              <span className="inline-flex h-8 w-8" aria-hidden />
            )}
          </div>
        </div>
      </div>

      {type.hasDefaultConfig ? (
        <ConnectorCredentialsDialog
          open={credsOpen}
          onOpenChange={(open) => {
            setCredsOpen(open);
            if (!open) setPendingActivate(false);
          }}
          title={`Configure ${type.label}`}
          fields={fields}
          draft={draft}
          onChange={(key, value) => {
            setDraft((prev) => ({ ...prev, [key]: value }));
            setDraftDirty(true);
          }}
          confirmLabel={pendingActivate ? 'Activate' : 'Save'}
          confirming={toggle.isPending}
          confirmDisabled={!requiredFilled}
          onConfirm={onCredsConfirm}
        />
      ) : null}
    </article>
  );
}
