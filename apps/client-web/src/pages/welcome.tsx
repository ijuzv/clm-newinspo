import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Skeleton } from 'boneyard-js/react';
import { Surface } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { TestClientTable } from '../components/test-client-table.js';
import { fetchTestClient } from '../lib/query.js';
import { TEST_CLIENT_FIXTURE } from '../lib/test-client-fixture.js';
import { Page, PageBody, PageHeader } from '../components/layout/page.js';

export function WelcomePage() {
  const { t } = useTranslation();
  const { session } = useRouteContext({ from: '/protected' });
  const testClientQuery = useQuery({
    queryKey: ['test-client'],
    queryFn: fetchTestClient,
  });

  return (
    <Page width="narrow">
      <PageHeader
        title={t('storybook:sampleTitle')}
        description={t('storybook:sampleDescription')}
      />
      <PageBody>
        <Surface className="clm-card-pad rounded-xl">
          <p className="text-sm">
            {t('dashboard:signedInAs')} <strong>{session.user.email}</strong>
          </p>
        </Surface>

        <Skeleton
          name="test-client-table"
          loading={testClientQuery.isLoading}
          fixture={<TestClientTable rows={TEST_CLIENT_FIXTURE} />}
        >
          {testClientQuery.isError ? (
            <p className="text-danger">{t('errors:loadContracts')}</p>
          ) : testClientQuery.data ? (
            <TestClientTable rows={testClientQuery.data} />
          ) : null}
        </Skeleton>
      </PageBody>
    </Page>
  );
}
