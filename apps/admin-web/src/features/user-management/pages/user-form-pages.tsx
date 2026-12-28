import { useEffect, useState } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  createUser,
  fetchRoles,
  fetchUser,
  updateUser,
} from '../api/um-api.js';
import {
  BackLink,
  Button,
  Card,
  ErrorPage,
  Input,
  MultiSelect,
} from '../../../components/ui/index.js';
import {
  Page,
  PageHeader,
  StatusBadge,
} from '../../tenant-management/components/ui.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import { refreshQueries } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';

export function UserCreatePage() {
  return <UserForm mode="create" />;
}

export function UserEditPage() {
  const { userId } = useParams({ strict: false }) as { userId: string };
  return <UserForm mode="edit" userId={userId} />;
}

export function UserDetailPage() {
  const { t } = useTranslation();
  const { userId } = useParams({ strict: false }) as { userId: string };
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ['admin-um-user', userId],
    queryFn: () => fetchUser(userId),
  });

  if (query.isLoading) {
    return (
      <Page>
        <div className="flex justify-center py-20">
          <Spinner size="sm" />
        </div>
      </Page>
    );
  }

  if (query.isError || !query.data) {
    return (
      <Page narrow>
        <ErrorPage
          error={query.error}
          status={query.data ? undefined : 404}
          title={query.data ? undefined : 'User not found'}
          backTo="/user-management"
          backLabel={t('userManagement:actions.back')}
          onRetry={() => void query.refetch()}
        />
      </Page>
    );
  }

  const user = query.data;

  return (
    <Page narrow>
      <PageHeader
        back={
          <BackLink
            to="/user-management"
            label={t('userManagement:actions.back')}
          />
        }
        title={`${user.firstName} ${user.lastName}`}
        description={user.email}
        actions={
          <div className="admin-cta-row">
            <StatusBadge
              status={user.isActive ? 'active' : 'inactive'}
              label={user.isActive ? 'active' : 'inactive'}
            />
            <PermissionGate code="edit_user_page">
              <Button
                size="sm"
                variant="secondary"
                onPress={() =>
                  void navigate({
                    to: '/users/$userId/edit',
                    params: { userId },
                  })
                }
              >
                {t('common:edit')}
              </Button>
            </PermissionGate>
          </div>
        }
      />

      <div className="ui-detail-body">
        <Card title="Profile">
          <dl className="grid gap-3 text-sm">
            <div>
              <dt className="text-[var(--admin-muted)]">
                {t('userManagement:fields.email')}
              </dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt className="text-[var(--admin-muted)]">
                {t('userManagement:fields.phone')}
              </dt>
              <dd>{user.phone ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-[var(--admin-muted)]">
                {t('userManagement:fields.roles')}
              </dt>
              <dd>{user.roles.map((r) => r.name).join(', ') || '—'}</dd>
            </div>
          </dl>
        </Card>
      </div>
    </Page>
  );
}

function UserForm({
  mode,
  userId,
}: {
  mode: 'create' | 'edit';
  userId?: string;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const rolesQuery = useQuery({
    queryKey: ['admin-um-roles'],
    queryFn: fetchRoles,
  });
  const userQuery = useQuery({
    queryKey: ['admin-um-user', userId],
    queryFn: () => fetchUser(userId!),
    enabled: mode === 'edit' && Boolean(userId),
  });

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [roleIds, setRoleIds] = useState<string[]>([]);

  const [createdPassword, setCreatedPassword] = useState<string | null>(null);

  useEffect(() => {
    if (!userQuery.data) return;
    setFirstName(userQuery.data.firstName);
    setLastName(userQuery.data.lastName);
    setEmail(userQuery.data.email);
    setPhone(userQuery.data.phone ?? '');
    setRoleIds(userQuery.data.roles.map((r) => r.roleId));
  }, [userQuery.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (mode === 'create') {
        return createUser({
          firstName,
          lastName,
          email,
          phone: phone || null,
          roleIds,
        });
      }
      return updateUser(userId!, {
        firstName,
        lastName,
        phone: phone || null,
        roleIds,
      });
    },
    onSuccess: async (result) => {
      await refreshQueries(
        queryClient,
        ['admin-um-users'],
        ['admin-um-user', userId],
      );
      toastSuccess(
        mode === 'create'
          ? t('userManagement:toasts.userCreated')
          : t('userManagement:toasts.userUpdated'),
      );
      const temp =
        mode === 'create' &&
        result &&
        typeof result === 'object' &&
        'temporaryPassword' in result
          ? String(
              (result as { temporaryPassword?: string }).temporaryPassword ??
                '',
            )
          : '';
      if (temp) {
        setCreatedPassword(temp);
        return;
      }
      void navigate({ to: '/user-management', search: { tab: 'users' } });
    },
    onError: (err: Error) => toastError(err.message),
  });

  if (createdPassword) {
    return (
      <Page narrow>
        <PageHeader
          title={t('userManagement:createUserTitle')}
          description={t('userManagement:defaultPasswordHint')}
        />
        <Card title="User created">
          <p className="text-sm text-[var(--admin-muted)]">
            Share this temporary password with the user. They can sign in with
            their email and:
          </p>
          <p className="mt-3 font-mono text-lg font-semibold tracking-wide">
            {createdPassword}
          </p>
          <div className="ui-form-actions mt-4">
            <Button
              onPress={() =>
                void navigate({
                  to: '/user-management',
                  search: { tab: 'users' },
                })
              }
            >
              {t('userManagement:actions.back')}
            </Button>
          </div>
        </Card>
      </Page>
    );
  }

  if (mode === 'edit' && userQuery.isLoading) {
    return (
      <Page>
        <div className="flex justify-center py-20">
          <Spinner size="sm" />
        </div>
      </Page>
    );
  }

  if (mode === 'edit' && (userQuery.isError || !userQuery.data)) {
    return (
      <Page narrow>
        <ErrorPage
          error={userQuery.error}
          backTo="/user-management"
          backLabel={t('userManagement:actions.back')}
          onRetry={() => void userQuery.refetch()}
        />
      </Page>
    );
  }

  return (
    <Page narrow>
      <PageHeader
        back={
          <BackLink
            to="/user-management"
            label={t('userManagement:actions.back')}
          />
        }
        title={
          mode === 'create'
            ? t('userManagement:createUserTitle')
            : t('userManagement:editUserTitle')
        }
        description={
          mode === 'create'
            ? t('userManagement:defaultPasswordHint')
            : undefined
        }
      />

      <form
        className="ui-detail-body"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <Card>
          <div className="grid gap-4">
            <Input
              label={t('userManagement:fields.firstName')}
              required
              value={firstName}
              onChange={setFirstName}
            />
            <Input
              label={t('userManagement:fields.lastName')}
              required
              value={lastName}
              onChange={setLastName}
            />
            <Input
              label={t('userManagement:fields.email')}
              type="email"
              required
              disabled={mode === 'edit'}
              value={email}
              onChange={setEmail}
            />
            <Input
              label={t('userManagement:fields.phone')}
              value={phone}
              onChange={setPhone}
            />
            <MultiSelect
              label={t('userManagement:fields.roles')}
              placeholder="Select roles…"
              value={roleIds}
              onChange={setRoleIds}
              options={(rolesQuery.data ?? []).map((role) => ({
                id: role.id,
                label: role.name,
              }))}
            />
          </div>
        </Card>

        <div className="ui-form-actions">
          <Button
            variant="ghost"
            onPress={() =>
              void navigate({
                to: '/user-management',
                search: { tab: 'users' },
              })
            }
          >
            {t('common:cancel')}
          </Button>
          <div className="ui-form-actions-primary">
            <Button
              type="submit"
              isDisabled={mutation.isPending || roleIds.length === 0}
              isPending={mutation.isPending}
            >
              {mode === 'create'
                ? t('userManagement:actions.create')
                : t('userManagement:actions.save')}
            </Button>
          </div>
        </div>
      </form>
    </Page>
  );
}
