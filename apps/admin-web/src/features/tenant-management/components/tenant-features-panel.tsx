import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  fetchFeatureCatalog,
  fetchTenantById,
  saveTenantEntitlements,
  syncTenantFeaturesToClient,
  type CatalogFeature,
} from '../api/tenants-api.js';
import { EntitlementsPicker } from './entitlements-picker.js';
import { Button, Dialog } from '../../../components/ui/index.js';
import { getErrorMessage, refreshQueries } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import {
  buildEntitlementSyncDiff,
  splitModuleAndAddonCodes,
} from '../lib/entitlement-sync-diff.js';

type Props = {
  tenantId: string;
  tenantName: string;
  /** Used to invalidate slug-keyed tenant queries after save/sync. */
  slug?: string;
};

const SYNCABLE = new Set(['provisioned', 'active']);

function codesFromSelection(
  catalog: CatalogFeature[],
  featureIds: Set<string>,
  moduleIds: Set<string>,
) {
  const featureCodes = catalog
    .filter((f) => featureIds.has(f.id))
    .map((f) => f.code);
  const selectedMods = catalog
    .flatMap((f) => f.modules)
    .filter((m) => moduleIds.has(m.id));
  const isAddon = (code: string) =>
    selectedMods.find((m) => m.code === code)?.isAddon === true ||
    code.startsWith('add_on_');
  const { moduleCodes, addonCodes } = splitModuleAndAddonCodes(
    selectedMods.map((m) => m.code),
    isAddon,
  );
  return { featureCodes, moduleCodes, addonCodes };
}

function groupCodesByFeature(
  catalog: CatalogFeature[],
  featureCodes: string[],
  moduleCodes: string[],
  addonCodes: string[],
): Array<{ code: string; name: string; modules: Array<{ code: string; name: string }> }> {
  const featureByCode = new Map(catalog.map((f) => [f.code, f]));
  const moduleOwner = new Map<string, { featureCode: string; name: string }>();
  for (const f of catalog) {
    for (const m of f.modules) {
      moduleOwner.set(m.code, { featureCode: f.code, name: m.name });
    }
  }

  const groups = new Map<
    string,
    { code: string; name: string; modules: Array<{ code: string; name: string }> }
  >();

  const ensureFeature = (code: string) => {
    let group = groups.get(code);
    if (!group) {
      const feature = featureByCode.get(code);
      group = {
        code,
        name: feature?.name ?? code,
        modules: [],
      };
      groups.set(code, group);
    }
    return group;
  };

  for (const code of featureCodes) ensureFeature(code);

  for (const code of [...moduleCodes, ...addonCodes]) {
    const owner = moduleOwner.get(code);
    const featureCode = owner?.featureCode ?? code;
    const group = ensureFeature(featureCode);
    group.modules.push({ code, name: owner?.name ?? code });
  }

  // Catalog order first, then any leftovers.
  const ordered: Array<{
    code: string;
    name: string;
    modules: Array<{ code: string; name: string }>;
  }> = [];
  const seen = new Set<string>();
  for (const f of catalog) {
    const group = groups.get(f.code);
    if (!group) continue;
    ordered.push(group);
    seen.add(f.code);
  }
  for (const [code, group] of groups) {
    if (!seen.has(code)) ordered.push(group);
  }
  return ordered;
}

function DiffSection({
  title,
  featureCodes,
  moduleCodes,
  addonCodes,
  catalog,
  emptyLabel,
  tone,
}: {
  title: string;
  featureCodes: string[];
  moduleCodes: string[];
  addonCodes: string[];
  catalog: CatalogFeature[];
  emptyLabel: string;
  tone: 'existing' | 'new' | 'removed';
}) {
  const groups = groupCodesByFeature(
    catalog,
    featureCodes,
    moduleCodes,
    addonCodes,
  );

  const titleClass =
    tone === 'existing'
      ? 'text-sm font-semibold text-emerald-700 dark:text-emerald-400'
      : tone === 'new'
        ? 'text-sm font-semibold text-sky-700 dark:text-sky-400'
        : 'text-sm font-semibold text-rose-700 dark:text-rose-400';

  return (
    <div className="space-y-2">
      <p className={titleClass}>{title}</p>
      {groups.length ? (
        <ul className="space-y-2 text-sm">
          {groups.map((feature) => (
            <li key={feature.code}>
              <div className="font-medium text-[var(--ui-fg)]">{feature.name}</div>
              {feature.modules.length ? (
                <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-[var(--ui-fg-muted)]">
                  {feature.modules.map((mod) => (
                    <li key={mod.code}>{mod.name}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--ui-fg-muted)]">{emptyLabel}</p>
      )}
    </div>
  );
}

export function TenantFeaturesPanel({ tenantId, slug }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [saveOpen, setSaveOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);

  const tenantQuery = useQuery({
    queryKey: ['tenant', tenantId],
    queryFn: () => fetchTenantById(tenantId),
  });

  const catalogQuery = useQuery({
    queryKey: ['feature-catalog'],
    queryFn: fetchFeatureCatalog,
  });

  const [featureIds, setFeatureIds] = useState<string[] | null>(null);
  const [moduleIds, setModuleIds] = useState<string[] | null>(null);

  const catalog = catalogQuery.data ?? [];
  const tenant = tenantQuery.data;

  const selectedFeatureIds = useMemo(() => {
    if (featureIds) return new Set(featureIds);
    return new Set(tenant?.features?.map((f) => f.id) ?? []);
  }, [featureIds, tenant]);

  const selectedModuleIds = useMemo(() => {
    if (moduleIds) return new Set(moduleIds);
    return new Set(tenant?.modules?.map((m) => m.id) ?? []);
  }, [moduleIds, tenant]);

  const hasEntitlementChanges = useMemo(() => {
    if (!tenant) return false;
    const savedFeatures = new Set(tenant.features?.map((f) => f.id) ?? []);
    const savedModules = new Set(tenant.modules?.map((m) => m.id) ?? []);
    if (selectedFeatureIds.size !== savedFeatures.size) return true;
    if (selectedModuleIds.size !== savedModules.size) return true;
    for (const id of selectedFeatureIds) {
      if (!savedFeatures.has(id)) return true;
    }
    for (const id of selectedModuleIds) {
      if (!savedModules.has(id)) return true;
    }
    return false;
  }, [tenant, selectedFeatureIds, selectedModuleIds]);

  const pendingSync = Boolean(tenant?.entitlementsPendingSync);
  const canShowSync = Boolean(
    tenant &&
      SYNCABLE.has(tenant.status) &&
      pendingSync &&
      !hasEntitlementChanges,
  );

  /** Diff of unsaved picker selection vs currently saved admin entitlements. */
  const saveDiff = useMemo(() => {
    if (!tenant) return null;
    const isAddon = (code: string) =>
      catalog
        .flatMap((f) => f.modules)
        .find((m) => m.code === code)?.isAddon === true ||
      code.startsWith('add_on_') ||
      tenant.modules?.find((m) => m.code === code)?.isAddon === true;
    const previous = {
      featureCodes: tenant.features?.map((f) => f.code) ?? [],
      ...splitModuleAndAddonCodes(
        tenant.modules?.map((m) => m.code) ?? [],
        isAddon,
      ),
    };
    const desired = codesFromSelection(
      catalog,
      selectedFeatureIds,
      selectedModuleIds,
    );
    return buildEntitlementSyncDiff(desired, previous);
  }, [tenant, catalog, selectedFeatureIds, selectedModuleIds]);

  const syncDiff = useMemo(() => {
    if (!tenant) return null;
    const isAddon = (code: string) =>
      tenant.modules?.find((m) => m.code === code)?.isAddon === true ||
      code.startsWith('add_on_');
    const savedDesired = {
      featureCodes: tenant.features?.map((f) => f.code) ?? [],
      ...splitModuleAndAddonCodes(
        tenant.modules?.map((m) => m.code) ?? [],
        isAddon,
      ),
    };
    return buildEntitlementSyncDiff(
      {
        featureCodes: savedDesired.featureCodes,
        moduleCodes: savedDesired.moduleCodes,
        addonCodes: savedDesired.addonCodes,
      },
      tenant.lastSyncedEntitlements,
    );
  }, [tenant]);

  const invalidateTenant = async () => {
    const keys: unknown[][] = [['tenant', tenantId], ['tenants']];
    if (slug) keys.push(['tenant', slug]);
    await refreshQueries(queryClient, ...keys);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const { featureCodes, moduleCodes, addonCodes } = codesFromSelection(
        catalog,
        selectedFeatureIds,
        selectedModuleIds,
      );
      return saveTenantEntitlements(tenantId, {
        featureCodes,
        moduleCodes: [...moduleCodes, ...addonCodes],
      });
    },
    onSuccess: async (res) => {
      setSaveOpen(false);
      await invalidateTenant();
      toastSuccess(res.message || t('tenantManagement:features.saveSuccess'));
      setFeatureIds(null);
      setModuleIds(null);
    },
    onError: (err) => toastError(getErrorMessage(err, 'Save failed')),
  });

  const syncMutation = useMutation({
    mutationFn: () => syncTenantFeaturesToClient(tenantId),
    onSuccess: async (res) => {
      await invalidateTenant();
      setSyncOpen(false);
      if (res.sync === 'failed') {
        toastError(res.message || t('tenantManagement:features.syncFailed'));
      } else {
        toastSuccess(
          res.message || t('tenantManagement:features.syncSuccess'),
        );
      }
    },
    onError: (err) =>
      toastError(
        getErrorMessage(err, t('tenantManagement:features.syncFailed')),
      ),
  });

  if (tenantQuery.isLoading || catalogQuery.isLoading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner size="sm" />
      </div>
    );
  }

  const emptyLabel = t('tenantManagement:features.diffNone');

  return (
    <div className="space-y-3">
      <div className="feature-toolbar">
        <p className="admin-subtitle !mt-0 max-w-2xl">
          {t('tenantManagement:features.description')}
        </p>
        <PermissionGate codes={[PERMISSIONS.APPROVE_REGISTRATION]}>
          <div className="flex flex-wrap items-center gap-2">
            {canShowSync ? (
              <Button
                size="sm"
                variant="secondary"
                className="w-full sm:w-auto"
                isDisabled={saveMutation.isPending || syncMutation.isPending}
                onPress={() => setSyncOpen(true)}
              >
                {t('tenantManagement:features.syncToClient')}
              </Button>
            ) : null}
            {hasEntitlementChanges ? (
              <Button
                size="sm"
                className="w-full sm:w-auto"
                isDisabled={saveMutation.isPending || syncMutation.isPending}
                onPress={() => setSaveOpen(true)}
              >
                {t('tenantManagement:features.saveChanges')}
              </Button>
            ) : null}
          </div>
        </PermissionGate>
      </div>

      <EntitlementsPicker
        catalog={catalog}
        selectedFeatureIds={selectedFeatureIds}
        selectedModuleIds={selectedModuleIds}
        disabled={saveMutation.isPending || syncMutation.isPending}
        onChange={({ featureIds: f, moduleIds: m }) => {
          setFeatureIds(f);
          setModuleIds(m);
        }}
      />

      <Dialog
        open={saveOpen}
        onOpenChange={setSaveOpen}
        title={t('tenantManagement:features.saveConfirmTitle')}
        description={t('tenantManagement:features.saveConfirmHint')}
        confirmLabel={t('tenantManagement:features.saveChanges')}
        cancelLabel={t('tenantManagement:cancel')}
        confirming={saveMutation.isPending}
        onConfirm={() => saveMutation.mutate()}
        size="lg"
      >
        {saveDiff ? (
          <div className="space-y-4">
            <DiffSection
              title={t('tenantManagement:features.diffExisting')}
              featureCodes={saveDiff.features.existing}
              moduleCodes={saveDiff.modules.existing}
              addonCodes={saveDiff.addons.existing}
              catalog={catalog}
              emptyLabel={emptyLabel}
              tone="existing"
            />
            <DiffSection
              title={t('tenantManagement:features.diffNewlyEnabled')}
              featureCodes={saveDiff.features.newlyEnabled}
              moduleCodes={saveDiff.modules.newlyEnabled}
              addonCodes={saveDiff.addons.newlyEnabled}
              catalog={catalog}
              emptyLabel={emptyLabel}
              tone="new"
            />
            <DiffSection
              title={t('tenantManagement:features.diffRemoved')}
              featureCodes={saveDiff.features.removed}
              moduleCodes={saveDiff.modules.removed}
              addonCodes={saveDiff.addons.removed}
              catalog={catalog}
              emptyLabel={emptyLabel}
              tone="removed"
            />
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={syncOpen}
        onOpenChange={setSyncOpen}
        title={t('tenantManagement:features.syncConfirmTitle')}
        description={t('tenantManagement:features.syncConfirmHint')}
        confirmLabel={t('tenantManagement:features.syncToClient')}
        cancelLabel={t('tenantManagement:cancel')}
        confirming={syncMutation.isPending}
        onConfirm={() => syncMutation.mutate()}
        size="lg"
      >
        {syncDiff ? (
          <div className="space-y-4">
            <DiffSection
              title={t('tenantManagement:features.diffExisting')}
              featureCodes={syncDiff.features.existing}
              moduleCodes={syncDiff.modules.existing}
              addonCodes={syncDiff.addons.existing}
              catalog={catalog}
              emptyLabel={emptyLabel}
              tone="existing"
            />
            <DiffSection
              title={t('tenantManagement:features.diffNewlyEnabled')}
              featureCodes={syncDiff.features.newlyEnabled}
              moduleCodes={syncDiff.modules.newlyEnabled}
              addonCodes={syncDiff.addons.newlyEnabled}
              catalog={catalog}
              emptyLabel={emptyLabel}
              tone="new"
            />
            <DiffSection
              title={t('tenantManagement:features.diffRemoved')}
              featureCodes={syncDiff.features.removed}
              moduleCodes={syncDiff.modules.removed}
              addonCodes={syncDiff.addons.removed}
              catalog={catalog}
              emptyLabel={emptyLabel}
              tone="removed"
            />
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
