import { useMemo, useState } from 'react';
import { ShieldCheckIcon } from '@heroicons/react/24/outline';
import { Surface } from '@heroui/react';
import { useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { Button } from '../../form-builder/ui/button.js';
import {
  FeatureScrollPage,
  FeatureScrollPageSimple,
  PageLoadingPanel,
} from '../../rfp-management/components/procurement-ui.js';
import { useInvalidateUm, useRoleDetail } from '../api/queries.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import { RoleFormDialog } from '../components/roles/role-form-dialog.js';
import { RolePermissionsPanel } from '../components/roles/role-permissions-panel.js';
import { StatusBadge } from '../components/shared/entity-ui.js';
import {
  PermissionGate,
  UM_ACTION_PERMISSIONS,
} from '../../../lib/permissions/index.js';

export function RoleDetailPage() {
  const { t } = useTranslation();
  const params = useParams({ strict: false });
  const roleId = typeof params.roleId === 'string' ? params.roleId : '';
  const { data, isLoading, isError } = useRoleDetail(roleId || null);
  const invalidate = useInvalidateUm();
  const [editOpen, setEditOpen] = useState(false);

  const assignedByModule = useMemo(() => {
    if (!data?.allPermissions) return [];
    const selected = new Set(data.permissionIds);
    const map = new Map<string, { name: string; key: string }[]>();
    for (const p of data.allPermissions) {
      if (!selected.has(p.id)) continue;
      const list = map.get(p.moduleName) ?? [];
      list.push({ name: p.name, key: p.key });
      map.set(p.moduleName, list);
    }
    return [...map.entries()];
  }, [data]);

  if (isLoading) {
    return (
      <FeatureScrollPageSimple>
        <PageLoadingPanel message={t('common:loading')} />
      </FeatureScrollPageSimple>
    );
  }
  if (isError || !data) {
    return (
      <FeatureScrollPageSimple>
        <p className="text-danger text-sm">
          {t('userManagement:errors.loadFailed')}
        </p>
      </FeatureScrollPageSimple>
    );
  }

  const title = data.isSystem ? t('userManagement:tenantAdmin') : data.name;

  return (
    <>
      <FeatureScrollPage
        width="default"
        bodyClassName="flex flex-col gap-4"
        header={
          <PageHeader
            title={title}
            description={data.description ?? undefined}
            icon={ShieldCheckIcon}
            backTo="/user-management"
            backSearch={{ tab: 'roles' }}
            backLabel={t('userManagement:actions.back')}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={data.status} />
                {!data.isSystem ? (
                  <PermissionGate permission={UM_ACTION_PERMISSIONS.rolesEdit}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditOpen(true)}
                    >
                      {t('userManagement:actions.edit')}
                    </Button>
                  </PermissionGate>
                ) : null}
              </div>
            }
          />
        }
      >
        <Surface className="border-brand-border space-y-6 rounded-2xl border bg-clm-surface p-6">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-brand-muted text-xs font-medium uppercase tracking-wide">
                {t('userManagement:fields.code')}
              </dt>
              <dd className="font-mono text-sm">{data.code || '—'}</dd>
            </div>
            <div>
              <dt className="text-brand-muted text-xs font-medium uppercase tracking-wide">
                {t('userManagement:fields.createdAt')}
              </dt>
              <dd className="text-sm">
                {formatAppDate(data.createdAt)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-brand-muted text-xs font-medium uppercase tracking-wide">
                {t('userManagement:fields.description')}
              </dt>
              <dd className="text-sm">{data.description?.trim() || '—'}</dd>
            </div>
          </dl>

          <RolePermissionsPanel
            modules={assignedByModule}
            totalCount={data.permissionIds.length}
            resetKey={roleId}
          />
        </Surface>
      </FeatureScrollPage>

      {editOpen ? (
        <RoleFormDialog
          open
          roleId={roleId}
          onClose={() => setEditOpen(false)}
          onSaved={invalidate}
        />
      ) : null}
    </>
  );
}
