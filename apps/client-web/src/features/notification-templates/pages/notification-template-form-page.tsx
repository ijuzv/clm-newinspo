import { useEffect, useState } from 'react';
import { BellIcon } from '@heroicons/react/24/outline';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import {
  FeatureScrollPage,
  FeatureScrollPageSimple,
  PageLoadingPanel,
} from '../../rfp-management/components/procurement-ui.js';
import {
  useCreateTemplate,
  useTemplateDetails,
  useTemplateTypes,
  useUpdateTemplate,
} from '../api/queries.js';
import {
  TemplateForm,
  TemplateFormActions,
  validateTemplateForm,
  type TemplateFormValues,
} from '../components/template-form.js';
import { moduleForType } from '../lib/type-groups.js';
import { TemplatePreviewPane } from '../components/template-preview-pane.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';

const EMPTY: TemplateFormValues = {
  name: '',
  moduleId: '',
  typeId: '',
  subject: '',
  message: '',
  triggerType: 'Automatic',
};

function normalizeTrigger(value: string | undefined): 'Automatic' | 'Manual' {
  return (value ?? '').toLowerCase() === 'manual' ? 'Manual' : 'Automatic';
}

export function NotificationTemplateFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const params = useParams({ strict: false });
  const templateId =
    typeof params.templateId === 'string' && params.templateId !== 'new'
      ? params.templateId
      : undefined;
  const isEdit = Boolean(templateId);

  const detailsQuery = useTemplateDetails(templateId);
  const typesQuery = useTemplateTypes(
    isEdit ? undefined : { excludeUsed: true },
  );
  const createMutation = useCreateTemplate();
  const updateMutation = useUpdateTemplate();

  const [values, setValues] = useState<TemplateFormValues>(EMPTY);
  const [errors, setErrors] = useState<
    Partial<Record<keyof TemplateFormValues, string>>
  >({});
  const [hydrated, setHydrated] = useState(!isEdit);

  useEffect(() => {
    if (!isEdit || !detailsQuery.data || hydrated) return;
    const d = detailsQuery.data;
    setValues({
      name: d.name,
      moduleId:
        d.type.module?.id ??
        moduleForType(typesQuery.data, d.type.id) ??
        '',
      typeId: d.type.id,
      subject: d.subject,
      message: d.message,
      triggerType: normalizeTrigger(d.triggerType),
    });
    setHydrated(true);
  }, [detailsQuery.data, hydrated, isEdit, typesQuery.data]);

  const goBack = () => void navigate({ to: '/notification-templates' });

  const handleSubmit = async () => {
    const nextErrors = validateTemplateForm(values, t, { typeLocked: isEdit });
    setErrors(nextErrors);
    const firstMsg = Object.values(nextErrors)[0];
    if (firstMsg) {
      toastError(firstMsg);
      return;
    }

    const body = {
      name: values.name.trim(),
      typeId: values.typeId,
      subject: values.subject.trim(),
      message: values.message,
      triggerType: values.triggerType,
    };

    try {
      if (isEdit && templateId) {
        await updateMutation.mutateAsync({
          id: templateId,
          body: {
            ...body,
            active: detailsQuery.data?.active ?? true,
          },
        });
        toastSuccess(t('notificationTemplates:updated'));
        goBack();
      } else {
        const result = await createMutation.mutateAsync({
          ...body,
          active: true,
        });
        if (result.upserted && result.id) {
          toastSuccess(t('notificationTemplates:updated'));
          void navigate({
            to: '/notification-templates/$templateId/edit',
            params: { templateId: result.id },
          });
          return;
        }
        toastSuccess(t('notificationTemplates:created'));
        goBack();
      }
    } catch (e) {
      const msg =
        e instanceof Error && e.message
          ? (() => {
            try {
              const parsed = JSON.parse(e.message) as { message?: string };
              return parsed.message ?? e.message;
            } catch {
              return e.message;
            }
          })()
          : t('notificationTemplates:saveFailed');
      toastError(msg || t('notificationTemplates:saveFailed'));
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;
  const loadingEdit = isEdit && (detailsQuery.isLoading || !hydrated);

  if (loadingEdit) {
    return (
      <FeatureScrollPageSimple formSurface>
        <PageLoadingPanel message={t('common:loading')} />
      </FeatureScrollPageSimple>
    );
  }

  if (detailsQuery.isError && isEdit) {
    return (
      <FeatureScrollPageSimple formSurface>
        <p className="text-danger text-sm">
          {t('notificationTemplates:loadFailed')}
        </p>
      </FeatureScrollPageSimple>
    );
  }

  return (
    <FeatureScrollPage
      formSurface
      bodyClassName="flex min-h-0 flex-col !overflow-hidden !p-0"
      header={
        <PageHeader
          title={
            isEdit
              ? t('notificationTemplates:editHeading')
              : t('notificationTemplates:createHeading')
          }
          description={t('notificationTemplates:description')}
          icon={BellIcon}
          backTo="/notification-templates"
          backLabel={t('notificationTemplates:backToList')}
        />
      }
    >
      <div className="clm-scroll-hidden min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {typesQuery.isError ? (
          <p className="text-danger text-sm">
            {t('notificationTemplates:typesLoadFailed')}
          </p>
        ) : null}

        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <TemplateForm
            groups={typesQuery.data ?? []}
            values={values}
            onChange={setValues}
            errors={errors}
            disabled={isPending}
            typeDisabled={isEdit}
            meta={
              isEdit && detailsQuery.data
                ? {
                  createdById: detailsQuery.data.createdById,
                  createdByName: detailsQuery.data.createdByName,
                  createdAt: detailsQuery.data.createdAt,
                  moduleName: detailsQuery.data.type.module?.name ?? null,
                  lockedType: detailsQuery.data.type,
                }
                : undefined
            }
          />
          <div className="min-w-0">
            <TemplatePreviewPane
              subject={values.subject}
              messageHtml={values.message}
            />
          </div>
        </div>
      </div>

      <div className="border-brand-border shrink-0 border-t px-4 py-3 sm:px-6">
        <TemplateFormActions
          isEdit={isEdit}
          isPending={isPending}
          onCancel={goBack}
          onSubmit={() => void handleSubmit()}
        />
      </div>
    </FeatureScrollPage>
  );
}
