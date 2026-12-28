import { useSearch } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { useFormTemplate } from '../api/queries.js';
import { FormBuilderPage } from './form-builder-page.js';
import { formToBuilderInitial } from '../lib/form-builder-initial.js';
import { Page, PageHeader } from '../../../components/layout/page.js';
import { parseBuilderReturnFrom } from '../../../lib/builder-list-tabs.js';

export function LoadFormBuilderPage({
  formId,
  startInPreview = false,
}: {
  formId: string;
  startInPreview?: boolean;
}) {
  const { t } = useTranslation();
  const search = useSearch({ strict: false });
  const returnFrom = parseBuilderReturnFrom(search.from);
  const backTo =
    startInPreview && returnFrom === 'workflows'
      ? '/workflows'
      : '/form-builder';
  const { data, isLoading, error } = useFormTemplate(formId);
  const title = startInPreview
    ? t('common:preview')
    : t('formBuilder:editForm');

  if (isLoading) {
    return (
      <Page width="full">
        <PageHeader title={title} backTo={backTo} />
        <p className="text-sm text-brand-muted">{t('common:loading')}</p>
      </Page>
    );
  }

  if (error || !data) {
    return (
      <Page width="full">
        <PageHeader title={title} backTo={backTo} />
        <p className="text-sm text-danger">{t('formBuilder:formNotFound')}</p>
      </Page>
    );
  }

  const initial = formToBuilderInitial({
    id: data.id,
    title: data.title,
    description: data.description,
    approver_id: data.approver_id,
    form_type: data.form_type,
    status: data.status,
    schema: data.schema,
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FormBuilderPage initial={initial} startInPreview={startInPreview} />
    </div>
  );
}
