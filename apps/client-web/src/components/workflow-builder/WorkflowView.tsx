import { useMemo } from 'react';
import { Link, useSearch } from '@tanstack/react-router';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { ArrowLeftIcon, EyeIcon } from '@heroicons/react/24/outline';
import type { FormField } from '../../features/form-builder/lib/form-types.js';
import {
  formTemplateKeys,
} from '../../features/form-builder/api/queries.js';
import { formTemplatesApi } from '../../features/form-builder/api/form-templates-api.js';
import {
  parseBuilderListTab,
  parseBuilderReturnFrom,
  workflowRowStatusToListTab,
} from '../../lib/builder-list-tabs.js';
import type { GetWorkflowSetupResult } from '../../lib/workflow-setups-api.js';
import { BuilderBody, BuilderHeader, BuilderShell } from '../layout/page.js';
import { setupToMetadata } from './lib/workflow-setup-mapper.js';
import { WorkflowPreviewPane } from './WorkflowPreviewPane.js';
import { WorkflowStatusBadge, wf } from './workflow-ui.js';

function collectQuestionnaireIds(
  steps: ReturnType<typeof setupToMetadata>['steps'],
): string[] {
  const ids = new Set<string>();
  for (const step of steps) {
    const approveId = step.action?.approve?.questionnaireFormId;
    const rejectId = step.action?.reject?.questionnaireFormId;
    if (approveId) ids.add(approveId);
    if (rejectId) ids.add(rejectId);
  }
  return [...ids];
}

export function WorkflowView({ setup }: { setup: GetWorkflowSetupResult }) {
  const { t } = useTranslation();
  const search = useSearch({ strict: false });
  const returnFrom = parseBuilderReturnFrom(search.from);
  const formId = setup.formTemplateId ?? '';

  const metadata = useMemo(() => setupToMetadata(setup), [setup]);

  const formDetailQuery = useQuery({
    queryKey: ['form-template', formId],
    queryFn: () => formTemplatesApi.get(formId),
    enabled: !!formId,
  });

  const questionnaireIds = useMemo(
    () => collectQuestionnaireIds(metadata.steps),
    [metadata.steps],
  );

  const questionnaireQueries = useQueries({
    queries: questionnaireIds.map((id) => ({
      queryKey: formTemplateKeys.detail(id),
      queryFn: () => formTemplatesApi.get(id),
      staleTime: 60_000,
    })),
  });

  const formFields = useMemo((): FormField[] => {
    const raw = formDetailQuery.data?.schema;
    if (!raw || typeof raw !== 'object') return [];
    const fields = (raw as { fields?: FormField[] }).fields;
    return Array.isArray(fields) ? fields : [];
  }, [formDetailQuery.data]);

  const questionnaireForms = useMemo(
    () =>
      questionnaireIds.flatMap((id, index) => {
        const title = questionnaireQueries[index]?.data?.title;
        return title ? [{ id, title }] : [];
      }),
    [questionnaireIds, questionnaireQueries],
  );

  const backLink =
    returnFrom === 'form-builder'
      ? {
          to: '/form-builder' as const,
          search: { status: parseBuilderListTab(search.status) },
        }
      : {
          to: '/workflows' as const,
          search: {
            status: parseBuilderListTab(
              search.status,
              workflowRowStatusToListTab(setup.status),
            ),
          },
        };

  return (
    <BuilderShell>
      <BuilderHeader>
        <div className="clm-toolbar justify-between">
          <div className="clm-toolbar min-w-0">
            <Link
              {...backLink}
              className="clm-page-back !mb-0"
              aria-label={t('common:back')}
              title={t('common:back')}
            >
              <ArrowLeftIcon className="clm-page-back-icon" aria-hidden />
            </Link>
            <div className="h-4 w-px bg-brand-border" />
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <EyeIcon className={wf.icon} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="clm-builder-title truncate">
                  {setup.name || t('workflow:viewTitle')}
                </h1>
                <WorkflowStatusBadge status={setup.status} />
              </div>
              <p className={wf.caption}>{t('workflow:previewTitle')}</p>
            </div>
          </div>
        </div>
      </BuilderHeader>
      <BuilderBody>
        <WorkflowPreviewPane
          name={setup.name}
          description={setup.description ?? ''}
          workflow={metadata}
          formFields={formFields}
          questionnaireForms={questionnaireForms}
          formTypeCode={setup.formTypeCode ?? undefined}
          showReset={false}
        />
      </BuilderBody>
    </BuilderShell>
  );
}
