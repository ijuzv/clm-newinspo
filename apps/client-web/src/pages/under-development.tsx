import { WrenchScrewdriverIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Page, PageBody, PageHeader } from '../components/layout/page.js';
import { Surface } from '@heroui/react';

export function UnderDevelopmentPage() {
  const { t } = useTranslation();

  return (
    <Page width="narrow">
      <PageHeader
        title={t('common:underDevelopmentTitle', {
          defaultValue: 'Feature Under Development',
        })}
        description={t('common:underDevelopmentDesc', {
          defaultValue:
            'This module is currently being designed and developed.',
        })}
      />
      <PageBody>
        <Surface className="clm-card-pad flex flex-col items-center justify-center py-16 text-center rounded-xl gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-hover text-brand-muted">
            <WrenchScrewdriverIcon className="h-6 w-6" aria-hidden />
          </div>
          <div className="max-w-md flex flex-col gap-1">
            <h2 className="text-lg font-semibold text-foreground">
              {t('common:comingSoon', { defaultValue: 'Coming Soon' })}
            </h2>
            <p className="text-sm text-brand-muted">
              {t('common:underDevelopmentDetail', {
                defaultValue:
                  'We are working hard to bring this feature to life. Check back later for updates!',
              })}
            </p>
          </div>
        </Surface>
      </PageBody>
    </Page>
  );
}
