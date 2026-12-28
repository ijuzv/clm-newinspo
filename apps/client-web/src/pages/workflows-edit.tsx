import { useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { WorkflowBuilder } from '../components/workflow-builder/WorkflowBuilder.js';
import { workflowSetupsApi } from '../lib/workflow-setups-api.js';
import { Page, PageHeader } from '../components/layout/page.js';

export function WorkflowsEditPage() {
  const { t } = useTranslation();
  const { workflowId } = useParams({
    from: '/protected/workflows/$workflowId/edit',
  });
  const { data, isLoading, error } = useQuery({
    queryKey: ['workflow-setup', workflowId],
    queryFn: () => workflowSetupsApi.get(workflowId),
  });

  if (isLoading) {
    return (
      <Page width="full">
        <PageHeader
          title={t('workflow:edit')}
          backTo="/workflows"
          backLabel={t('common:back')}
        />
        <p className="text-sm text-muted-foreground">
          {t('workflow:loadingOne')}
        </p>
      </Page>
    );
  }

  if (error || !data) {
    return (
      <Page width="full">
        <PageHeader
          title={t('workflow:edit')}
          backTo="/workflows"
          backLabel={t('common:back')}
        />
        <p className="text-sm text-destructive">{t('workflow:notFound')}</p>
      </Page>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <WorkflowBuilder initial={data} />
    </div>
  );
}
