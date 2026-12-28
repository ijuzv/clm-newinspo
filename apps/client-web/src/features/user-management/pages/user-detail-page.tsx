import { UsersIcon } from '@heroicons/react/24/outline';
import { Link, useParams } from '@tanstack/react-router';
import { Surface } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { Button } from '../../form-builder/ui/button.js';
import {
  FeatureScrollPage,
  FeatureScrollPageSimple,
  PageLoadingPanel,
} from '../../rfp-management/components/procurement-ui.js';
import { useUserDetail } from '../api/queries.js';
import { StatusBadge } from '../components/shared/entity-ui.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import { umChipClass } from '../components/shared/um-styles.js';

export function UserDetailPage() {
  const { t } = useTranslation();
  const params = useParams({ strict: false });
  const userId = typeof params.userId === 'string' ? params.userId : '';
  const { data, isLoading, isError } = useUserDetail(userId);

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

  return (
    <FeatureScrollPage
      width="default"
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={data.name}
          description={data.email}
          icon={UsersIcon}
          backTo="/user-management"
          backLabel={t('userManagement:actions.back')}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={data.status} />
              <Button variant="outline" size="sm" asChild>
                <Link
                  to="/user-management/users/$userId/edit"
                  params={{ userId }}
                >
                  {t('userManagement:actions.edit')}
                </Link>
              </Button>
            </div>
          }
        />
      }
    >
      <Surface className="border-brand-border space-y-6 rounded-2xl border bg-clm-surface p-6">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-brand-muted text-xs font-medium uppercase tracking-wide">
              {t('userManagement:fields.employeeId')}
            </dt>
            <dd className="text-sm">{data.employeeId || '—'}</dd>
          </div>
          <div>
            <dt className="text-brand-muted text-xs font-medium uppercase tracking-wide">
              {t('userManagement:fields.phone')}
            </dt>
            <dd className="text-sm">{data.phone || '—'}</dd>
          </div>
          <div>
            <dt className="text-brand-muted text-xs font-medium uppercase tracking-wide">
              {t('userManagement:fields.createdAt')}
            </dt>
            <dd className="text-sm">
              {formatAppDate(data.createdAt)}
            </dd>
          </div>
        </dl>

        <div>
          <h2 className="mb-3 font-medium">
            {t('userManagement:fields.assignments')}
          </h2>
          {data.assignments.length === 0 ? (
            <p className="text-brand-muted text-sm">—</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {data.assignments.flatMap((a) =>
                a.roles.map((r) => (
                  <li key={`${a.departmentId}-${r.id}`} className={umChipClass}>
                    {a.departmentName} · {r.name}
                  </li>
                )),
              )}
            </ul>
          )}
        </div>
      </Surface>
    </FeatureScrollPage>
  );
}
