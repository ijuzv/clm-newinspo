import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { connectorsApi } from '../api/connectors-api.js';
import { useSearch } from '@tanstack/react-router';
import { Button, Input } from '@heroui/react';
import {
  MagnifyingGlassIcon,
  PuzzlePieceIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { PageHeader } from '../../../components/layout/page.js';
import { ConfiguredConnectorCard } from '../../../components/connectors/configured-connector-card.js';
import { ConnectorFormModal } from '../../../components/connectors/connector-form-modal.js';
import {
  CategoryFilterChips,
  ConnectorsCardGrid,
  ConnectorsEmptyState,
  ConnectorsSection,
} from '../../../components/connectors/connectors-layout.js';
import { MarketplaceOfferCard } from '../../../components/connectors/marketplace-offer-card.js';
import { useConnectorsMarketplace } from '../../../components/connectors/lib/use-connectors-marketplace.js';
import { cn } from '../../form-builder/lib/utils.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import {
  useConnectorCatalog,
  useConnectorMutations,
  useConnectorsQuery,
} from '../api/use-connectors-queries.js';
import { toastSuccess } from '../../user-management/components/shared/toast-feedback.js';
import { umInputClass } from '../../user-management/components/shared/um-styles.js';
import type {
  ConnectorListItem,
  ConnectorType,
  CreateConnectorBody,
  UpdateConnectorBody,
} from '../api/types.js';

export function ConnectorsPage() {
  const { t } = useTranslation();
  const search = useSearch({ strict: false }) as { category?: string };

  const catalog = useConnectorCatalog();
  const listQuery = useConnectorsQuery({ active: true });
  const mutations = useConnectorMutations();

  const connectors = listQuery.data?.data ?? [];
  const marketplace = useConnectorsMarketplace(
    search.category ?? '',
    connectors,
    catalog.categories,
    catalog.types,
  );

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ConnectorListItem | null>(null);
  const [createType, setCreateType] = useState<ConnectorType | undefined>();
  const [pendingDelete, setPendingDelete] = useState<ConnectorListItem | null>(
    null,
  );
  const [migrationJobId, setMigrationJobId] = useState<string | null>(null);

  const migrationQuery = useQuery({
    queryKey: ['connectors', 'esign-migration', migrationJobId],
    queryFn: () => connectorsApi.getMigration(migrationJobId!),
    enabled: !!migrationJobId,
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      if (status === 'done' || status === 'failed') return false;
      return 2000;
    },
  });

  const createTypeMeta = marketplace.createTypeMeta(createType);

  const openConfigure = (type: ConnectorType) => {
    setEditing(null);
    setCreateType(type);
    setFormOpen(true);
  };

  const openManage = (connector: ConnectorListItem) => {
    setEditing(connector);
    setCreateType(undefined);
    setFormOpen(true);
  };

  const handleCreate = (body: CreateConnectorBody) => {
    void mutations.create.mutateAsync(body).then((res) => {
      toastSuccess(t('connectors:created'));
      if (res.migrationJobId) setMigrationJobId(res.migrationJobId);
    });
  };

  const handleUpdate = (id: string, body: UpdateConnectorBody) => {
    void mutations.update.mutateAsync({ id, body }).then((res) => {
      toastSuccess(t('connectors:updated'));
      if (res.migrationJobId) setMigrationJobId(res.migrationJobId);
    });
  };

  const handleDelete = () => {
    if (!pendingDelete) return;
    void mutations.remove.mutateAsync(pendingDelete.id).then(() => {
      toastSuccess(t('connectors:deleted'));
      setPendingDelete(null);
    });
  };

  return (
    <FeatureScrollPage
      bodyClassName="flex min-h-0 flex-col !gap-0 !overflow-hidden !p-0"
      header={
        <PageHeader
          title={t('connectors:marketplace.title')}
          description={t('connectors:marketplace.subtitle')}
          icon={PuzzlePieceIcon}
        />
      }
    >
      {migrationJobId && migrationQuery.data ? (
        <div className="border-brand-border bg-clm-surface shrink-0 border-b px-4 py-2 text-sm">
          {t('connectors:form.migrateProgress', {
            migrated: migrationQuery.data.migrated,
            total: migrationQuery.data.total,
            status: migrationQuery.data.status,
          })}
          {migrationQuery.data.failedIds.length > 0 ? (
            <span className="text-danger ms-2">
              {t('connectors:form.migrateFailed', {
                ids: migrationQuery.data.failedIds.join(', '),
              })}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="border-brand-border bg-clm-surface shrink-0 border-b pb-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between xl:gap-4">
          <CategoryFilterChips
            categories={marketplace.categories}
            value={marketplace.categoryFilter}
            onChange={marketplace.setCategoryFilter}
          />
          <div className="relative w-full min-w-0 xl:max-w-sm xl:flex-none">
            <MagnifyingGlassIcon
              className="text-brand-ink/45 pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2"
              aria-hidden
            />
            <Input
              type="search"
              value={marketplace.query}
              onChange={(e) => marketplace.setQuery(e.target.value)}
              placeholder={t('connectors:marketplace.searchPlaceholder')}
              className={cn(umInputClass, 'clm-search-input w-full ps-9 text-base sm:text-sm')}
            />
          </div>
        </div>
      </div>

      <div className="clm-scroll-hidden min-h-0 flex-1 space-y-8 overflow-y-auto py-6 px-4">
        <ConnectorsSection
          title={t('connectors:marketplace.configuredTitle')}
          subtitle={t('connectors:marketplace.configuredSubtitle')}
          count={marketplace.configuredFiltered.length}
        >
          {marketplace.configuredFiltered.length === 0 ? (
            <ConnectorsEmptyState
              message={t('connectors:marketplace.noConfigured')}
            />
          ) : (
            <ConnectorsCardGrid>
              {marketplace.configuredFiltered.map((connector) => (
                <ConfiguredConnectorCard
                  key={connector.id}
                  connector={connector}
                  categoryLabel={
                    marketplace.categoryLabelByCode.get(connector.category) ??
                    connector.category
                  }
                  typeLabel={marketplace.typeLabel(connector)}
                  onManage={openManage}
                  onDelete={setPendingDelete}
                />
              ))}
            </ConnectorsCardGrid>
          )}
        </ConnectorsSection>

        <ConnectorsSection
          title={t('connectors:marketplace.availableTitle')}
          subtitle={t('connectors:marketplace.availableSubtitle')}
          count={marketplace.availableFiltered.length}
        >
          {marketplace.availableFiltered.length === 0 ? (
            <ConnectorsEmptyState
              message={t('connectors:marketplace.noAvailable')}
              action={
                marketplace.query ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="cursor-pointer"
                    onPress={() => marketplace.setQuery('')}
                  >
                    {t('connectors:marketplace.clearSearch')}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ConnectorsCardGrid>
              {marketplace.availableFiltered.map((offer) => (
                <MarketplaceOfferCard
                  key={offer.code}
                  offer={offer}
                  categoryLabel={
                    marketplace.categoryLabelByCode.get(offer.category) ??
                    offer.category
                  }
                  configuredCount={
                    marketplace.configuredByType.get(offer.code) ?? 0
                  }
                  onConfigure={openConfigure}
                />
              ))}
            </ConnectorsCardGrid>
          )}
        </ConnectorsSection>
      </div>

      <ConnectorFormModal
        connector={editing}
        categories={marketplace.categories.map((c) => ({
          code: c.code,
          label: c.label,
        }))}
        defaultCategory={marketplace.defaultCategory(createTypeMeta)}
        defaultConnectorType={createType}
        typeLabel={createTypeMeta?.label}
        categoryLabel={
          createTypeMeta
            ? (marketplace.categoryLabelByCode.get(createTypeMeta.category) ??
              createTypeMeta.category)
            : undefined
        }
        configuredCountForType={
          createType ? (marketplace.configuredByType.get(createType) ?? 0) : 0
        }
        open={formOpen}
        onOpenChange={setFormOpen}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
        onSaved={() => undefined}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title={t('connectors:deleteTitle')}
        description={t('connectors:deleteDescription', {
          name: pendingDelete?.name ?? '',
        })}
        confirmLabel={t('connectors:deleteConfirm')}
        cancelLabel={t('connectors:cancel')}
        variant="destructive"
        onConfirm={handleDelete}
      />
    </FeatureScrollPage>
  );
}
