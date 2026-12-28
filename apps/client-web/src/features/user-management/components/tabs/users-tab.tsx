import { useEffect, useMemo, useState } from 'react';
import { ArrowUpTrayIcon, PencilSquareIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  useDepartmentsList,
  useRolesList,
  useUsersList,
} from '../../api/queries.js';
import type { UserListItem } from '../../api/types.js';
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
  UmSelect,
  useClampListPage,
  useListPage,
  useListViewMode,
} from '../shared/entity-ui.js';
import {
  PrimarySecondaryCell,
  RowActions,
  type RowTableColumn,
} from '../shared/row-table.js';
import {
  umChipClass,
  umRowIconClass,
  umRowLinkClass,
} from '../shared/um-styles.js';
import {
  PermissionGate,
  UM_ACTION_PERMISSIONS,
  usePermissions,
} from '../../../../lib/permissions/index.js';
import {
  SeatLimitModal,
  type SeatLimitVariant,
} from '../users/seat-limit-modal.js';
import { refreshUserSeats } from '../../lib/seat-limit.js';

function ChipList({
  items,
  expanded,
  onExpand,
  moreLabel,
}: {
  items: string[];
  expanded: boolean;
  onExpand: () => void;
  moreLabel: string;
}) {
  if (items.length === 0) {
    return <span className="text-brand-ink/45">—</span>;
  }
  const visible = expanded ? items : items.slice(0, 1);
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-1">
      {visible.map((item) => (
        <span key={item} className={umChipClass} title={item}>
          <span className="truncate">{item}</span>
        </span>
      ))}
      {!expanded && items.length > 1 ? (
        <button
          type="button"
          className="text-brand-muted hover:text-foreground cursor-pointer text-xs font-medium"
          onClick={(e) => {
            e.stopPropagation();
            onExpand();
          }}
        >
          {moreLabel}
        </button>
      ) : null}
    </div>
  );
}

export function UsersTab({ search }: { search: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { page, setPage, resetPage, clampPage } = useListPage();
  const [pageSize, setPageSize] = useState(UM_PAGE_SIZE);
  const [sortValue, setSortValue] = useState('newest');
  const [statusFilter, setStatusFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [expandedDepartments, setExpandedDepartments] = useState<Set<string>>(
    new Set(),
  );
  const [expandedRoles, setExpandedRoles] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useListViewMode();
  const [seatModal, setSeatModal] = useState<SeatLimitVariant | null>(null);
  const [seatCheckPending, setSeatCheckPending] = useState(false);

  const openIfSeatsAllow = async (
    variant: 'add' | 'import',
    path: '/user-management/users/new' | '/user-management/users/import',
  ) => {
    setSeatCheckPending(true);
    try {
      const seats = await refreshUserSeats();
      if (!seats.canAdd) {
        setSeatModal(variant);
        return;
      }
      void navigate({ to: path });
    } finally {
      setSeatCheckPending(false);
    }
  };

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
      departmentId: departmentFilter || undefined,
      roleId: roleFilter || undefined,
      ...sortParams(sortValue),
    }),
    [
      page,
      pageSize,
      search,
      sortValue,
      statusFilter,
      departmentFilter,
      roleFilter,
    ],
  );

  const { data, isLoading, isError } = useUsersList(params);
  useClampListPage(data?.totalPages, clampPage);
  const departments = useDepartmentsList({
    pageSize: 100,
    status: 'active',
    sortBy: 'order',
    sortOrder: 'asc',
  });
  const roles = useRolesList({ pageSize: 100, status: 'active' });

  const columns = useMemo<RowTableColumn<UserListItem>[]>(
    () => [
      {
        id: 'name',
        header: t('userManagement:fields.name'),
        sortKey: 'name',
        width: 'minmax(10rem, 1.3fr)',
        render: (u) => <PrimarySecondaryCell primary={u.name} />,
      },
      {
        id: 'email',
        header: t('userManagement:fields.email'),
        width: 'minmax(12rem, 1.4fr)',
        render: (u) => <PrimarySecondaryCell primary={u.email} />,
      },
      {
        id: 'status',
        header: t('userManagement:fields.status'),
        sortKey: 'status',
        width: '6.5rem',
        align: 'start',
        render: (u) => <StatusBadge status={u.status} />,
      },
      {
        id: 'departments',
        header: t('userManagement:fields.department'),
        width: 'minmax(8rem, 1.15fr)',
        render: (u) => (
          <ChipList
            items={u.departmentNames}
            expanded={expandedDepartments.has(u.id)}
            onExpand={() =>
              setExpandedDepartments((prev) => new Set(prev).add(u.id))
            }
            moreLabel={t('userManagement:moreCount', {
              count: Math.max(0, u.departmentNames.length - 1),
            })}
          />
        ),
      },
      {
        id: 'roles',
        header: t('userManagement:fields.roles'),
        width: 'minmax(8rem, 1.15fr)',
        render: (u) => {
          const labels = u.assignmentGroups.map(
            (g) => `${g.departmentName}: ${g.roleNames.join(', ')}`,
          );
          return (
            <ChipList
              items={labels}
              expanded={expandedRoles.has(u.id)}
              onExpand={() =>
                setExpandedRoles((prev) => new Set(prev).add(u.id))
              }
              moreLabel={t('userManagement:moreCount', {
                count: Math.max(0, labels.length - 1),
              })}
            />
          );
        },
      },
    ],
    [expandedDepartments, expandedRoles, t],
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
          extraFilters={
            <>
              <UmSelect
                filter
                value={departmentFilter}
                onChange={(v) => {
                  setDepartmentFilter(v);
                  resetPage();
                }}
                placeholder={t('userManagement:filters.allDepartments')}
                options={[
                  {
                    id: '',
                    label: t('userManagement:filters.allDepartments'),
                  },
                  ...(departments.data?.items
                    .map((d) => ({
                      id: d.id,
                      label: d.name,
                    }))
                    .sort((a, b) =>
                      a.label.localeCompare(b.label, undefined, {
                        sensitivity: 'base',
                      }),
                    ) ?? []),
                ]}
              />
              <UmSelect
                filter
                value={roleFilter}
                onChange={(v) => {
                  setRoleFilter(v);
                  resetPage();
                }}
                placeholder={t('userManagement:filters.allRoles')}
                options={[
                  { id: '', label: t('userManagement:filters.allRoles') },
                  ...(roles.data?.items
                    .map((r) => ({
                      id: r.id,
                      label: r.name,
                    }))
                    .sort((a, b) =>
                      a.label.localeCompare(b.label, undefined, {
                        sensitivity: 'base',
                      }),
                    ) ?? []),
                ]}
              />
            </>
          }
          primaryAction={
            <PermissionGate permission={UM_ACTION_PERMISSIONS.usersAdd}>
              <div className="flex h-9 w-full flex-nowrap items-center justify-end gap-2">
                <Button
                  variant="secondary"
                  className="h-9 w-full shrink-0 cursor-pointer whitespace-nowrap rounded-lg !px-3 border md:w-auto"
                  isPending={seatCheckPending}
                  onPress={() =>
                    void openIfSeatsAllow(
                      'import',
                      '/user-management/users/import',
                    )
                  }
                >
                  <ArrowUpTrayIcon className="size-4" />
                  {t('userManagement:actions.importUsers')}
                </Button>
                <Button
                  variant="primary"
                  className="h-9 w-full shrink-0 cursor-pointer whitespace-nowrap rounded-lg md:w-auto"
                  isPending={seatCheckPending}
                  onPress={() =>
                    void openIfSeatsAllow('add', '/user-management/users/new')
                  }
                >
                  {t('userManagement:actions.addUser')}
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
        <EmptyState message={t('userManagement:empty.users')} />
      )}
      {data && data.items.length > 0 ? (
        <EntityCollection
          mode={viewMode}
          items={data.items}
          rowKey={(u) => u.id}
          columns={columns}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortColumn={(nextSortBy, nextSortOrder) => {
            setSortValue(formatSortValue(nextSortBy, nextSortOrder));
            resetPage();
          }}
          getCard={(u) => ({
            title: u.name,
            subtitle: u.email,
            status: u.status,
            meta: u.assignmentGroups.map(
              (g) => `${g.departmentName}: ${g.roleNames.join(', ')}`,
            ),
            audit: {
              createdAt: u.createdAt,
              updatedAt: u.updatedAt,
              createdByName: u.createdByName,
              // updatedByName: u.updatedByName,
            },
          })}
          onOpen={
            can(UM_ACTION_PERMISSIONS.usersView)
              ? (u) => {
                void navigate({
                  to: '/user-management/users/$userId',
                  params: { userId: u.id },
                });
              }
              : undefined
          }
          actions={(u) => (
            <RowActions>
              <PermissionGate permission={UM_ACTION_PERMISSIONS.usersEdit}>
                <Link
                  to="/user-management/users/$userId/edit"
                  params={{ userId: u.id }}
                  title={t('userManagement:actions.edit')}
                  aria-label={t('userManagement:actions.edit')}
                  className={umRowLinkClass}
                  onClick={(e) => e.stopPropagation()}
                >
                  <PencilSquareIcon className={umRowIconClass} />
                </Link>
              </PermissionGate>
            </RowActions>
          )}
          actionsWidth="5.5rem"
          minWidth="58rem"
        />
      ) : null}
    </ListPageFrame>
    <SeatLimitModal
      open={seatModal != null}
      variant={seatModal ?? 'add'}
      onClose={() => setSeatModal(null)}
    />
    </>
  );
}
