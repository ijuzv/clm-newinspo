import { useParams, useSearch } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { WorkflowView } from '../components/workflow-builder/WorkflowView.js';
import { workflowSetupsApi } from '../lib/workflow-setups-api.js';
import { Page, PageHeader } from '../components/layout/page.js';
import { parseBuilderReturnFrom } from '../lib/builder-list-tabs.js';

export function WorkflowsViewPage() {
  const { t } = useTranslation();
  const search = useSearch({
    from: '/protected/workflows/$workflowId/view',
  });
  const returnFrom = parseBuilderReturnFrom(search.from);
  const backTo =
    returnFrom === 'form-builder' ? '/form-builder' : '/workflows';
  const { workflowId } = useParams({
    from: '/protected/workflows/$workflowId/view',
  });
  const { data, isLoading, error } = useQuery({
    queryKey: ['workflow-setup', workflowId],
    queryFn: () => workflowSetupsApi.get(workflowId),
  });

  if (isLoading) {
    return (
      <Page width="full">
        <PageHeader
          title={t('workflow:viewTitle')}
          backTo={backTo}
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
          title={t('workflow:viewTitle')}
          backTo={backTo}
          backLabel={t('common:back')}
        />
        <p className="text-sm text-destructive">{t('workflow:notFound')}</p>
      </Page>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <WorkflowView setup={data} />
    </div>
  );
}
