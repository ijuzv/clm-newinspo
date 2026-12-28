import { InboxIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Surface } from '@heroui/react';
import { Page, PageBody, PageHeader } from '../components/layout/page.js';

export function NothingToShowPage() {
  const { t } = useTranslation();

  return (
    <Page width="narrow">
      <PageHeader
        title={t('common:nothingToShowTitle', {
          defaultValue: 'Nothing to show',
        })}
        description={t('common:nothingToShowDesc', {
          defaultValue:
            'You do not have any modules assigned yet. Contact your administrator if you need access.',
        })}
      />
      <PageBody>
        <Surface className="clm-card-pad flex flex-col items-center justify-center py-16 text-center rounded-xl gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-hover text-brand-muted">
            <InboxIcon className="h-6 w-6" aria-hidden />
          </div>
          <div className="max-w-md flex flex-col gap-1">
            <h2 className="text-lg font-semibold text-foreground">
              {t('common:nothingToShow', {
                defaultValue: 'Nothing to show',
              })}
            </h2>
            <p className="text-sm text-brand-muted">
              {t('common:nothingToShowDetail', {
                defaultValue:
                  'No navigations or permissions are available for your account.',
              })}
            </p>
          </div>
        </Surface>
      </PageBody>
    </Page>
  );
}
