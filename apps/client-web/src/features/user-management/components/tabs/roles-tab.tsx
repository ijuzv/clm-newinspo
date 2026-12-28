import { useEffect, useMemo, useState } from 'react';
import { ArrowUpTrayIcon, PencilSquareIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { useRolesList, useInvalidateUm } from '../../api/queries.js';
import type { RoleListItem } from '../../api/types.js';
import {
  EmptyState,
  EntityCollection,
  EntityToolbar,
  formatSortValue,
  ListPageFrame,
  ListPagination,
  ListViewSwitcher,
  parseSortValue,
  sortParams,
  StatusBadge,
  UM_PAGE_SIZE,
  UM_PAGE_SIZE_OPTIONS,
  useClampListPage,
  useListPage,
  useListViewMode,
} from '../shared/entity-ui.js';
import {
  PermissionGate,
  UM_ACTION_PERMISSIONS,
  usePermissions,
} from '../../../../lib/permissions/index.js';
import {
  PrimarySecondaryCell,
  RowActions,
  CellTextLines,
  type RowTableColumn,
} from '../shared/row-table.js';
import { RoleFormDialog } from '../roles/role-form-dialog.js';
import { umRowIconClass } from '../shared/um-styles.js';

export function RolesTab({ search }: { search: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const invalidate = useInvalidateUm();
  const { page, setPage, resetPage, clampPage } = useListPage();
  const [pageSize, setPageSize] = useState(UM_PAGE_SIZE);
  const [sortValue, setSortValue] = useState('nameAsc');
  const [statusFilter, setStatusFilter] = useState('');
  const [editId, setEditId] = useState<string | 'new' | null>(null);
  const [viewMode, setViewMode] = useListViewMode();

  useEffect(() => {
    resetPage();
  }, [search, resetPage]);

  const { sortBy, sortOrder } = parseSortValue(sortValue);

  const params = useMemo(
    () => ({
      page,
      pageSize,
      search,
      status: statusFilter || undefined,
      ...sortParams(sortValue),
    }),
    [page, pageSize, search, sortValue, statusFilter],
  );
  const { data, isLoading, isError } = useRolesList(params);
  useClampListPage(data?.totalPages, clampPage);

  const openDetail = (roleId: string) => {
    void navigate({
      to: '/user-management/roles/$roleId',
      params: { roleId },
    });
  };

  const columns = useMemo<RowTableColumn<RoleListItem>[]>(
    () => [
      {
        id: 'name',
        header: t('userManagement:fields.name'),
        sortKey: 'name',
        width: 'minmax(9rem, 1.1fr)',
        render: (r) => (
          <PrimarySecondaryCell
            primary={r.isSystem ? t('userManagement:tenantAdmin') : r.name}
          />
        ),
      },
      {
        id: 'description',
        header: t('userManagement:fields.description'),
        width: 'minmax(11rem, 1.8fr)',
        render: (r) => (
          <CellTextLines
            value={r.description}
            className="text-brand-ink/70 text-sm"
          />
        ),
      },
      {
        id: 'permissions',
        header: t('userManagement:fields.permissions'),
        width: '7.5rem',
        render: (r) => (
          <span className="text-brand-ink/70 text-sm">
            {t('userManagement:permissionCount', { count: r.permissionCount })}
          </span>
        ),
      },
      {
        id: 'status',
        header: t('userManagement:fields.status'),
        sortKey: 'status',
        width: '6.5rem',
        align: 'start',
        render: (r) => <StatusBadge status={r.status} />,
      },
    ],
    [t],
  );

  return (
    <>
      <ListPageFrame
        toolbar={
          <EntityToolbar
            sortValue={sortValue}
            onSortChange={(v) => {
              setSortValue(v);
              resetPage();
            }}
            statusFilter={statusFilter}
            onStatusFilterChange={(v) => {
              setStatusFilter(v);
              resetPage();
            }}
            primaryAction={
              <PermissionGate permission={UM_ACTION_PERMISSIONS.rolesAdd}>
                <div className="flex h-9 flex-nowrap items-center justify-end gap-2">
                  <Button
                    variant="secondary"
                    className="h-9 w-full shrink-0 cursor-pointer whitespace-nowrap rounded-lg md:w-auto"
                    onPress={() =>
                      void navigate({ to: '/user-management/roles/import' })
                    }
                  >
                    <ArrowUpTrayIcon className="size-4" />
                    {t('userManagement:actions.importRoles')}
                  </Button>
                  <Button
                    variant="primary"
                    className="h-9 w-full shrink-0 cursor-pointer whitespace-nowrap rounded-lg md:w-auto"
                    onPress={() => setEditId('new')}
                  >
                    {t('userManagement:actions.addRole')}
                  </Button>
                </div>
              </PermissionGate>
            }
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
              pageSize={data.pageSize}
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
          <p className="text-danger text-sm">
            {t('userManagement:errors.loadFailed')}
          </p>
        )}
        {data && data.items.length === 0 && (
          <EmptyState message={t('userManagement:empty.roles')} />
        )}
        {data && data.items.length > 0 ? (
          <EntityCollection
            mode={viewMode}
            items={data.items}
            rowKey={(r) => String(r.id)}
            columns={columns}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSortColumn={(nextSortBy, nextSortOrder) => {
              setSortValue(formatSortValue(nextSortBy, nextSortOrder));
              resetPage();
            }}
            getCard={(r) => ({
              title: r.isSystem ? t('userManagement:tenantAdmin') : r.name,
              subtitle: r.description ?? undefined,
              status: r.status,
              meta: [
                t('userManagement:permissionCount', {
                  count: r.permissionCount,
                }),
              ],
              audit: {
                createdAt: r.createdAt,
                updatedAt: r.updatedAt,
                createdByName: r.createdByName,
                // updatedByName: r.updatedByName,
              },
            })}
            onOpen={
              can(UM_ACTION_PERMISSIONS.rolesView)
                ? (r) => openDetail(r.id)
                : undefined
            }
            actions={(r) =>
              !r.isSystem ? (
                <RowActions>
                  <PermissionGate permission={UM_ACTION_PERMISSIONS.rolesEdit}>
                    <span
                      title={t('userManagement:actions.edit')}
                      className="inline-flex"
                    >
                      <Button
                        size="sm"
                        variant="ghost"
                        isIconOnly
                        className="cursor-pointer rounded-lg"
                        aria-label={t('userManagement:actions.edit')}
                        onPress={() => setEditId(r.id)}
                      >
                        <PencilSquareIcon className={umRowIconClass} />
                      </Button>
                    </span>
                  </PermissionGate>
                </RowActions>
              ) : null
            }
            actionsWidth="4rem"
            minWidth="54rem"
          />
        ) : null}
      </ListPageFrame>
      {editId && (
        <RoleFormDialog
          open
          roleId={editId === 'new' ? undefined : editId}
          onClose={() => setEditId(null)}
          onSaved={invalidate}
        />
      )}
    </>
  );
}
