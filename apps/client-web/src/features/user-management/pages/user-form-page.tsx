import { UsersIcon } from '@heroicons/react/24/outline';
import { useNavigate, useParams } from '@tanstack/react-router';
import { Surface } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import { useInvalidateUm } from '../api/queries.js';
import { UserForm } from '../components/users/user-form.js';

export function UserFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const invalidate = useInvalidateUm();
  const params = useParams({ strict: false });
  const userId =
    typeof params.userId === 'string' && params.userId !== 'new'
      ? params.userId
      : undefined;
  const isEdit = Boolean(userId);

  return (
    <FeatureScrollPage
      width="default"
      formSurface
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={
            isEdit
              ? t('userManagement:form.editUser')
              : t('userManagement:form.createUser')
          }
          description={t('userManagement:description')}
          icon={UsersIcon}
          backTo="/user-management"
          backLabel={t('userManagement:actions.back')}
        />
      }
    >
      <Surface className="min-w-0 max-w-full overflow-visible rounded-xl border border-brand-border bg-clm-surface p-3 sm:p-6">
        <UserForm
          userId={userId}
          onSaved={() => {
            invalidate();
            if (userId) {
              void navigate({
                to: '/user-management/users/$userId',
                params: { userId },
              });
            }
          }}
          onCreated={() => {
            invalidate();
            void navigate({
              to: '/user-management',
              search: { tab: 'users' },
            });
          }}
        />
      </Surface>
    </FeatureScrollPage>
  );
}
