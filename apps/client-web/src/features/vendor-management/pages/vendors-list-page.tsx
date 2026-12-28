import { useMemo, useState } from 'react';
import {
  BuildingOffice2Icon,
  DocumentArrowUpIcon,
  PencilSquareIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { Button } from '../../form-builder/ui/button.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import { useVendorsList } from '../api/queries.js';
import { isNdaApproved, type VendorListItem } from '../api/types.js';
import { UploadNdaModal } from '../components/upload-nda-modal.js';
import {
  EmptyState,
  EntityCollection,
  EntitySearch,
  EntityToolbar,
  formatSortValue,
  ListPageFrame,
  ListPagination,
  ListViewSwitcher,
  parseSortValue,
  sortParams,
  UM_PAGE_SIZE,
  UM_PAGE_SIZE_OPTIONS,
  useClampListPage,
  useListPage,
  useListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import {
  PrimarySecondaryCell,
  RowActions,
  type RowTableColumn,
} from '../../user-management/components/shared/row-table.js';
import {
  umRowIconClass,
  umRowLinkClass,
} from '../../user-management/components/shared/um-styles.js';
import {
  PermissionGate,
  VENDOR_ACTION_PERMISSIONS,
  usePermission,
} from '../../../lib/permissions/index.js';
import { VendorCard } from '../components/vendor-card.js';
import { NdaVerifiedBadge } from '../components/nda-verified-badge.js';

export function VendorsListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canView = usePermission(VENDOR_ACTION_PERMISSIONS.view);
  const { page, setPage, resetPage, clampPage } = useListPage();
  const [pageSize, setPageSize] = useState(UM_PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [sortValue, setSortValue] = useState('newest');
  const [viewMode, setViewMode] = useListViewMode();
  const [ndaOpen, setNdaOpen] = useState(false);

  const { sortBy, sortOrder } = parseSortValue(sortValue);

  const params = useMemo(
    () => ({
      page,
      pageSize,
      search,
      ...sortParams(sortValue),
    }),
    [page, pageSize, search, sortValue],
  );

  const { data, isLoading, isError } = useVendorsList(params);
  useClampListPage(data?.totalPages, clampPage);

  const columns = useMemo<RowTableColumn<VendorListItem>[]>(
    () => [
      {
        id: 'name',
        header: t('vendors:fields.organisationName'),
        sortKey: 'organisationName',
        width: 'minmax(0, 1.4fr)',
        render: (v) => (
          <div className="flex min-w-0 items-center gap-1.5">
            <p
              className="text-foreground min-w-0 flex-1 truncate text-sm font-medium"
              title={v.organisationName}
            >
              {v.organisationName}
            </p>
            {isNdaApproved(v.verified) ? <NdaVerifiedBadge /> : null}
          </div>
        ),
      },
      {
        id: 'contact',
        header: t('vendors:fields.contactPersonName'),
        width: 'minmax(0, 1fr)',
        render: (v) => (
          <PrimarySecondaryCell primary={v.contactPersonName ?? '—'} />
        ),
      },
      {
        id: 'email',
        header: t('vendors:fields.email'),
        width: 'minmax(0, 1.3fr)',
        render: (v) => <PrimarySecondaryCell primary={v.email ?? '—'} />,
      },
      {
        id: 'phone',
        header: t('vendors:fields.phone'),
        width: 'minmax(0, 0.9fr)',
        render: (v) => <PrimarySecondaryCell primary={v.phone ?? '—'} />,
      },
    ],
    [t],
  );

  return (
    <FeatureScrollPage
      bodyClassName="flex min-h-0 flex-1 flex-col !overflow-hidden"
      header={
        <PageHeader
          title={t('vendors:title')}
          description={t('vendors:description')}
          icon={BuildingOffice2Icon}
          actions={
            data?.ownVendorOnly ? null : (
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
                <PermissionGate permission={VENDOR_ACTION_PERMISSIONS.add}>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full sm:w-auto"
                    onClick={() => setNdaOpen(true)}
                  >
                    <DocumentArrowUpIcon className="me-1.5 h-4 w-4" />
                    {t('vendors:actions.uploadNda')}
                  </Button>
                </PermissionGate>
                <PermissionGate permission={VENDOR_ACTION_PERMISSIONS.add}>
                  <Button asChild size="sm" className="w-full sm:w-auto">
                    <Link to="/vendor-management/new">
                      <PlusIcon className="me-1.5 h-4 w-4" />
                      {t('vendors:actions.addVendor')}
                    </Link>
                  </Button>
                </PermissionGate>
              </div>
            )
          }
        />
      }
    >
      <UploadNdaModal
        open={ndaOpen}
        onOpenChange={setNdaOpen}
        mode="tenant-upload"
      />
      <ListPageFrame
        toolbar={
          <EntityToolbar
            leading={
              <EntitySearch
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  resetPage();
                }}
                className="w-full"
              />
            }
            sortValue={sortValue}
            onSortChange={(v) => {
              setSortValue(v);
              resetPage();
            }}
            trailing={
              <ListViewSwitcher value={viewMode} onChange={setViewMode} />
            }
          />
        }
        footer={
          data && data.items.length > 0 ? (
            <ListPagination
              page={data.page}
              totalPages={data.totalPages}
              total={data.total}
              pageSize={pageSize}
              onPage={setPage}
              pageSizeOptions={UM_PAGE_SIZE_OPTIONS}
              onPageSizeChange={(n) => {
                setPageSize(n);
                resetPage();
              }}
            />
          ) : null
        }
      >
        {isLoading && (
          <p className="text-brand-muted text-sm">{t('common:loading')}</p>
        )}
        {isError && (
          <p className="text-danger text-sm">{t('vendors:errors.loadFailed')}</p>
        )}
        {data && data.items.length === 0 && (
          <EmptyState message={t('vendors:empty.vendors')} />
        )}
        {data && data.items.length > 0 ? (
          viewMode === 'cards' ? (
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-3">
              {data.items.map((vendor) => (
                <VendorCard
                  key={vendor.id}
                  vendor={vendor}
                />
              ))}
            </div>
          ) : (
            <EntityCollection
              mode={viewMode}
              items={data.items}
              rowKey={(v) => v.id}
              columns={columns}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSortColumn={(nextSortBy, nextSortOrder) => {
                setSortValue(formatSortValue(nextSortBy, nextSortOrder));
                resetPage();
              }}
              getCard={(v) => ({
                title: v.organisationName,
                subtitle: v.email ?? v.contactPersonName ?? undefined,
                status: v.status,
                titleBadge: isNdaApproved(v.verified) ? (
                  <NdaVerifiedBadge />
                ) : null,
                meta: [v.contactPersonName, v.phone].filter(Boolean) as string[],
              })}
              onOpen={
                canView
                  ? (v) => {
                    void navigate({
                      to: '/vendor-management/$vendorId',
                      params: { vendorId: v.id },
                    });
                  }
                  : undefined
              }
              actions={(v) => (
                <RowActions>
                  <PermissionGate permission={VENDOR_ACTION_PERMISSIONS.edit}>
                    <Link
                      to="/vendor-management/$vendorId/edit"
                      params={{ vendorId: v.id }}
                      title={t('vendors:actions.edit')}
                      aria-label={t('vendors:actions.edit')}
                      className={umRowLinkClass}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <PencilSquareIcon className={umRowIconClass} />
                    </Link>
                  </PermissionGate>
                </RowActions>
              )}
              actionsWidth="3rem"
            />
          )
        ) : null}
      </ListPageFrame>
    </FeatureScrollPage>
  );
}
