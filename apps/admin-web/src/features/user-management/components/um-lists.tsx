import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  fetchFeatures,
  fetchModules,
  fetchPermissions,
  fetchRoles,
  fetchUsers,
  updateUser,
  type AdminUser,
} from '../api/um-api.js';
import {
  Dialog,
  ErrorPage,
  IconButton,
  IconEdit,
  IconPower,
  Input,
  ListCollection,
  Select,
  ViewSwitcher,
} from '../../../components/ui/index.js';
import {
  EmptyPanel,
  StatusBadge,
} from '../../tenant-management/components/ui.js';
import { useListViewMode } from '../../tenant-management/components/list-view-mode.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import { refreshQueries } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';

function Toolbar({
  search,
  onSearchChange,
  onApplySearch,
  searchLabel,
  filters,
  view,
  onViewChange,
}: {
  search?: string;
  onSearchChange?: (v: string) => void;
  onApplySearch?: () => void;
  searchLabel?: string;
  filters?: ReactNode;
  view: ReturnType<typeof useListViewMode>[0];
  onViewChange: ReturnType<typeof useListViewMode>[1];
}) {
  return (
    <div className="ui-toolbar">
      <div className="ui-toolbar-start">
        {search !== undefined && onSearchChange && onApplySearch ? (
          <Input
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={search}
            onChange={onSearchChange}
            searchAction={{ label: 'Search', onPress: onApplySearch }}
          />
        ) : null}
      </div>
      <div className="ui-toolbar-end">
        {filters}
        <ViewSwitcher value={view} onChange={onViewChange} />
      </div>
    </div>
  );
}

export function UsersPanel({
  search,
  appliedSearch,
  onSearchChange,
  onApplySearch,
}: {
  search: string;
  appliedSearch: string;
  onSearchChange: (v: string) => void;
  onApplySearch: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const searchParams = useSearch({ strict: false });
  const queryClient = useQueryClient();
  const [view, setView] = useListViewMode('table');
  const [pendingUser, setPendingUser] = useState<AdminUser | null>(null);
  const statusFilter =
    searchParams.status === 'active' || searchParams.status === 'inactive'
      ? searchParams.status
      : 'all';
  const query = useQuery({
    queryKey: ['admin-um-users', appliedSearch],
    queryFn: () => fetchUsers(appliedSearch || undefined),
  });
  const deactivate = useMutation({
    mutationFn: (user: AdminUser) =>
      updateUser(user.id, {
        status: user.isActive ? 'inactive' : 'active',
      }),
    onSuccess: async (_data, user) => {
      await refreshQueries(queryClient, ['admin-um-users']);
      toastSuccess(
        user.isActive
          ? t('userManagement:toasts.userDeactivated')
          : t('userManagement:toasts.userActivated'),
      );
    },
    onError: (err: Error) => toastError(err.message),
  });

  const setStatusFilter = (status: string) => {
    void navigate({
      to: '/user-management',
      search: {
        tab: 'users',
        status: status === 'all' ? undefined : status,
      },
      replace: true,
    });
  };

  const users = useMemo(() => {
    const list = query.data ?? [];
    if (statusFilter === 'active') return list.filter((u) => u.isActive);
    if (statusFilter === 'inactive') return list.filter((u) => !u.isActive);
    return list;
  }, [query.data, statusFilter]);

  function openUser(id: string) {
    void navigate({ to: '/users/$userId', params: { userId: id } });
  }

  function userActions(user: AdminUser) {
    return (
      <div className="ui-table-actions">
        <PermissionGate code="edit_user_page">
          <IconButton
            label={t('common:edit')}
            onClick={() =>
              void navigate({
                to: '/users/$userId/edit',
                params: { userId: user.id },
              })
            }
          >
            <IconEdit />
          </IconButton>
        </PermissionGate>
        <PermissionGate code="delete_user_page">
          <IconButton
            label={
              user.isActive
                ? t('userManagement:actions.deactivate')
                : t('userManagement:actions.activate')
            }
            tone={user.isActive ? 'danger' : 'success'}
            disabled={deactivate.isPending}
            onClick={() => setPendingUser(user)}
          >
            <IconPower />
          </IconButton>
        </PermissionGate>
      </div>
    );
  }

  return (
    <div className="ui-detail-body">
      <Toolbar
        search={search}
        onSearchChange={onSearchChange}
        onApplySearch={onApplySearch}
        searchLabel={t('userManagement:searchUsers')}
        view={view}
        onViewChange={setView}
        filters={
          <Select
            filter
            aria-label={t('userManagement:fields.status')}
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { id: 'all', label: 'All statuses' },
              { id: 'active', label: 'Active' },
              { id: 'inactive', label: 'Inactive' },
            ]}
          />
        }
      />

      {query.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : query.isError ? (
        <ErrorPage
          compact
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : users.length === 0 ? (
        <EmptyPanel title="No users found." />
      ) : (
        <ListCollection
          mode={view}
          items={users}
          empty="No users found."
          getId={(u) => u.id}
          onOpen={openUser}
          stopClickKeys={['actions']}
          columns={[
            { key: 'name', label: t('userManagement:fields.name') },
            { key: 'email', label: t('userManagement:fields.email') },
            { key: 'roles', label: t('userManagement:fields.roles') },
            { key: 'status', label: t('userManagement:fields.status') },
            { key: 'actions', label: '', align: 'end' },
          ]}
          card={(user) => ({
            title: `${user.firstName} ${user.lastName}`,
            description: user.email,
            badge: (
              <StatusBadge
                status={user.isActive ? 'active' : 'inactive'}
                label={user.isActive ? 'active' : 'inactive'}
              />
            ),
            meta: (
              <span>
                {user.roles.map((r) => r.name).join(', ') || '—'}
              </span>
            ),
            actions: userActions(user),
          })}
          cells={(user) => ({
            name: `${user.firstName} ${user.lastName}`,
            email: user.email,
            roles: user.roles.map((r) => r.name).join(', ') || '—',
            status: (
              <StatusBadge
                status={user.isActive ? 'active' : 'inactive'}
                label={user.isActive ? 'active' : 'inactive'}
              />
            ),
            actions: userActions(user),
          })}
        />
      )}
      <Dialog
        open={pendingUser != null}
        onOpenChange={(open) => {
          if (!open) setPendingUser(null);
        }}
        title={
          pendingUser?.isActive
            ? t('userManagement:confirm.inactiveTitle')
            : t('userManagement:confirm.activateTitle')
        }
        description={
          pendingUser?.isActive
            ? t('userManagement:confirm.inactiveBody')
            : t('userManagement:confirm.activateBody')
        }
        confirmLabel={
          pendingUser?.isActive
            ? t('userManagement:actions.deactivate')
            : t('userManagement:actions.activate')
        }
        confirmTone={pendingUser?.isActive ? 'danger' : 'success'}
        confirming={deactivate.isPending}
        onConfirm={() => {
          if (!pendingUser) return;
          deactivate.mutate(pendingUser, {
            onSuccess: () => setPendingUser(null),
          });
        }}
      />
    </div>
  );
}

export function RolesPanel() {
  const { t } = useTranslation();
  const [view, setView] = useListViewMode('table');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const rolesQuery = useQuery({
    queryKey: ['admin-um-roles'],
    queryFn: fetchRoles,
  });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rolesQuery.data ?? []).filter((role) =>
      !q
        ? true
        : role.name.toLowerCase().includes(q) ||
          role.code.toLowerCase().includes(q),
    );
  }, [rolesQuery.data, query]);

  return (
    <div className="ui-detail-body">
      <Toolbar
        search={search}
        onSearchChange={setSearch}
        onApplySearch={() => setQuery(search)}
        searchLabel="Search roles…"
        view={view}
        onViewChange={setView}
      />
      {rolesQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : rolesQuery.isError ? (
        <ErrorPage
          compact
          error={rolesQuery.error}
          onRetry={() => void rolesQuery.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyPanel title="No roles" />
      ) : (
        <ListCollection
          mode={view}
          items={rows}
          empty="No roles"
          getId={(r) => r.id}
          columns={[
            { key: 'name', label: 'Role' },
            { key: 'code', label: 'Code' },
            { key: 'description', label: 'Description' },
            { key: 'permissions', label: 'Permissions' },
            { key: 'users', label: 'Users' },
            { key: 'status', label: 'Status' },
          ]}
          card={(role) => ({
            title: role.name,
            description: role.code,
            badge: (
              <StatusBadge
                status={role.isActive ? 'active' : 'inactive'}
                label={role.isActive ? 'active' : 'inactive'}
              />
            ),
            meta: (
              <span>
                {t('userManagement:permissionCount', {
                  count: role._count?.rolePermissions ?? 0,
                })}
              </span>
            ),
          })}
          cells={(role) => ({
            name: role.name,
            code: role.code,
            description: role.description || '—',
            permissions: t('userManagement:permissionCount', {
              count: role._count?.rolePermissions ?? 0,
            }),
            users: t('userManagement:userCount', {
              count: role._count?.userMappings ?? 0,
            }),
            status: (
              <StatusBadge
                status={role.isActive ? 'active' : 'inactive'}
                label={role.isActive ? 'active' : 'inactive'}
              />
            ),
          })}
        />
      )}
    </div>
  );
}

export function FeaturesPanel() {
  const [view, setView] = useListViewMode('table');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const featuresQuery = useQuery({
    queryKey: ['admin-um-features'],
    queryFn: fetchFeatures,
  });
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (featuresQuery.data ?? []).filter((f) =>
      !q
        ? true
        : f.name.toLowerCase().includes(q) || f.code.toLowerCase().includes(q),
    );
  }, [featuresQuery.data, query]);

  return (
    <div className="ui-detail-body">
      <Toolbar
        search={search}
        onSearchChange={setSearch}
        onApplySearch={() => setQuery(search)}
        searchLabel="Search features…"
        view={view}
        onViewChange={setView}
      />
      {featuresQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : featuresQuery.isError ? (
        <ErrorPage
          compact
          error={featuresQuery.error}
          onRetry={() => void featuresQuery.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyPanel title="No features" />
      ) : (
        <ListCollection
          mode={view}
          items={rows}
          empty="No features"
          getId={(f) => f.id}
          columns={[
            { key: 'name', label: 'Feature' },
            { key: 'code', label: 'Code' },
            { key: 'description', label: 'Description' },
            { key: 'modules', label: 'Modules' },
            { key: 'status', label: 'Status' },
          ]}
          card={(f) => ({
            title: f.name,
            description: f.description || f.code,
            badge: (
              <StatusBadge
                status={f.isActive ? 'active' : 'inactive'}
                label={f.isActive ? 'active' : 'inactive'}
              />
            ),
            meta: <span>{f._count?.modules ?? 0} modules</span>,
          })}
          cells={(f) => ({
            name: f.name,
            code: f.code,
            description: f.description || '—',
            modules: String(f._count?.modules ?? 0),
            status: (
              <StatusBadge
                status={f.isActive ? 'active' : 'inactive'}
                label={f.isActive ? 'active' : 'inactive'}
              />
            ),
          })}
        />
      )}
    </div>
  );
}

export function ModulesPanel() {
  const [view, setView] = useListViewMode('table');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const modulesQuery = useQuery({
    queryKey: ['admin-um-modules'],
    queryFn: fetchModules,
  });
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (modulesQuery.data ?? []).filter((m) =>
      !q
        ? true
        : m.name.toLowerCase().includes(q) ||
          m.code.toLowerCase().includes(q) ||
          (m.pageUrl ?? '').toLowerCase().includes(q),
    );
  }, [modulesQuery.data, query]);

  return (
    <div className="ui-detail-body">
      <Toolbar
        search={search}
        onSearchChange={setSearch}
        onApplySearch={() => setQuery(search)}
        searchLabel="Search modules…"
        view={view}
        onViewChange={setView}
      />
      {modulesQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : modulesQuery.isError ? (
        <ErrorPage
          compact
          error={modulesQuery.error}
          onRetry={() => void modulesQuery.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyPanel title="No modules" />
      ) : (
        <ListCollection
          mode={view}
          items={rows}
          empty="No modules"
          getId={(m) => m.id}
          columns={[
            { key: 'name', label: 'Module' },
            { key: 'code', label: 'Code' },
            { key: 'description', label: 'Description' },
            { key: 'feature', label: 'Feature' },
            { key: 'url', label: 'Page URL' },
            { key: 'permissions', label: 'Permissions' },
            { key: 'status', label: 'Status' },
          ]}
          card={(m) => ({
            title: m.name,
            description: m.pageUrl || m.code,
            badge: (
              <StatusBadge
                status={m.isActive ? 'active' : 'inactive'}
                label={m.isActive ? 'active' : 'inactive'}
              />
            ),
            meta: <span>{m.feature?.name ?? '—'}</span>,
          })}
          cells={(m) => ({
            name: m.name,
            code: m.code,
            description: m.description || '—',
            feature: m.feature?.name ?? '—',
            url: m.pageUrl ?? '—',
            permissions: String(m._count?.components ?? 0),
            status: (
              <StatusBadge
                status={m.isActive ? 'active' : 'inactive'}
                label={m.isActive ? 'active' : 'inactive'}
              />
            ),
          })}
        />
      )}
    </div>
  );
}

export function PermissionsPanel() {
  const [view, setView] = useListViewMode('table');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const permissionsQuery = useQuery({
    queryKey: ['admin-um-permissions'],
    queryFn: fetchPermissions,
  });
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (permissionsQuery.data ?? []).filter((p) =>
      !q
        ? true
        : p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          (p.moduleName ?? '').toLowerCase().includes(q) ||
          (p.featureName ?? '').toLowerCase().includes(q),
    );
  }, [permissionsQuery.data, query]);

  return (
    <div className="ui-detail-body">
      <Toolbar
        search={search}
        onSearchChange={setSearch}
        onApplySearch={() => setQuery(search)}
        searchLabel="Search permissions…"
        view={view}
        onViewChange={setView}
      />
      {permissionsQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : permissionsQuery.isError ? (
        <ErrorPage
          compact
          error={permissionsQuery.error}
          onRetry={() => void permissionsQuery.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyPanel title="No permissions" />
      ) : (
        <ListCollection
          mode={view}
          items={rows}
          empty="No permissions"
          getId={(p) => p.id}
          columns={[
            { key: 'feature', label: 'Feature' },
            { key: 'module', label: 'Module' },
            { key: 'name', label: 'Permission' },
            { key: 'code', label: 'Code' },
            { key: 'description', label: 'Description' },
          ]}
          card={(p) => ({
            title: p.name,
            description: p.code,
            meta: (
              <>
                <span>{p.featureName ?? '—'}</span>
                <span>{p.moduleName}</span>
              </>
            ),
          })}
          cells={(p) => ({
            feature: p.featureName ?? '—',
            module: p.moduleName,
            name: p.name,
            code: p.code,
            description: p.description || '—',
          })}
        />
      )}
    </div>
  );
}
